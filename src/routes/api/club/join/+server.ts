import { validateInviteCode } from "#lib/club/validation.ts";
import { ROUTES } from "#lib/constants/routes.ts";
import { normalizeClubRole } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubJoinRequests, clubMembers, clubs } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

const MAX_JOIN_MESSAGE_LENGTH = 300;

export const POST: RequestHandler = async ({ request, locals }) => {
	const user = locals.user;

	if (!user) {
		return json({ success: false, error: "Unauthorized" }, { status: 401 });
	}

	if (!user.isEmailVerified) {
		return json(
			{ success: false, error: "Email verification required before joining clubs" },
			{ status: 403 },
		);
	}

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) {
		return json({ success: false, error: parsed.error }, { status: 400 });
	}

	const code = readString(parsed.data.code) ?? "";
	const validation = validateInviteCode(code);

	if (!validation.valid) {
		return json(
			{ success: false, error: validation.error || "Invalid invite code format" },
			{ status: 400 },
		);
	}

	const db = await getDb();
	const targetClub = await db
		.select()
		.from(clubs)
		.where(eq(clubs.inviteCode, validation.normalized))
		.limit(1);

	if (targetClub.length === 0) {
		return json({ success: false, error: "Club not found" }, { status: 404 });
	}

	const club = targetClub[0];
	const existingMember = await db
		.select({ role: clubMembers.role })
		.from(clubMembers)
		.where(and(eq(clubMembers.clubId, club.id), eq(clubMembers.userId, user.id)))
		.limit(1);

	if (existingMember.length > 0) {
		return json({
			success: true,
			status: "joined",
			clubId: club.id,
			role: normalizeClubRole(existingMember[0].role),
			redirectUrl: ROUTES.CLUB_DASHBOARD(club.id),
		});
	}

	const now = Math.floor(Date.now() / 1000);

	if (club.requireApproval) {
		const rawMessage = (readString(parsed.data.message) ?? "").trim();
		const message = rawMessage.length > 0 ? rawMessage.slice(0, MAX_JOIN_MESSAGE_LENGTH) : null;

		await db
			.insert(clubJoinRequests)
			.values({
				id: `req-${crypto.randomUUID()}`,
				clubId: club.id,
				userId: user.id,
				message,
				status: "pending",
				createdAt: now,
			})
			.onConflictDoUpdate({
				target: [clubJoinRequests.clubId, clubJoinRequests.userId],
				set: {
					message,
					status: "pending",
					reviewedBy: null,
					reviewedAt: null,
					createdAt: now,
				},
			});

		return json(
			{
				success: true,
				status: "pending",
				clubId: club.id,
				clubName: club.name,
			},
			{ status: 202 },
		);
	}

	await db
		.insert(clubMembers)
		.values({
			id: `mem-${crypto.randomUUID()}`,
			clubId: club.id,
			userId: user.id,
			role: "member",
			currentPage: 0,
			joinedAt: now,
		})
		.onConflictDoNothing();

	return json({
		success: true,
		status: "joined",
		clubId: club.id,
		role: "member",
		redirectUrl: ROUTES.CLUB_DASHBOARD(club.id),
	});
};
