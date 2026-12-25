import { getDb } from "#lib/server/db/index.ts";
import { users } from "#lib/server/db/schema.ts";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuthenticateRequest = vi.fn();
const mockGetUser = vi.fn();

vi.mock("@clerk/backend", () => ({
	createClerkClient: () => ({
		authenticateRequest: mockAuthenticateRequest,
		users: {
			getUser: mockGetUser,
		},
	}),
}));

import { resolveClerkUser } from "./clerk";

describe("Clerk user resolution", () => {
	const clerkEnv = {
		AUTH_SECRET: "unused-in-clerk-mode",
		AUTH_PROVIDER: "clerk" as const,
		CLERK_SECRET_KEY: "sk_test_clerk_key",
		CLERK_PUBLISHABLE_KEY: "pk_test_clerk_key",
	};

	beforeEach(() => {
		mockAuthenticateRequest.mockReset();
		mockGetUser.mockReset();
	});

	it("preserves unverified email status from Clerk", async () => {
		const userId = `clerk_unverified_${Date.now()}`;
		mockAuthenticateRequest.mockResolvedValue({
			isSignedIn: true,
			toAuth: () => ({ userId }),
		});
		mockGetUser.mockResolvedValue({
			id: userId,
			primaryEmailAddressId: "em_1",
			emailAddresses: [
				{
					id: "em_1",
					emailAddress: `${userId}@example.com`,
					verification: { status: "unverified" },
				},
			],
			username: "unverified_reader",
			firstName: "Unverified",
			imageUrl: "https://img.clerk.com/avatar.png",
			publicMetadata: {},
		});

		const session = await resolveClerkUser(new Request("http://localhost/"), clerkEnv);
		expect(session).not.toBeNull();
		expect(session?.isEmailVerified).toBe(false);
	});

	it("handles duplicate email safely for verified Clerk accounts without locking out", async () => {
		const db = await getDb();
		const sharedEmail = `shared-${Date.now()}@example.com`;
		const existingId = `local-${Date.now()}`;
		await db.insert(users).values({
			id: existingId,
			email: sharedEmail,
			username: "ExistingReader",
			passwordHash: "local_hash",
			userType: 2,
			isEmailVerified: true,
			avatarUrl: "https://gravatar.com/avatar/existing",
			createdAt: Math.floor(Date.now() / 1000),
		});

		const clerkId = `clerk_dup_${Date.now()}`;
		mockAuthenticateRequest.mockResolvedValue({
			isSignedIn: true,
			toAuth: () => ({ userId: clerkId }),
		});
		mockGetUser.mockResolvedValue({
			id: clerkId,
			primaryEmailAddressId: "em_2",
			emailAddresses: [
				{
					id: "em_2",
					emailAddress: sharedEmail,
					verification: { status: "verified" },
				},
			],
			username: "ClerkDup",
			firstName: "Clerk",
			imageUrl: "https://img.clerk.com/dup.png",
			publicMetadata: {},
		});

		const session = await resolveClerkUser(new Request("http://localhost/"), clerkEnv);
		expect(session).not.toBeNull();
		expect(session?.id).toBe(existingId);
		expect(session?.email).toBe(sharedEmail);

		const unverifiedClerkId = `clerk_hijack_${Date.now()}`;
		mockAuthenticateRequest.mockResolvedValue({
			isSignedIn: true,
			toAuth: () => ({ userId: unverifiedClerkId }),
		});
		mockGetUser.mockResolvedValue({
			id: unverifiedClerkId,
			primaryEmailAddressId: "em_3",
			emailAddresses: [
				{
					id: "em_3",
					emailAddress: sharedEmail,
					verification: { status: "unverified" },
				},
			],
			username: "Attacker",
			firstName: "Attacker",
			imageUrl: "",
			publicMetadata: {},
		});

		const hijackSession = await resolveClerkUser(new Request("http://localhost/"), clerkEnv);
		expect(hijackSession).toBeNull();

		const dbUsers = await db.select().from(users).where(eq(users.email, sharedEmail));
		expect(dbUsers).toHaveLength(1);
	});
});
