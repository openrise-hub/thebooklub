import { calculateAverageRating } from "$lib/club/review";
import { requireClubMember } from "$lib/server/club-auth";
import { getDb } from "$lib/server/db/index";
import { discussions, readingCycles, reviews } from "$lib/server/db/schema";
import { safeJsonParse, safeParseStringArray } from "$lib/server/json";
import type { ArchivedReadingCycle } from "$lib/types/cycle";
import type { ReviewCriteriaScores } from "$lib/types/review";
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
		return {
			club: {
				id: actualClubId,
				name: access.club.name,
				inviteCode: access.club.inviteCode,
			},
			pastCycles: [],
		};
	}

	const cycleIds = cycleRecords.map((c) => c.id);

	const [allReviews, allDiscussions] = await Promise.all([
		db
			.select()
			.from(reviews)
			.where(and(eq(reviews.clubId, actualClubId), inArray(reviews.cycleId, cycleIds))),
		db
			.select()
			.from(discussions)
			.where(and(eq(discussions.clubId, actualClubId), inArray(discussions.cycleId, cycleIds))),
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

	return {
		club: {
			id: actualClubId,
			name: access.club.name,
			inviteCode: access.club.inviteCode,
		},
		pastCycles,
	};
};
