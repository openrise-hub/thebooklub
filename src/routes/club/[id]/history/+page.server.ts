import { calculateAverageRating } from "$lib/club/review";
import { requireClubMember } from "$lib/server/club-auth";
import { getDb } from "$lib/server/db/index";
import { discussions, readingCycles, reviews } from "$lib/server/db/schema";
import type { ArchivedReadingCycle } from "$lib/types/cycle";
import { error, redirect } from "@sveltejs/kit";
import { and, desc, eq, ne } from "drizzle-orm";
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

	const pastCycles: ArchivedReadingCycle[] = [];

	for (const c of cycleRecords) {
		const cycleReviews = await db
			.select()
			.from(reviews)
			.where(and(eq(reviews.clubId, actualClubId), eq(reviews.cycleId, c.id)));

		const cycleDiscussions = await db
			.select()
			.from(discussions)
			.where(and(eq(discussions.clubId, actualClubId), eq(discussions.cycleId, c.id)));

		const formattedReviews = cycleReviews.map((r) => ({
			id: r.id,
			userId: r.userId,
			username: r.username,
			avatarUrl: r.avatarUrl,
			rating: r.rating,
			createdAt: r.createdAt,
			comment: r.comment ?? undefined,
			criteria: r.criteria ? JSON.parse(r.criteria) : undefined,
		}));

		const formattedDiscussions = cycleDiscussions.map((d) => ({
			id: d.id,
			userId: d.userId,
			username: d.username,
			avatarUrl: d.avatarUrl,
			pageReference: d.pageReference,
			content: d.content,
			createdAt: d.createdAt,
		}));

		const avgRating = calculateAverageRating(formattedReviews);

		pastCycles.push({
			id: c.id,
			clubId: actualClubId,
			book: {
				id: c.bookId,
				title: c.bookTitle,
				authors: JSON.parse(c.bookAuthors),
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
			averageRating: avgRating,
			reviews: formattedReviews,
			discussions: formattedDiscussions,
		});
	}

	return {
		club: {
			id: actualClubId,
			name: access.club.name,
			inviteCode: access.club.inviteCode,
		},
		pastCycles,
	};
};
