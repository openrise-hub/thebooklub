import { generateInviteCode } from "#lib/club/generator.ts";
import { CADENCE_TYPES, type CadenceType } from "#lib/constants/cadence.ts";
import { CLUB_NAME_MAX_LENGTH, CLUB_NAME_MIN_LENGTH } from "#lib/constants/club.ts";
import { ROUTES } from "#lib/constants/routes.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubMembers, clubs } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readBoolean, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";

export const POST: RequestHandler = async ({ request, locals }) => {
	const user = locals.user;

	if (!user) {
		return json({ success: false, error: "Unauthorized" }, { status: 401 });
	}

	if (!user.isEmailVerified) {
		return json(
			{ success: false, error: "Email verification required to create clubs" },
			{ status: 403 },
		);
	}

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) {
		return json({ success: false, error: parsed.error }, { status: 400 });
	}

	const name = (readString(parsed.data.name) ?? "").trim();
	if (name.length < CLUB_NAME_MIN_LENGTH || name.length > CLUB_NAME_MAX_LENGTH) {
		return json(
			{
				success: false,
				error: `Club name must be between ${CLUB_NAME_MIN_LENGTH} and ${CLUB_NAME_MAX_LENGTH} characters`,
			},
			{ status: 400 },
		);
	}

	const cadenceRaw = readString(parsed.data.cadence);
	if (!cadenceRaw || !CADENCE_TYPES.includes(cadenceRaw as CadenceType)) {
		return json({ success: false, error: "Invalid reading cadence" }, { status: 400 });
	}
	const cadence = cadenceRaw as CadenceType;

	const advancedReviews = readBoolean(parsed.data.advancedReviews) ?? false;
	const requireApproval = readBoolean(parsed.data.requireApproval) ?? false;
	const clubId = crypto.randomUUID();
	const inviteCode = generateInviteCode();
	const calendarToken = crypto.randomUUID().replace(/-/g, "");
	const now = Math.floor(Date.now() / 1000);

	const db = await getDb();
	await db.transaction(async (tx) => {
		await tx.insert(clubs).values({
			id: clubId,
			name,
			cadence,
			inviteCode,
			advancedReviews,
			requireApproval,
			calendarToken,
			createdBy: user.id,
			createdAt: now,
		});

		await tx.insert(clubMembers).values({
			id: `mem-${crypto.randomUUID()}`,
			clubId,
			userId: user.id,
			role: "admin",
			currentPage: 0,
			joinedAt: now,
		});
	});

	return json({
		success: true,
		clubId,
		inviteCode,
		name,
		cadence,
		advancedReviews,
		requireApproval,
		role: "admin",
		redirectUrl: ROUTES.CLUB_DASHBOARD(clubId),
	});
};
