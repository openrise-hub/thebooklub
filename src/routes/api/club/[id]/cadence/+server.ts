import { CADENCE_TYPES, type CadenceType } from "#lib/constants/cadence.ts";
import { requireClubAdmin } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubs, readingCycles } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readFiniteNumber, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

function validateCadenceInput(
	endDate: number | undefined,
	cadence: string | undefined,
): string | null {
	if (endDate === undefined) {
		return "Valid end date timestamp is required";
	}
	if (endDate <= Date.now()) {
		return "Extended deadline must be in the future";
	}
	if (cadence !== undefined && !CADENCE_TYPES.includes(cadence as CadenceType)) {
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

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) {
		return json({ success: false, error: parsed.error }, { status: 400 });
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

	const endDate = readFiniteNumber(parsed.data.endDate);
	const cadenceRaw = readString(parsed.data.cadence);
	const validationError = validateCadenceInput(endDate, cadenceRaw);
	if (validationError || endDate === undefined) {
		return json({ success: false, error: validationError }, { status: 400 });
	}

	const cadenceVal: CadenceType = (cadenceRaw as CadenceType | undefined) ?? "custom";
	const now = Date.now();

	await db.transaction(async (tx) => {
		await tx
			.update(readingCycles)
			.set({
				endDate,
				cadence: cadenceVal,
				status: "active",
			})
			.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")));

		if (cadenceRaw) {
			await tx.update(clubs).set({ cadence: cadenceVal }).where(eq(clubs.id, clubId));
		}
	});

	return json({
		success: true,
		clubId,
		endDate,
		cadence: cadenceVal,
		status: "active",
		purgeAborted: true,
		updatedAt: now,
	});
};
