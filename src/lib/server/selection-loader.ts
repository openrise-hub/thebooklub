import type { PollCandidate } from "$lib/club/poll";
import type { CandidateBook } from "$lib/club/selection";
import type { getDb } from "$lib/server/db/index";
import { pollVotes, selectionNominations, selectionPolls } from "$lib/server/db/schema";
import { safeJsonParse } from "$lib/server/json";
import { and, desc, eq } from "drizzle-orm";

export interface LoadedSelectionState {
	candidates: CandidateBook[];
	activePoll: {
		id: string;
		endsAt: string;
		candidates: PollCandidate[];
		userVotedId: string | null;
	} | null;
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
	const votes = await db.select().from(pollVotes).where(eq(pollVotes.pollId, poll.id));

	const voteCounts = new Map<string, number>();
	let userVotedId: string | null = null;
	for (const vote of votes) {
		voteCounts.set(vote.candidateId, (voteCounts.get(vote.candidateId) ?? 0) + 1);
		if (vote.userId === userId) {
			userVotedId = vote.candidateId;
		}
	}

	const pollCandidates: PollCandidate[] = candidates.map((c) => ({
		id: c.id,
		title: c.title,
		author: c.author,
		coverUrl: c.coverUrl,
		totalPages: c.totalPages,
		themeColor: c.themeColor,
		colorHex: c.colorHex,
		votes: voteCounts.get(c.id) ?? 0,
	}));

	return {
		candidates,
		activePoll: {
			id: poll.id,
			endsAt: new Date(poll.expiresAt).toISOString(),
			candidates: pollCandidates,
			userVotedId,
		},
	};
}
