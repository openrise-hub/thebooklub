import { validateInviteCode } from "$lib/club/validation";
import { ROUTES } from "$lib/constants/routes";
import { getDb } from "$lib/server/db/index";
import { clubMembers, clubs } from "$lib/server/db/schema";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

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

	let body: { code?: string };
	try {
		body = await request.json();
	} catch {
		return json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
	}

	const code = body.code || "";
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

	const clubId = targetClub[0].id;
	const now = Math.floor(Date.now() / 1000);

	const existingMember = await db
		.select()
		.from(clubMembers)
		.where(and(eq(clubMembers.clubId, clubId), eq(clubMembers.userId, user.id)))
		.limit(1);

	let role = "member";
	if (existingMember.length > 0) {
		role = existingMember[0].role;
	} else {
		await db.insert(clubMembers).values({
			id: `mem-${crypto.randomUUID()}`,
			clubId,
			userId: user.id,
			role: "member",
			currentPage: 0,
			joinedAt: now,
		});
	}

	return json({
		success: true,
		clubId,
		role,
		redirectUrl: ROUTES.CLUB_DASHBOARD(clubId),
	});
};
