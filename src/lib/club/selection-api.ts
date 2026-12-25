import type { PollCandidate } from "#lib/club/poll.ts";
import type { RankedChoiceTally } from "#lib/club/ranked-choice.ts";
import type { CandidateBook } from "#lib/club/selection.ts";

export async function spinClubRoulette(
	clubId: string,
	candidates: CandidateBook[],
): Promise<{ winnerIndex: number }> {
	const res = await fetch(`/api/club/${clubId}/selection/spin`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ candidates }),
	});
	const result = await res.json();
	if (!res.ok || !result.success) {
		throw new Error(result.error || "Failed to spin roulette");
	}
	return { winnerIndex: result.winnerIndex };
}

export async function castClubPollVote(clubId: string, candidateId: string): Promise<void> {
	const res = await fetch(`/api/club/${clubId}/selection/poll/vote`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ candidateId }),
	});
	const result = await res.json();
	if (!res.ok || !result.success) {
		throw new Error(result.error || "Failed to record vote");
	}
}

export async function castClubRankedVote(
	clubId: string,
	rankings: string[],
): Promise<{ rankings: string[]; rankedTally: RankedChoiceTally }> {
	const res = await fetch(`/api/club/${clubId}/selection/poll/vote`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ rankings }),
	});
	const result = await res.json();
	if (!res.ok || !result.success) {
		throw new Error(result.error || "Failed to submit ranked ballot");
	}
	return {
		rankings: result.rankings,
		rankedTally: result.rankedTally,
	};
}

export async function activateClubCycle(
	clubId: string,
	winner: CandidateBook | PollCandidate,
): Promise<void> {
	const res = await fetch(`/api/club/${clubId}/cycle`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			id: winner.id,
			title: winner.title,
			author: winner.author,
			coverUrl: winner.coverUrl || undefined,
			totalPages: winner.totalPages,
		}),
	});
	const result = await res.json();
	if (!res.ok || !result.success) {
		throw new Error(result.error || "Failed to activate reading cycle");
	}
}
