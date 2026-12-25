import { CADENCE_TYPES, type CadenceType } from "#lib/constants/cadence.ts";
import { requireClubAdmin } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubMembers, readingCycles, selectionPolls } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readFiniteNumber, readString } from "#lib/server/validation.ts";
import { dispatchClubWebhooks } from "#lib/server/webhooks.ts";
import { sanitizeHttpUrl } from "#lib/utils/url.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

const DAY_MS = 24 * 60 * 60 * 1000;

function computeDefaultDurationMs(cadence: CadenceType): number {
	if (cadence === "monthly") return 30 * DAY_MS;
	if (cadence === "custom") return 14 * DAY_MS;
	return 7 * DAY_MS;
}

interface ParsedCycleInput {
	bookId: string;
	title: string;
	author: string;
	pageCount: number;
	coverUrl: string | null;
	infoUrl: string | null;
	buyUrl: string | null;
	description: string | null;
	cadence: CadenceType;
	endDate: number;
}

function parseCycleInput(
	data: Record<string, unknown>,
	defaultCadence: CadenceType,
	nowMs: number,
): ParsedCycleInput | null {
	const title = readString(data.title)?.trim();
	const author = readString(data.author)?.trim();
	if (!title || !author) {
		return null;
	}

	const totalPages = readFiniteNumber(data.totalPages);
	const pageCount = totalPages && totalPages > 0 ? Math.floor(totalPages) : 100;
	const requestedCadence = readString(data.cadence);
	const cadence: CadenceType =
		requestedCadence && CADENCE_TYPES.includes(requestedCadence as CadenceType)
			? (requestedCadence as CadenceType)
			: defaultCadence;

	const requestedEndDate = readFiniteNumber(data.endDate);
	const endDate =
		requestedEndDate && requestedEndDate > nowMs
			? Math.floor(requestedEndDate)
			: nowMs + computeDefaultDurationMs(cadence);

	return {
		bookId: readString(data.id)?.trim() || `book-${crypto.randomUUID()}`,
		title,
		author,
		pageCount,
		coverUrl: sanitizeHttpUrl(readString(data.coverUrl)),
		infoUrl: sanitizeHttpUrl(readString(data.infoUrl)),
		buyUrl: sanitizeHttpUrl(readString(data.buyUrl)),
		description: readString(data.description)?.trim() || null,
		cadence,
		endDate,
	};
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
		"Only club administrators can activate a reading cycle",
	);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	const nowMs = Date.now();
	const input = parseCycleInput(parsed.data, access.club.cadence as CadenceType, nowMs);
	if (!input) {
		return json({ success: false, error: "Book title and author are required" }, { status: 400 });
	}

	const cycleId = `cycle-${crypto.randomUUID()}`;
	const nowSec = Math.floor(nowMs / 1000);

	await db.transaction(async (tx) => {
		await tx
			.update(readingCycles)
			.set({ status: "completed" })
			.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")));

		await tx.insert(readingCycles).values({
			id: cycleId,
			clubId,
			bookId: input.bookId,
			bookTitle: input.title,
			bookAuthors: JSON.stringify([input.author]),
			bookDescription: input.description,
			bookPageCount: input.pageCount,
			bookCoverUrl: input.coverUrl,
			bookInfoUrl: input.infoUrl,
			bookBuyUrl: input.buyUrl,
			bookSourceProvider: "google_books",
			startDate: nowMs,
			endDate: input.endDate,
			cadence: input.cadence,
			status: "active",
			pdfKey: null,
			createdAt: nowSec,
		});

		await tx.update(clubMembers).set({ currentPage: 0 }).where(eq(clubMembers.clubId, clubId));

		await tx
			.update(selectionPolls)
			.set({ status: "completed", winnerCandidateId: input.bookId })
			.where(and(eq(selectionPolls.clubId, clubId), eq(selectionPolls.status, "active")));
	});

	dispatchClubWebhooks(db, clubId, {
		type: "cycle_started",
		clubName: access.club.name,
		title: `New Book Selected: ${input.title}`,
		message: `${access.club.name} is now reading ${input.title} by ${input.author} (${input.pageCount} pages).`,
	}).catch(() => {});

	return json({
		success: true,
		cycle: {
			id: cycleId,
			clubId,
			book: {
				id: input.bookId,
				title: input.title,
				authors: [input.author],
				description: input.description ?? undefined,
				pageCount: input.pageCount,
				requiresManualPages: false,
				coverUrl: input.coverUrl,
				infoUrl: input.infoUrl ?? undefined,
				buyUrl: input.buyUrl ?? undefined,
				sourceProvider: "google_books",
			},
			startDate: nowMs,
			endDate: input.endDate,
			cadence: input.cadence,
			status: "active",
			pdfKey: null,
		},
	});
};
