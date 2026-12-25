import { USER_TYPE_DEFAULT } from "#lib/constants/auth.ts";
import type { UserSession } from "#lib/server/auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { users } from "#lib/server/db/schema.ts";
import { createClerkClient } from "@clerk/backend";
import { eq } from "drizzle-orm";
import type { ServerEnv } from "./env";

let clerkClientInstance: ReturnType<typeof createClerkClient> | null = null;
let cachedClerkKey: string | null = null;

export function getClerk(env: ServerEnv): ReturnType<typeof createClerkClient> | null {
	if (!env.CLERK_SECRET_KEY) {
		return null;
	}
	if (!clerkClientInstance || cachedClerkKey !== env.CLERK_SECRET_KEY) {
		clerkClientInstance = createClerkClient({
			secretKey: env.CLERK_SECRET_KEY,
			publishableKey: env.CLERK_PUBLISHABLE_KEY,
		});
		cachedClerkKey = env.CLERK_SECRET_KEY;
	}
	return clerkClientInstance;
}

function toUserSession(record: typeof users.$inferSelect): UserSession {
	return {
		id: record.id,
		email: record.email,
		username: record.username,
		userType: record.userType,
		isEmailVerified: Boolean(record.isEmailVerified),
		avatarUrl: record.avatarUrl,
		createdAt: record.createdAt,
	};
}

async function registerNewClerkUser(
	db: Awaited<ReturnType<typeof getDb>>,
	clerk: ReturnType<typeof createClerkClient>,
	userId: string,
): Promise<UserSession | null> {
	const clerkUser = await clerk.users.getUser(userId);
	const primaryEmail =
		clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId) ??
		clerkUser.emailAddresses[0];
	const email = (primaryEmail?.emailAddress || `${userId}@clerk.local`).trim().toLowerCase();
	const isEmailVerified = primaryEmail?.verification?.status === "verified";
	const username =
		clerkUser.username ||
		clerkUser.firstName ||
		email.split("@")[0] ||
		`reader_${userId.slice(-6)}`;
	const avatarUrl = clerkUser.imageUrl || `https://gravatar.com/avatar/${userId}?d=retro`;
	const rawUserType = clerkUser.publicMetadata?.userType;
	const userType = typeof rawUserType === "number" ? rawUserType : USER_TYPE_DEFAULT;
	const now = Math.floor(Date.now() / 1000);

	const existingByEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
	if (existingByEmail.length > 0) {
		if (!isEmailVerified) {
			return null;
		}
		return toUserSession(existingByEmail[0]);
	}

	await db
		.insert(users)
		.values({
			id: userId,
			email,
			username,
			passwordHash: "clerk_managed",
			userType,
			isEmailVerified,
			avatarUrl,
			createdAt: now,
		})
		.onConflictDoNothing();

	const created = await db.select().from(users).where(eq(users.id, userId)).limit(1);
	if (created.length > 0) {
		return toUserSession(created[0]);
	}

	return {
		id: userId,
		email,
		username,
		userType,
		isEmailVerified,
		avatarUrl,
		createdAt: now,
	};
}

async function syncExistingClerkUser(
	db: Awaited<ReturnType<typeof getDb>>,
	clerk: ReturnType<typeof createClerkClient>,
	record: typeof users.$inferSelect,
	userId: string,
): Promise<UserSession> {
	if (record.isEmailVerified) {
		return toUserSession(record);
	}
	const clerkUser = await clerk.users.getUser(userId);
	const primaryEmail =
		clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId) ??
		clerkUser.emailAddresses[0];
	if (primaryEmail?.verification?.status === "verified") {
		await db.update(users).set({ isEmailVerified: true }).where(eq(users.id, record.id));
		return { ...toUserSession(record), isEmailVerified: true };
	}
	return toUserSession(record);
}

export async function resolveClerkUser(
	request: Request,
	env: ServerEnv,
): Promise<UserSession | null> {
	if (env.AUTH_PROVIDER !== "clerk" || !env.CLERK_SECRET_KEY) {
		return null;
	}

	const clerk = getClerk(env);
	if (!clerk) return null;

	try {
		const requestState = await clerk.authenticateRequest(request);
		if (!requestState.isSignedIn) {
			return null;
		}

		const auth = requestState.toAuth();
		if (!auth.userId) return null;

		const db = await getDb();
		const existing = await db.select().from(users).where(eq(users.id, auth.userId)).limit(1);

		if (existing.length > 0) {
			return await syncExistingClerkUser(db, clerk, existing[0], auth.userId);
		}

		return await registerNewClerkUser(db, clerk, auth.userId);
	} catch {
		return null;
	}
}
