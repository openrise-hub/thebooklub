import type { PollCandidate } from "#lib/club/poll.ts";
import { type RankedChoiceTally, tallyRankedChoice } from "#lib/club/ranked-choice.ts";
import type { CandidateBook } from "#lib/club/selection.ts";
import type { getDb } from "#lib/server/db/index.ts";
import {
	pollVotes,
	rankedBallots,
	selectionNominations,
	selectionPolls,
} from "#lib/server/db/schema.ts";
import { safeJsonParse, safeParseStringArray } from "#lib/server/json.ts";
import { and, desc, eq } from "drizzle-orm";

export interface LoadedActivePoll {
	id: string;
	mode: "poll" | "ranked";
	endsAt: string;
	candidates: PollCandidate[];
	userVotedId: string | null;
	userRankings: string[] | null;
	rankedTally: RankedChoiceTally | null;
}

export interface LoadedSelectionState {
	candidates: CandidateBook[];
	activePoll: LoadedActivePoll | null;
}

function toPollCandidates(
	candidates: CandidateBook[],
	counts: Map<string, number>,
): PollCandidate[] {
	return candidates.map((c) => ({
		id: c.id,
		title: c.title,
		author: c.author,
		coverUrl: c.coverUrl,
		totalPages: c.totalPages,
		themeColor: c.themeColor,
		colorHex: c.colorHex,
		votes: counts.get(c.id) ?? 0,
	}));
}

async function loadRankedPollState(
	db: Awaited<ReturnType<typeof getDb>>,
	pollId: string,
	expiresAt: number,
	candidates: CandidateBook[],
	userId: string,
): Promise<LoadedActivePoll> {
	const ballotRows = await db.select().from(rankedBallots).where(eq(rankedBallots.pollId, pollId));

	let userRankings: string[] | null = null;
	const parsedBallots: string[][] = [];
	const firstChoiceCounts = new Map<string, number>();

	for (const row of ballotRows) {
		const ranking = safeParseStringArray(row.rankings);
		if (ranking.length > 0) {
			parsedBallots.push(ranking);
			firstChoiceCounts.set(ranking[0], (firstChoiceCounts.get(ranking[0]) ?? 0) + 1);
		}
		if (row.userId === userId) {
			userRankings = ranking;
		}
	}

	return {
		id: pollId,
		mode: "ranked",
		endsAt: new Date(expiresAt).toISOString(),
		candidates: toPollCandidates(candidates, firstChoiceCounts),
		userVotedId: userRankings?.[0] ?? null,
		userRankings,
		rankedTally: tallyRankedChoice(candidates, parsedBallots),
	};
}

async function loadSingleVotePollState(
	db: Awaited<ReturnType<typeof getDb>>,
	pollId: string,
	expiresAt: number,
	candidates: CandidateBook[],
	userId: string,
): Promise<LoadedActivePoll> {
	const votes = await db.select().from(pollVotes).where(eq(pollVotes.pollId, pollId));
	const voteCounts = new Map<string, number>();
	let userVotedId: string | null = null;

	for (const vote of votes) {
		voteCounts.set(vote.candidateId, (voteCounts.get(vote.candidateId) ?? 0) + 1);
		if (vote.userId === userId) {
			userVotedId = vote.candidateId;
		}
	}

	return {
		id: pollId,
		mode: "poll",
		endsAt: new Date(expiresAt).toISOString(),
		candidates: toPollCandidates(candidates, voteCounts),
		userVotedId,
		userRankings: null,
		rankedTally: null,
	};
}

export async function loadClubSelectionState(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	userId: string,
): Promise<LoadedSelectionState> {
	const [nominations, polls] = await Promise.all([
		db.select().from(selectionNominations).where(eq(selectionNominations.clubId, clubId)),
		db
			.select()
			.from(selectionPolls)
			.where(and(eq(selectionPolls.clubId, clubId), eq(selectionPolls.status, "active")))
			.orderBy(desc(selectionPolls.createdAt))
			.limit(1),
	]);

	const candidates = nominations
		.map((n) => safeJsonParse<CandidateBook | null>(n.bookData, null))
		.filter((c): c is CandidateBook => c !== null);

	if (polls.length === 0) {
		return { candidates, activePoll: null };
	}

	const poll = polls[0];
	const activePoll =
		poll.mode === "ranked"
			? await loadRankedPollState(db, poll.id, poll.expiresAt, candidates, userId)
			: await loadSingleVotePollState(db, poll.id, poll.expiresAt, candidates, userId);

	return { candidates, activePoll };
}
