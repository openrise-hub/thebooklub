import { CADENCE_TYPES, type CadenceType } from "$lib/constants/cadence";
import { requireClubAdmin } from "$lib/server/club-auth";
import { getDb } from "$lib/server/db/index";
import { clubs, readingCycles } from "$lib/server/db/schema";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

export interface CadenceUpdateBody {
	endDate: number;
	cadence?: CadenceType;
}

function validateCadenceBody(body: CadenceUpdateBody): string | null {
	if (!body.endDate || typeof body.endDate !== "number" || Number.isNaN(body.endDate)) {
		return "Valid end date timestamp is required";
	}
	if (body.endDate <= Date.now()) {
		return "Extended deadline must be in the future";
	}
	if (body.cadence && !CADENCE_TYPES.includes(body.cadence)) {
		return "Invalid cadence type specified";
	}
	return null;
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json({ success: false, error: "Authentication required" }, { status: 401 });
	}

	let body: CadenceUpdateBody;
	try {
		body = await request.json();
	} catch {
		return json({ success: false, error: "Invalid JSON request body" }, { status: 400 });
	}

	const db = await getDb();
	const access = await requireClubAdmin(
		db,
		clubId,
		user.id,
		"Only club administrators can modify cadence and deadlines",
	);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	const validationError = validateCadenceBody(body);
	if (validationError) {
		return json({ success: false, error: validationError }, { status: 400 });
	}

	const cadenceVal = body.cadence ?? "custom";
	const now = Date.now();

	await db
		.update(readingCycles)
		.set({
			endDate: body.endDate,
			cadence: cadenceVal,
			status: "active",
		})
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")));

	if (body.cadence) {
		await db.update(clubs).set({ cadence: cadenceVal }).where(eq(clubs.id, clubId));
	}

	return json({
		success: true,
		clubId,
		endDate: body.endDate,
		cadence: cadenceVal,
		status: "active",
		purgeAborted: true,
		updatedAt: now,
	});
};
