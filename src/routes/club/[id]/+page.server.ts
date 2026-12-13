import type { CadenceType } from "$lib/constants/cadence";
import type { ClubMemberRole } from "$lib/server/auth";
import { requireClubMember } from "$lib/server/club-auth";
import { getDb } from "$lib/server/db/index";
import { clubMembers, readingCycles, users } from "$lib/server/db/schema";
import { safeParseStringArray } from "$lib/server/json";
import type { ReadingCycle } from "$lib/types/cycle";
import { error, redirect } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import type { PageServerLoad } from "./$types";

export interface ClubDashboardData {
	club: {
		id: string;
		name: string;
		cadence: CadenceType;
		inviteCode: string;
		advancedReviews: boolean;
		userRole: ClubMemberRole;
	};
	activeCycle: ReadingCycle | null;
	members: Array<{
		id: string;
		username: string;
		avatarUrl: string;
		currentPage: number;
		role: ClubMemberRole;
	}>;
}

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
			role: (m.role === "admin" ? "admin" : "member") as ClubMemberRole,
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

async function fetchActiveCycle(
	db: Awaited<ReturnType<typeof getDb>>,
	actualClubId: string,
): Promise<ReadingCycle | null> {
	const cycleRecords = await db
		.select()
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, actualClubId), eq(readingCycles.status, "active")))
		.limit(1);

	if (cycleRecords.length === 0) {
		return null;
	}

	const c = cycleRecords[0];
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

	const members = await fetchClubMembers(db, access.club.id, access.role, user);
	const activeCycle = await fetchActiveCycle(db, access.club.id);

	return {
		club: {
			id: access.club.id,
			name: access.club.name,
			cadence: access.club.cadence as CadenceType,
			inviteCode: access.club.inviteCode,
			advancedReviews: access.club.advancedReviews,
			userRole: access.role,
		},
		activeCycle,
		members,
	};
};
