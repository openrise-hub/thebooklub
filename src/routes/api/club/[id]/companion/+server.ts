import { computeClubTasteDna } from "#lib/club/taste-dna.ts";
import type { SupportedLocale } from "#lib/constants/i18n.ts";
import { requireClubMember } from "#lib/server/club-auth.ts";
import { type CompanionMode, generateCompanionResponse } from "#lib/server/companion-engine.ts";
import { getDb } from "#lib/server/db/index.ts";
import {
	cycleWikiEntries,
	discussions,
	readingCycles,
	readingHighlights,
	reviews,
} from "#lib/server/db/schema.ts";
import { safeJsonParse, safeParseStringArray } from "#lib/server/json.ts";
import { parseJsonObjectBody, readString } from "#lib/server/validation.ts";
import type { ReviewCriteriaScores } from "#lib/types/review.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, desc, eq, lte } from "drizzle-orm";

const ALLOWED_MODES: CompanionMode[] = ["recap", "prompts", "recommend"];

async function loadPastFavorites(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	allReviews: Array<typeof reviews.$inferSelect>,
) {
	const cycles = await db
		.select()
		.from(readingCycles)
		.where(eq(readingCycles.clubId, clubId))
		.orderBy(desc(readingCycles.endDate));

	const scoresByCycle = new Map<string, number[]>();
	for (const rev of allReviews) {
		const list = scoresByCycle.get(rev.cycleId) ?? [];
		list.push(rev.rating);
		scoresByCycle.set(rev.cycleId, list);
	}

	return cycles
		.filter((c) => c.status !== "active")
		.map((c) => {
			const scores = scoresByCycle.get(c.id) ?? [];
			const avg = scores.length > 0 ? scores.reduce((sum, s) => sum + s, 0) / scores.length : 0;
			return {
				title: c.bookTitle,
				authors: safeParseStringArray(c.bookAuthors),
				averageRating: Number(avg.toFixed(2)),
			};
		})
		.sort((a, b) => b.averageRating - a.averageRating)
		.slice(0, 5);
}

async function loadSafeCycleContext(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	cycleId: string | null,
	memberPage: number,
) {
	if (!cycleId) {
		return { safeDiscussions: [], safeHighlights: [], safeWikiEntries: [] };
	}

	const [discRows, hlRows, wikiRows] = await Promise.all([
		db
			.select()
			.from(discussions)
			.where(
				and(
					eq(discussions.clubId, clubId),
					eq(discussions.cycleId, cycleId),
					lte(discussions.pageReference, memberPage),
				),
			)
			.orderBy(desc(discussions.createdAt))
			.limit(12),
		db
			.select()
			.from(readingHighlights)
			.where(
				and(
					eq(readingHighlights.clubId, clubId),
					eq(readingHighlights.cycleId, cycleId),
					lte(readingHighlights.pageNumber, memberPage),
				),
			)
			.orderBy(desc(readingHighlights.createdAt))
			.limit(12),
		db
			.select()
			.from(cycleWikiEntries)
			.where(
				and(
					eq(cycleWikiEntries.clubId, clubId),
					eq(cycleWikiEntries.cycleId, cycleId),
					lte(cycleWikiEntries.pageReference, memberPage),
				),
			)
			.orderBy(desc(cycleWikiEntries.createdAt))
			.limit(12),
	]);

	return {
		safeDiscussions: discRows
			.filter((d) => (d.pageReference ?? 0) <= memberPage)
			.map((d) => ({ username: d.username, page: d.pageReference ?? 0, content: d.content })),
		safeHighlights: hlRows.map((h) => ({
			username: h.username,
			page: h.pageNumber,
			quote: h.quote,
			note: h.note,
		})),
		safeWikiEntries: wikiRows.map((w) => ({
			title: w.title,
			category: w.category,
			page: w.pageReference,
			content: w.content,
		})),
	};
}

async function buildCompanionContext(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	clubName: string,
	memberPage: number,
	activeCycle: typeof readingCycles.$inferSelect | null,
	allReviews: Array<typeof reviews.$inferSelect>,
	locale: SupportedLocale,
) {
	const [safeCtx, pastFavorites] = await Promise.all([
		loadSafeCycleContext(db, clubId, activeCycle?.id ?? null, memberPage),
		loadPastFavorites(db, clubId, allReviews),
	]);

	const tasteDna = computeClubTasteDna(
		allReviews.map((r) => ({
			userId: r.userId,
			username: r.username,
			rating: r.rating,
			criteria: safeJsonParse<ReviewCriteriaScores | undefined>(r.criteria, undefined),
		})),
		[],
		locale,
	);

	return {
		clubName,
		bookTitle:
			activeCycle?.bookTitle ?? (locale === "es" ? "Tu Próxima Lectura" : "Your Next Club Pick"),
		bookAuthors: activeCycle ? safeParseStringArray(activeCycle.bookAuthors) : [],
		bookDescription: activeCycle?.bookDescription ?? "",
		memberPage,
		totalPages: activeCycle?.bookPageCount ?? 0,
		...safeCtx,
		pastFavorites,
		dominantAxis: tasteDna.dominantAxis,
		locale,
	};
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) return json({ success: false, error: parsed.error }, { status: 400 });

	const modeRaw = readString(parsed.data.mode)?.trim() ?? "recap";
	if (!ALLOWED_MODES.includes(modeRaw as CompanionMode)) {
		return json(
			{ success: false, error: "Mode must be recap, prompts, or recommend" },
			{ status: 400 },
		);
	}
	const mode = modeRaw as CompanionMode;

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const [activeCycleRows, allReviews] = await Promise.all([
		db
			.select()
			.from(readingCycles)
			.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")))
			.orderBy(desc(readingCycles.createdAt))
			.limit(1),
		db.select().from(reviews).where(eq(reviews.clubId, clubId)),
	]);

	const activeCycle = activeCycleRows[0] ?? null;
	if (!activeCycle && mode !== "recommend") {
		return json({ success: false, error: "No active reading cycle found" }, { status: 404 });
	}

	const ctx = await buildCompanionContext(
		db,
		clubId,
		access.club.name,
		access.member.currentPage,
		activeCycle,
		allReviews,
		locals.locale ?? "en",
	);
	const result = await generateCompanionResponse(locals.env, mode, ctx);
	return json({ success: true, result });
};
