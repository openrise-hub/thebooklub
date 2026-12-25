import { calculateAverageRating } from "#lib/club/review.ts";
import { computeClubTasteDna } from "#lib/club/taste-dna.ts";
import { buildClubWrappedDeck } from "#lib/club/wrapped.ts";
import { requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubMembers, discussions, readingCycles, reviews, users } from "#lib/server/db/schema.ts";
import { safeJsonParse, safeParseStringArray } from "#lib/server/json.ts";
import type { ArchivedReadingCycle } from "#lib/types/cycle.ts";
import type { ReviewCriteriaScores } from "#lib/types/review.ts";
import { error, redirect } from "@sveltejs/kit";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import type { PageServerLoad } from "./$types";

export interface ClubHistoryData {
	club: {
		id: string;
		name: string;
		inviteCode: string;
	};
	pastCycles: ArchivedReadingCycle[];
}

export const load: PageServerLoad = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		throw error(404, "Club not found");
	}

	if (!user) {
		throw redirect(303, `/?redirect=${encodeURIComponent(`/club/${clubId}/history`)}`);
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		throw error(access.status, access.error);
	}

	const actualClubId = access.club.id;

	const cycleRecords = await db
		.select()
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, actualClubId), ne(readingCycles.status, "active")))
		.orderBy(desc(readingCycles.endDate));

	if (cycleRecords.length === 0) {
		const emptyDna = computeClubTasteDna([], [], locals.locale);
		return {
			club: {
				id: actualClubId,
				name: access.club.name,
				inviteCode: access.club.inviteCode,
			},
			pastCycles: [],
			tasteDna: emptyDna,
			wrappedSlides: buildClubWrappedDeck(access.club.name, [], emptyDna, locals.locale),
		};
	}

	const cycleIds = cycleRecords.map((c) => c.id);

	const [allReviews, allDiscussions, memberRows] = await Promise.all([
		db
			.select()
			.from(reviews)
			.where(and(eq(reviews.clubId, actualClubId), inArray(reviews.cycleId, cycleIds))),
		db
			.select()
			.from(discussions)
			.where(and(eq(discussions.clubId, actualClubId), inArray(discussions.cycleId, cycleIds))),
		db
			.select({
				id: users.id,
				username: users.username,
				currentPage: clubMembers.currentPage,
			})
			.from(clubMembers)
			.innerJoin(users, eq(clubMembers.userId, users.id))
			.where(eq(clubMembers.clubId, actualClubId)),
	]);

	const reviewsByCycle = new Map<string, typeof allReviews>();
	for (const r of allReviews) {
		const bucket = reviewsByCycle.get(r.cycleId) ?? [];
		bucket.push(r);
		reviewsByCycle.set(r.cycleId, bucket);
	}

	const discussionsByCycle = new Map<string, typeof allDiscussions>();
	for (const d of allDiscussions) {
		const bucket = discussionsByCycle.get(d.cycleId) ?? [];
		bucket.push(d);
		discussionsByCycle.set(d.cycleId, bucket);
	}

	const pastCycles: ArchivedReadingCycle[] = cycleRecords.map((c) => {
		const formattedReviews = (reviewsByCycle.get(c.id) ?? []).map((r) => ({
			id: r.id,
			userId: r.userId,
			username: r.username,
			avatarUrl: r.avatarUrl,
			rating: r.rating,
			createdAt: r.createdAt,
			comment: r.comment ?? undefined,
			criteria: safeJsonParse<ReviewCriteriaScores | undefined>(r.criteria, undefined),
		}));

		const formattedDiscussions = (discussionsByCycle.get(c.id) ?? []).map((d) => ({
			id: d.id,
			userId: d.userId,
			username: d.username,
			avatarUrl: d.avatarUrl,
			pageReference: d.pageReference,
			content: d.content,
			createdAt: d.createdAt,
		}));

		return {
			id: c.id,
			clubId: actualClubId,
			book: {
				id: c.bookId,
				title: c.bookTitle,
				authors: safeParseStringArray(c.bookAuthors),
				description: c.bookDescription ?? undefined,
				pageCount: c.bookPageCount,
				requiresManualPages: false,
				coverUrl: c.bookCoverUrl ?? null,
				infoUrl: c.bookInfoUrl ?? undefined,
				buyUrl: c.bookBuyUrl ?? undefined,
				sourceProvider: (c.bookSourceProvider as "google_books" | "open_library") ?? "google_books",
			},
			startDate: c.startDate,
			endDate: c.endDate,
			cadence: c.cadence as "weekly" | "monthly" | "custom",
			status: c.status as "completed" | "purged",
			pdfKey: c.pdfKey,
			totalReviews: formattedReviews.length,
			averageRating: calculateAverageRating(formattedReviews),
			reviews: formattedReviews,
			discussions: formattedDiscussions,
		};
	});

	const tasteDna = computeClubTasteDna(
		allReviews.map((r) => ({
			userId: r.userId,
			username: r.username,
			rating: r.rating,
			criteria: safeJsonParse<ReviewCriteriaScores | undefined>(r.criteria, undefined),
		})),
		memberRows,
		locals.locale,
	);

	return {
		club: {
			id: actualClubId,
			name: access.club.name,
			inviteCode: access.club.inviteCode,
		},
		pastCycles,
		tasteDna,
		wrappedSlides: buildClubWrappedDeck(access.club.name, pastCycles, tasteDna, locals.locale),
	};
};
