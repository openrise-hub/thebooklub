import { calculateProgressPercent } from "#lib/club/progress.ts";
import type { CadenceType } from "#lib/constants/cadence.ts";
import type { ClubMemberRole } from "#lib/server/auth.ts";
import { isClubStaffRole, normalizeClubRole } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import {
	clubJoinRequests,
	clubMembers,
	clubs,
	discussions,
	pollVotes,
	rankedBallots,
	readingCycles,
	selectionPolls,
} from "#lib/server/db/schema.ts";
import { safeParseStringArray } from "#lib/server/json.ts";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { PageServerLoad } from "./$types";

export interface HubClubSummary {
	id: string;
	name: string;
	cadence: CadenceType;
	role: ClubMemberRole;
	requireApproval: boolean;
	memberCount: number;
	currentPage: number;
	activeCycle: {
		id: string;
		bookTitle: string;
		bookAuthors: string[];
		bookCoverUrl: string | null;
		pageCount: number;
		endDate: number;
		progressPercent: number;
	} | null;
	spoilerSafeMessageCount: number;
	hasOpenPoll: boolean;
	needsMyVote: boolean;
	pendingRequestCount: number;
}

export interface HubPendingRequest {
	id: string;
	clubId: string;
	clubName: string;
	createdAt: number;
}

function countByKey<T>(rows: T[], getKey: (row: T) => string): Map<string, number> {
	const counts = new Map<string, number>();
	for (const row of rows) {
		const key = getKey(row);
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	return counts;
}

function groupPagesByCycle(
	rows: Array<{ cycleId: string; pageReference: number }>,
): Map<string, number[]> {
	const map = new Map<string, number[]>();
	for (const row of rows) {
		const list = map.get(row.cycleId) ?? [];
		list.push(row.pageReference);
		map.set(row.cycleId, list);
	}
	return map;
}

async function loadHubSummaries(
	db: Awaited<ReturnType<typeof getDb>>,
	userId: string,
	memberships: Array<{
		clubId: string;
		name: string;
		cadence: string;
		requireApproval: boolean;
		role: string;
		currentPage: number;
	}>,
): Promise<HubClubSummary[]> {
	const clubIds = memberships.map((m) => m.clubId);
	const staffClubIds = memberships
		.filter((m) => isClubStaffRole(normalizeClubRole(m.role)))
		.map((m) => m.clubId);

	const [allMembers, activeCycles, activePolls, clubPendingReqs] = await Promise.all([
		db
			.select({ clubId: clubMembers.clubId })
			.from(clubMembers)
			.where(inArray(clubMembers.clubId, clubIds)),
		db
			.select()
			.from(readingCycles)
			.where(and(inArray(readingCycles.clubId, clubIds), eq(readingCycles.status, "active")))
			.orderBy(desc(readingCycles.createdAt)),
		db
			.select()
			.from(selectionPolls)
			.where(and(inArray(selectionPolls.clubId, clubIds), eq(selectionPolls.status, "active"))),
		staffClubIds.length > 0
			? db
					.select({ clubId: clubJoinRequests.clubId })
					.from(clubJoinRequests)
					.where(
						and(
							inArray(clubJoinRequests.clubId, staffClubIds),
							eq(clubJoinRequests.status, "pending"),
						),
					)
			: Promise.resolve([]),
	]);

	const activeCycleByClub = new Map<string, (typeof activeCycles)[number]>();
	for (const cycle of activeCycles) {
		if (!activeCycleByClub.has(cycle.clubId)) activeCycleByClub.set(cycle.clubId, cycle);
	}

	const activeCycleIds = Array.from(activeCycleByClub.values()).map((c) => c.id);
	const openPolls = activePolls.filter((p) => p.expiresAt > Date.now());
	const openPollIds = openPolls.map((p) => p.id);

	const [cycleDiscussions, mySingleVotes, myRankedBallots] = await Promise.all([
		activeCycleIds.length > 0
			? db
					.select({ cycleId: discussions.cycleId, pageReference: discussions.pageReference })
					.from(discussions)
					.where(inArray(discussions.cycleId, activeCycleIds))
			: Promise.resolve([]),
		openPollIds.length > 0
			? db
					.select({ pollId: pollVotes.pollId })
					.from(pollVotes)
					.where(and(inArray(pollVotes.pollId, openPollIds), eq(pollVotes.userId, userId)))
			: Promise.resolve([]),
		openPollIds.length > 0
			? db
					.select({ pollId: rankedBallots.pollId })
					.from(rankedBallots)
					.where(and(inArray(rankedBallots.pollId, openPollIds), eq(rankedBallots.userId, userId)))
			: Promise.resolve([]),
	]);

	const memberCountByClub = countByKey(allMembers, (r) => r.clubId);
	const pendingCountByClub = countByKey(clubPendingReqs, (r) => r.clubId);
	const openPollByClub = new Map(openPolls.map((p) => [p.clubId, p]));
	const votedPollIds = new Set([
		...mySingleVotes.map((v) => v.pollId),
		...myRankedBallots.map((b) => b.pollId),
	]);
	const discussionsByCycle = groupPagesByCycle(cycleDiscussions);

	return memberships.map((m) => {
		const cycle = activeCycleByClub.get(m.clubId);
		const openPoll = openPollByClub.get(m.clubId);
		const pages = cycle ? (discussionsByCycle.get(cycle.id) ?? []) : [];
		return {
			id: m.clubId,
			name: m.name,
			cadence: m.cadence as CadenceType,
			role: normalizeClubRole(m.role),
			requireApproval: m.requireApproval,
			memberCount: memberCountByClub.get(m.clubId) ?? 1,
			currentPage: m.currentPage,
			activeCycle: cycle
				? {
						id: cycle.id,
						bookTitle: cycle.bookTitle,
						bookAuthors: safeParseStringArray(cycle.bookAuthors),
						bookCoverUrl: cycle.bookCoverUrl ?? null,
						pageCount: cycle.bookPageCount,
						endDate: cycle.endDate,
						progressPercent: calculateProgressPercent(m.currentPage, cycle.bookPageCount || 1),
					}
				: null,
			spoilerSafeMessageCount: pages.filter((p) => p <= m.currentPage).length,
			hasOpenPoll: Boolean(openPoll),
			needsMyVote: Boolean(openPoll && !votedPollIds.has(openPoll.id)),
			pendingRequestCount: pendingCountByClub.get(m.clubId) ?? 0,
		};
	});
}

export const load: PageServerLoad = async ({ locals }) => {
	const user = locals.user;
	if (!user) {
		return {
			user: null,
			myClubs: [] as HubClubSummary[],
			pendingJoinRequests: [] as HubPendingRequest[],
		};
	}

	const db = await getDb();
	const [memberships, pendingJoinRequests] = await Promise.all([
		db
			.select({
				clubId: clubs.id,
				name: clubs.name,
				cadence: clubs.cadence,
				requireApproval: clubs.requireApproval,
				role: clubMembers.role,
				currentPage: clubMembers.currentPage,
				joinedAt: clubMembers.joinedAt,
			})
			.from(clubMembers)
			.innerJoin(clubs, eq(clubMembers.clubId, clubs.id))
			.where(eq(clubMembers.userId, user.id))
			.orderBy(desc(clubMembers.joinedAt)),
		db
			.select({
				id: clubJoinRequests.id,
				clubId: clubJoinRequests.clubId,
				clubName: clubs.name,
				createdAt: clubJoinRequests.createdAt,
			})
			.from(clubJoinRequests)
			.innerJoin(clubs, eq(clubJoinRequests.clubId, clubs.id))
			.where(and(eq(clubJoinRequests.userId, user.id), eq(clubJoinRequests.status, "pending")))
			.orderBy(desc(clubJoinRequests.createdAt)),
	]);

	const myClubs = memberships.length > 0 ? await loadHubSummaries(db, user.id, memberships) : [];

	return {
		user,
		myClubs,
		pendingJoinRequests,
	};
};
