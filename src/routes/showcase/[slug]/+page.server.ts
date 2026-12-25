import { calculateAverageRating } from "#lib/club/review.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubMembers, clubs, readingCycles, reviews } from "#lib/server/db/schema.ts";
import { safeParseStringArray } from "#lib/server/json.ts";
import { error } from "@sveltejs/kit";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params }) => {
	const slug = params.slug?.trim().toLowerCase();
	if (!slug) throw error(404, "Showcase not found");

	const db = await getDb();
	const clubRows = await db
		.select({
			id: clubs.id,
			name: clubs.name,
			cadence: clubs.cadence,
			publicSlug: clubs.publicSlug,
			isPublicShowcase: clubs.isPublicShowcase,
		})
		.from(clubs)
		.where(and(eq(clubs.publicSlug, slug), eq(clubs.isPublicShowcase, true)))
		.limit(1);

	if (clubRows.length === 0) {
		throw error(404, "Public club showcase not found");
	}

	const club = clubRows[0];
	const [memberRows, cycleRows] = await Promise.all([
		db.select({ id: clubMembers.id }).from(clubMembers).where(eq(clubMembers.clubId, club.id)),
		db
			.select()
			.from(readingCycles)
			.where(eq(readingCycles.clubId, club.id))
			.orderBy(desc(readingCycles.endDate)),
	]);

	const completedRows = cycleRows.filter((c) => c.status !== "active");
	const activeRow = cycleRows.find((c) => c.status === "active") ?? null;

	const reviewRows =
		completedRows.length > 0
			? await db
					.select({ cycleId: reviews.cycleId, rating: reviews.rating })
					.from(reviews)
					.where(
						and(
							eq(reviews.clubId, club.id),
							inArray(
								reviews.cycleId,
								completedRows.map((c) => c.id),
							),
						),
					)
			: [];

	const ratingsByCycle = new Map<string, Array<{ rating: number }>>();
	for (const row of reviewRows) {
		const list = ratingsByCycle.get(row.cycleId) ?? [];
		list.push({ rating: row.rating });
		ratingsByCycle.set(row.cycleId, list);
	}

	const shelfBooks = completedRows.map((c) => {
		const cycleRatings = ratingsByCycle.get(c.id) ?? [];
		return {
			id: c.id,
			title: c.bookTitle,
			authors: safeParseStringArray(c.bookAuthors),
			pageCount: c.bookPageCount,
			coverUrl: c.bookCoverUrl ?? null,
			averageRating: calculateAverageRating(cycleRatings),
			totalReviews: cycleRatings.length,
			endDate: c.endDate,
		};
	});

	const ratedBooks = shelfBooks.filter((b) => b.averageRating > 0);
	const averageClubRating =
		ratedBooks.length > 0
			? Number(
					(ratedBooks.reduce((sum, b) => sum + b.averageRating, 0) / ratedBooks.length).toFixed(1),
				)
			: 0;

	return {
		showcase: {
			name: club.name,
			slug: club.publicSlug,
			cadence: club.cadence,
			memberCount: memberRows.length,
			totalCompletedBooks: shelfBooks.length,
			totalPagesRead: shelfBooks.reduce((sum, b) => sum + (b.pageCount || 0), 0),
			averageClubRating,
			currentlyReading: activeRow
				? {
						title: activeRow.bookTitle,
						authors: safeParseStringArray(activeRow.bookAuthors),
						coverUrl: activeRow.bookCoverUrl ?? null,
					}
				: null,
			shelfBooks,
		},
	};
};
