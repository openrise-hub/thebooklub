import { validateInviteCode } from "$lib/club/validation";
import { ROUTES } from "$lib/constants/routes";
import { getDb } from "$lib/server/db/index";
import { clubMembers, clubs } from "$lib/server/db/schema";
import { parseJsonObjectBody, readString } from "$lib/server/validation";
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

	const clubId = targetClub[0].id;
	const now = Math.floor(Date.now() / 1000);

	await db
		.insert(clubMembers)
		.values({
			id: `mem-${crypto.randomUUID()}`,
			clubId,
			userId: user.id,
			role: "member",
			currentPage: 0,
			joinedAt: now,
		})
		.onConflictDoNothing();

	const memberRows = await db
		.select({ role: clubMembers.role })
		.from(clubMembers)
		.where(and(eq(clubMembers.clubId, clubId), eq(clubMembers.userId, user.id)))
		.limit(1);

	const role = memberRows.length > 0 ? memberRows[0].role : "member";

	return json({
		success: true,
		clubId,
		role,
		redirectUrl: ROUTES.CLUB_DASHBOARD(clubId),
	});
};
