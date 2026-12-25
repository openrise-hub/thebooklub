import type { CadenceType } from "#lib/constants/cadence.ts";
import type { ClubMemberRole } from "#lib/server/auth.ts";
import { isClubStaffRole, normalizeClubRole, requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import {
	clubJoinRequests,
	clubMembers,
	clubs,
	cycleCheckpoints,
	discussions,
	readingCycles,
	reviews,
	users,
} from "#lib/server/db/schema.ts";
import { safeJsonParse, safeParseStringArray } from "#lib/server/json.ts";
import { loadClubSprintState } from "#lib/server/live-state.ts";
import { loadClubSelectionState } from "#lib/server/selection-loader.ts";
import type { ReadingCycle } from "#lib/types/cycle.ts";
import type { DiscussionMessage } from "#lib/types/discussion.ts";
import type { ReviewCriteriaScores } from "#lib/types/review.ts";
import type { ClubExportPayload } from "#lib/utils/export.ts";
import { error, redirect } from "@sveltejs/kit";
import { and, asc, desc, eq } from "drizzle-orm";
import type { PageServerLoad } from "./$types";

async function fetchClubMembers(
	db: Awaited<ReturnType<typeof getDb>>,
	actualClubId: string,
	userRole: ClubMemberRole,
	user: NonNullable<Parameters<PageServerLoad>[0]["locals"]["user"]>,
) {
	const memberRecords = await db
		.select({
			id: users.id,
			username: users.username,
			avatarUrl: users.avatarUrl,
			currentPage: clubMembers.currentPage,
			role: clubMembers.role,
		})
		.from(clubMembers)
		.innerJoin(users, eq(clubMembers.userId, users.id))
		.where(eq(clubMembers.clubId, actualClubId));

	if (memberRecords.length > 0) {
		return memberRecords.map((m) => ({
			id: m.id,
			username: m.username,
			avatarUrl: m.avatarUrl,
			currentPage: m.currentPage,
			role: normalizeClubRole(m.role),
		}));
	}

	return [
		{
			id: user.id,
			username: user.username,
			avatarUrl: user.avatarUrl,
			currentPage: 0,
			role: userRole,
		},
	];
}

function mapCycleRecord(c: typeof readingCycles.$inferSelect, actualClubId: string): ReadingCycle {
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
		cadence: c.cadence as CadenceType,
		status: c.status as "active" | "completed" | "purged",
		pdfKey: c.pdfKey,
	};
}

function buildExportPayload(
	club: { id: string; name: string; inviteCode: string; cadence: string; createdAt: number },
	allCycles: Array<typeof readingCycles.$inferSelect>,
	allReviews: Array<typeof reviews.$inferSelect>,
	members: Array<{ id: string; username: string; currentPage: number }>,
	activeCycle: ReadingCycle | null,
): ClubExportPayload {
	const cycleTitleById = new Map(allCycles.map((c) => [c.id, c.bookTitle]));
	return {
		club: {
			id: club.id,
			name: club.name,
			inviteCode: club.inviteCode,
			cadence: club.cadence,
			createdAt: new Date(club.createdAt * 1000).toISOString(),
		},
		cycles: allCycles.map((c) => ({
			id: c.id,
			bookTitle: c.bookTitle,
			bookAuthor: safeParseStringArray(c.bookAuthors).join(", "),
			totalPages: c.bookPageCount,
			startDate: new Date(c.startDate).toISOString(),
			endDate: new Date(c.endDate).toISOString(),
			status: c.status,
		})),
		reviews: allReviews.map((r) => ({
			id: r.id,
			cycleId: r.cycleId,
			bookTitle: cycleTitleById.get(r.cycleId) ?? "",
			username: r.username,
			rating: r.rating,
			comment: r.comment,
			createdAt: new Date(r.createdAt).toISOString(),
			criteriaRatings: safeJsonParse<ReviewCriteriaScores | null>(r.criteria, null),
		})),
		progress: activeCycle
			? members.map((m) => {
					const total = activeCycle.book.pageCount || 1;
					return {
						userId: m.id,
						username: m.username,
						cycleId: activeCycle.id,
						bookTitle: activeCycle.book.title,
						currentPage: m.currentPage,
						totalPages: total,
						percent: Math.min(100, Math.max(0, Math.round((m.currentPage / total) * 100))),
					};
				})
			: [],
		exportedAt: new Date().toISOString(),
	};
}

export const load: PageServerLoad = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		throw error(404, "Club not found");
	}

	if (!user) {
		throw redirect(303, `/?redirect=${encodeURIComponent(`/club/${clubId}`)}`);
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		throw error(access.status, access.error);
	}

	const [members, allCycles, allReviews, selectionState, initialSprint] = await Promise.all([
		fetchClubMembers(db, access.club.id, access.role, user),
		db
			.select()
			.from(readingCycles)
			.where(eq(readingCycles.clubId, access.club.id))
			.orderBy(desc(readingCycles.createdAt)),
		db
			.select()
			.from(reviews)
			.where(eq(reviews.clubId, access.club.id))
			.orderBy(desc(reviews.createdAt)),
		loadClubSelectionState(db, access.club.id, user.id),
		loadClubSprintState(db, access.club.id),
	]);

	const activeRow = allCycles.find((c) => c.status === "active");
	const activeCycle = activeRow ? mapCycleRecord(activeRow, access.club.id) : null;

	let calendarToken = access.club.calendarToken;
	if (!calendarToken) {
		calendarToken = crypto.randomUUID().replace(/-/g, "");
		await db.update(clubs).set({ calendarToken }).where(eq(clubs.id, access.club.id));
	}

	const [initialDiscussions, checkpoints] = activeCycle
		? await Promise.all([
				db
					.select()
					.from(discussions)
					.where(
						and(eq(discussions.clubId, access.club.id), eq(discussions.cycleId, activeCycle.id)),
					)
					.orderBy(asc(discussions.createdAt))
					.then((rows) =>
						rows.map((r) => ({
							id: r.id,
							clubId: r.clubId,
							cycleId: r.cycleId,
							userId: r.userId,
							username: r.username,
							avatarUrl: r.avatarUrl,
							content: r.content,
							pageReference: r.pageReference,
							createdAt: r.createdAt,
						})),
					),
				db
					.select({
						id: cycleCheckpoints.id,
						title: cycleCheckpoints.title,
						targetPage: cycleCheckpoints.targetPage,
						dueDate: cycleCheckpoints.dueDate,
					})
					.from(cycleCheckpoints)
					.where(
						and(
							eq(cycleCheckpoints.clubId, access.club.id),
							eq(cycleCheckpoints.cycleId, activeCycle.id),
						),
					)
					.orderBy(asc(cycleCheckpoints.targetPage), asc(cycleCheckpoints.dueDate)),
			])
		: [[] as DiscussionMessage[], []];

	const exportPayload = buildExportPayload(
		access.club,
		allCycles,
		allReviews,
		members,
		activeCycle,
	);

	const pendingRequestCount = isClubStaffRole(access.role)
		? (
				await db
					.select({ id: clubJoinRequests.id })
					.from(clubJoinRequests)
					.where(
						and(
							eq(clubJoinRequests.clubId, access.club.id),
							eq(clubJoinRequests.status, "pending"),
						),
					)
			).length
		: 0;

	return {
		club: {
			id: access.club.id,
			name: access.club.name,
			cadence: access.club.cadence as CadenceType,
			inviteCode: access.club.inviteCode,
			advancedReviews: access.club.advancedReviews,
			requireApproval: access.club.requireApproval,
			publicSlug: access.club.publicSlug,
			isPublicShowcase: access.club.isPublicShowcase,
			calendarToken,
			createdBy: access.club.createdBy,
			userRole: access.role,
			pendingRequestCount,
		},
		activeCycle,
		checkpoints,
		initialSprint,
		members,
		initialDiscussions,
		selectionCandidates: selectionState.candidates,
		activePoll: selectionState.activePoll,
		exportPayload,
	};
};
