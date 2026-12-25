import {
	calculateAverageRating,
	calculateCriteriaAverages,
	validateReview,
} from "#lib/club/review.ts";
import { requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { readingCycles, reviews } from "#lib/server/db/schema.ts";
import { safeJsonParse } from "#lib/server/json.ts";
import {
	isPlainObject,
	parseJsonObjectBody,
	readFiniteNumber,
	readString,
} from "#lib/server/validation.ts";
import type { Review, ReviewCriteriaScores } from "#lib/types/review.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, desc, eq } from "drizzle-orm";

async function resolveTargetCycleId(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	requestedCycleId?: string,
): Promise<string | null> {
	if (requestedCycleId) {
		return requestedCycleId;
	}
	const activeCycle = await db
		.select({ id: readingCycles.id })
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")))
		.limit(1);
	return activeCycle.length > 0 ? activeCycle[0].id : null;
}

export const GET: RequestHandler = async ({ params, url, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json(
			{ success: false, error: "Authentication required to view club reviews" },
			{ status: 401 },
		);
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	const requestedCycleId = url.searchParams.get("cycleId")?.trim() || undefined;
	const targetCycleId = await resolveTargetCycleId(db, clubId, requestedCycleId);

	const whereClause = targetCycleId
		? and(eq(reviews.clubId, clubId), eq(reviews.cycleId, targetCycleId))
		: eq(reviews.clubId, clubId);

	const records = await db
		.select()
		.from(reviews)
		.where(whereClause)
		.orderBy(desc(reviews.createdAt));

	const formattedReviews: Review[] = records.map((r) => ({
		id: r.id,
		clubId: r.clubId,
		cycleId: r.cycleId,
		userId: r.userId,
		username: r.username,
		avatarUrl: r.avatarUrl,
		rating: r.rating,
		comment: r.comment ?? undefined,
		criteria: safeJsonParse<ReviewCriteriaScores | undefined>(r.criteria, undefined),
		createdAt: r.createdAt,
		updatedAt: r.createdAt,
	}));

	const averageRating = calculateAverageRating(formattedReviews);
	const criteriaAverages = calculateCriteriaAverages(formattedReviews);

	return json({
		success: true,
		clubId,
		cycleId: targetCycleId,
		averageRating,
		criteriaAverages,
		totalReviews: formattedReviews.length,
		reviews: formattedReviews,
	});
};

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json(
			{ success: false, error: "Authentication required to submit reviews" },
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

	const rating = readFiniteNumber(parsed.data.rating);
	const comment = readString(parsed.data.comment);
	const criteria = isPlainObject(parsed.data.criteria)
		? (parsed.data.criteria as unknown as ReviewCriteriaScores)
		: undefined;

	if (rating === undefined) {
		return json({ success: false, error: "Rating must be a valid number" }, { status: 400 });
	}

	const validation = validateReview(rating, comment, criteria);
	if (!validation.valid) {
		return json({ success: false, error: validation.error }, { status: 400 });
	}

	const requestedCycleId = readString(parsed.data.cycleId)?.trim();
	const cycleId = (await resolveTargetCycleId(db, clubId, requestedCycleId)) ?? "cycle-active";
	const now = Date.now();
	const trimmedComment = comment?.trim() || null;
	const serializedCriteria = criteria ? JSON.stringify(criteria) : null;
	const revId = `rev-${crypto.randomUUID()}`;

	await db
		.insert(reviews)
		.values({
			id: revId,
			clubId,
			cycleId,
			userId: user.id,
			username: user.username,
			avatarUrl: user.avatarUrl,
			rating,
			comment: trimmedComment,
			criteria: serializedCriteria,
			createdAt: now,
		})
		.onConflictDoUpdate({
			target: [reviews.clubId, reviews.cycleId, reviews.userId],
			set: {
				rating,
				comment: trimmedComment,
				criteria: serializedCriteria,
			},
		});

	const saved = await db
		.select()
		.from(reviews)
		.where(
			and(eq(reviews.clubId, clubId), eq(reviews.cycleId, cycleId), eq(reviews.userId, user.id)),
		)
		.limit(1);

	const rec = saved[0];
	const savedReview: Review = {
		id: rec.id,
		clubId: rec.clubId,
		cycleId: rec.cycleId,
		userId: rec.userId,
		username: rec.username,
		avatarUrl: rec.avatarUrl,
		rating: rec.rating,
		comment: rec.comment ?? undefined,
		criteria: safeJsonParse<ReviewCriteriaScores | undefined>(rec.criteria, undefined),
		createdAt: rec.createdAt,
		updatedAt: now,
	};

	return json({
		success: true,
		review: savedReview,
	});
};
