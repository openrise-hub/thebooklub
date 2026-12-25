import { calculateProgressPercent } from "#lib/club/progress.ts";
import { requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubMembers, readingCycles } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readFiniteNumber } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

interface ProgressValidationResult {
	valid: boolean;
	error?: string;
}

function validateProgressBounds(
	currentPage: number | undefined,
	totalPages: number,
): ProgressValidationResult {
	if (currentPage === undefined) {
		return { valid: false, error: "Current page must be a valid number" };
	}

	if (currentPage < 0) {
		return { valid: false, error: "Current page cannot be negative" };
	}

	if (totalPages > 0 && currentPage > totalPages) {
		return {
			valid: false,
			error: `Current page (${currentPage}) cannot exceed total pages (${totalPages})`,
		};
	}

	return { valid: true };
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json(
			{ success: false, error: "Authentication required to update reading progress" },
			{ status: 401 },
		);
	}

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) {
		return json({ success: false, error: parsed.error }, { status: 400 });
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	const activeCycle = await db
		.select({ bookPageCount: readingCycles.bookPageCount })
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")))
		.limit(1);

	const clientTotalPages = readFiniteNumber(parsed.data.totalPages);
	const authoritativeTotal =
		activeCycle.length > 0 && activeCycle[0].bookPageCount > 0
			? activeCycle[0].bookPageCount
			: (clientTotalPages ?? 0);

	const currentPage = readFiniteNumber(parsed.data.currentPage);
	const validation = validateProgressBounds(currentPage, authoritativeTotal);
	if (!validation.valid || currentPage === undefined) {
		return json({ success: false, error: validation.error }, { status: 400 });
	}

	const total = authoritativeTotal > 0 ? authoritativeTotal : 1;
	const pageVal = Math.floor(currentPage);
	const percent = calculateProgressPercent(pageVal, total);
	const now = Date.now();

	await db
		.update(clubMembers)
		.set({ currentPage: pageVal })
		.where(and(eq(clubMembers.clubId, clubId), eq(clubMembers.userId, user.id)));

	return json({
		success: true,
		clubId,
		userId: user.id,
		currentPage: pageVal,
		totalPages: Math.floor(total),
		percent,
		updatedAt: now,
	});
};

export const GET: RequestHandler = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json(
			{ success: false, error: "Authentication required to view reading progress" },
			{ status: 401 },
		);
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	const activeCycle = await db
		.select()
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")))
		.limit(1);

	const currentPage = access.member.currentPage;
	const totalPages = activeCycle.length > 0 ? activeCycle[0].bookPageCount : 0;
	const percent = totalPages > 0 ? calculateProgressPercent(currentPage, totalPages) : 0;

	return json({
		success: true,
		clubId,
		userId: user.id,
		currentPage,
		totalPages,
		percent,
		updatedAt: Date.now(),
	});
};
