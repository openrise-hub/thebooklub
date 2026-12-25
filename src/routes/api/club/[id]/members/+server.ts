import {
	normalizeClubRole,
	requireClubAdmin,
	requireClubModerator,
} from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubJoinRequests, clubMembers, clubs, users } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readBoolean, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, desc, eq } from "drizzle-orm";

async function handleReviewRequest(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	reviewerId: string,
	requestId: string,
	approve: boolean,
) {
	const reqRows = await db
		.select()
		.from(clubJoinRequests)
		.where(and(eq(clubJoinRequests.id, requestId), eq(clubJoinRequests.clubId, clubId)))
		.limit(1);

	if (reqRows.length === 0) {
		return json({ success: false, error: "Join request not found" }, { status: 404 });
	}

	const target = reqRows[0];
	const now = Math.floor(Date.now() / 1000);

	await db.transaction(async (tx) => {
		await tx
			.update(clubJoinRequests)
			.set({
				status: approve ? "approved" : "declined",
				reviewedBy: reviewerId,
				reviewedAt: now,
			})
			.where(eq(clubJoinRequests.id, target.id));

		if (approve) {
			await tx
				.insert(clubMembers)
				.values({
					id: `mem-${crypto.randomUUID()}`,
					clubId,
					userId: target.userId,
					role: "member",
					currentPage: 0,
					joinedAt: now,
				})
				.onConflictDoNothing();
		}
	});

	return json({
		success: true,
		requestId: target.id,
		status: approve ? "approved" : "declined",
	});
}

async function handleRoleUpdate(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	creatorId: string,
	actingUserId: string,
	targetUserId: string,
	nextRole: string,
) {
	if (nextRole !== "member" && nextRole !== "moderator") {
		return json({ success: false, error: "Role must be member or moderator" }, { status: 400 });
	}

	if (targetUserId === creatorId || targetUserId === actingUserId) {
		return json(
			{ success: false, error: "Cannot change role for club creator or yourself" },
			{ status: 400 },
		);
	}

	const memberRows = await db
		.select()
		.from(clubMembers)
		.where(and(eq(clubMembers.clubId, clubId), eq(clubMembers.userId, targetUserId)))
		.limit(1);

	if (memberRows.length === 0) {
		return json({ success: false, error: "Member not found" }, { status: 404 });
	}

	await db.update(clubMembers).set({ role: nextRole }).where(eq(clubMembers.id, memberRows[0].id));

	return json({ success: true, userId: targetUserId, role: nextRole });
}

async function dispatchAdminPatch(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	userId: string,
	action: string,
	data: Record<string, unknown>,
) {
	const adminAccess = await requireClubAdmin(db, clubId, userId);
	if (!adminAccess.ok) {
		return json({ success: false, error: adminAccess.error }, { status: adminAccess.status });
	}

	if (action === "set_approval") {
		const requireApproval = readBoolean(data.requireApproval);
		if (requireApproval === undefined) {
			return json(
				{ success: false, error: "requireApproval boolean is required" },
				{ status: 400 },
			);
		}
		await db.update(clubs).set({ requireApproval }).where(eq(clubs.id, clubId));
		return json({ success: true, requireApproval });
	}

	if (action === "set_role") {
		return handleRoleUpdate(
			db,
			clubId,
			adminAccess.club.createdBy,
			userId,
			readString(data.userId)?.trim() ?? "",
			readString(data.role)?.trim() ?? "",
		);
	}

	return json({ success: false, error: "Unsupported member management action" }, { status: 400 });
}

export const GET: RequestHandler = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) {
		return json({ success: false, error: "Missing club ID" }, { status: 400 });
	}
	if (!user) {
		return json({ success: false, error: "Unauthorized" }, { status: 401 });
	}

	const db = await getDb();
	const access = await requireClubModerator(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	const [memberRows, requestRows] = await Promise.all([
		db
			.select({
				userId: users.id,
				username: users.username,
				avatarUrl: users.avatarUrl,
				role: clubMembers.role,
				joinedAt: clubMembers.joinedAt,
			})
			.from(clubMembers)
			.innerJoin(users, eq(clubMembers.userId, users.id))
			.where(eq(clubMembers.clubId, clubId)),
		db
			.select({
				id: clubJoinRequests.id,
				userId: users.id,
				username: users.username,
				avatarUrl: users.avatarUrl,
				message: clubJoinRequests.message,
				createdAt: clubJoinRequests.createdAt,
			})
			.from(clubJoinRequests)
			.innerJoin(users, eq(clubJoinRequests.userId, users.id))
			.where(and(eq(clubJoinRequests.clubId, clubId), eq(clubJoinRequests.status, "pending")))
			.orderBy(desc(clubJoinRequests.createdAt)),
	]);

	return json({
		success: true,
		requireApproval: access.club.requireApproval,
		members: memberRows.map((m) => ({
			...m,
			role: normalizeClubRole(m.role),
			isCreator: m.userId === access.club.createdBy,
		})),
		pendingRequests: requestRows,
	});
};

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) {
		return json({ success: false, error: "Missing club ID" }, { status: 400 });
	}
	if (!user) {
		return json({ success: false, error: "Unauthorized" }, { status: 401 });
	}

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) {
		return json({ success: false, error: parsed.error }, { status: 400 });
	}

	const action = readString(parsed.data.action) ?? "";
	const db = await getDb();

	if (action === "approve_request" || action === "decline_request") {
		const access = await requireClubModerator(db, clubId, user.id);
		if (!access.ok) {
			return json({ success: false, error: access.error }, { status: access.status });
		}
		const requestId = readString(parsed.data.requestId)?.trim();
		if (!requestId) {
			return json({ success: false, error: "Missing request ID" }, { status: 400 });
		}
		return handleReviewRequest(db, clubId, user.id, requestId, action === "approve_request");
	}

	return dispatchAdminPatch(db, clubId, user.id, action, parsed.data);
};
