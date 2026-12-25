import type { CandidateBook } from "#lib/club/selection.ts";

export interface RankedChoiceStanding {
	candidateId: string;
	votes: number;
	percent: number;
	eliminated: boolean;
}

export interface RankedChoiceRound {
	roundNumber: number;
	activeBallots: number;
	standings: RankedChoiceStanding[];
	eliminatedIds: string[];
	winnerId: string | null;
}

export interface RankedChoiceTally {
	rounds: RankedChoiceRound[];
	winner: CandidateBook | null;
	isTie: boolean;
	tiedCandidates: CandidateBook[];
	totalBallots: number;
}

function countRoundPreferences(
	activeIds: Set<string>,
	ballots: string[][],
): { counts: Map<string, number>; activeBallots: number } {
	const counts = new Map<string, number>();
	for (const id of activeIds) {
		counts.set(id, 0);
	}

	let activeBallots = 0;
	for (const ballot of ballots) {
		const topChoice = ballot.find((id) => activeIds.has(id));
		if (topChoice) {
			activeBallots++;
			counts.set(topChoice, (counts.get(topChoice) ?? 0) + 1);
		}
	}

	return { counts, activeBallots };
}

function buildStandings(
	activeIds: Set<string>,
	counts: Map<string, number>,
	activeBallots: number,
	eliminatedIds: string[],
): RankedChoiceStanding[] {
	const elimSet = new Set(eliminatedIds);
	return Array.from(activeIds)
		.map((candidateId) => {
			const votes = counts.get(candidateId) ?? 0;
			const percent = activeBallots > 0 ? Math.round((votes / activeBallots) * 100) : 0;
			return {
				candidateId,
				votes,
				percent,
				eliminated: elimSet.has(candidateId),
			};
		})
		.sort((a, b) => b.votes - a.votes);
}

interface RoundEvaluation {
	round: RankedChoiceRound;
	outcome: "winner" | "tie" | "continue";
	winnerId: string | null;
	tiedIds: string[];
}

function evaluateRunoffRound(
	roundNumber: number,
	activeIds: Set<string>,
	ballots: string[][],
): RoundEvaluation | null {
	const { counts, activeBallots } = countRoundPreferences(activeIds, ballots);
	if (activeBallots === 0) return null;

	const sorted = Array.from(activeIds).sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
	const topVotes = counts.get(sorted[0]) ?? 0;
	const minVotes = counts.get(sorted[sorted.length - 1]) ?? 0;

	if (topVotes > activeBallots / 2) {
		return {
			round: {
				roundNumber,
				activeBallots,
				standings: buildStandings(activeIds, counts, activeBallots, []),
				eliminatedIds: [],
				winnerId: sorted[0],
			},
			outcome: "winner",
			winnerId: sorted[0],
			tiedIds: [],
		};
	}

	if (topVotes === minVotes) {
		return {
			round: {
				roundNumber,
				activeBallots,
				standings: buildStandings(activeIds, counts, activeBallots, []),
				eliminatedIds: [],
				winnerId: null,
			},
			outcome: "tie",
			winnerId: null,
			tiedIds: sorted,
		};
	}

	const eliminatedIds = sorted.filter((id) => (counts.get(id) ?? 0) === minVotes);
	return {
		round: {
			roundNumber,
			activeBallots,
			standings: buildStandings(activeIds, counts, activeBallots, eliminatedIds),
			eliminatedIds,
			winnerId: null,
		},
		outcome: "continue",
		winnerId: null,
		tiedIds: [],
	};
}

export function sanitizeRankedBallot(
	rawRankings: string[],
	validCandidateIds: Set<string>,
): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const id of rawRankings) {
		const trimmed = id.trim();
		if (validCandidateIds.has(trimmed) && !seen.has(trimmed)) {
			seen.add(trimmed);
			result.push(trimmed);
		}
	}
	return result;
}

function mapCandidatesById(
	ids: string[],
	candidateMap: Map<string, CandidateBook>,
): CandidateBook[] {
	return ids.map((id) => candidateMap.get(id)).filter((c): c is CandidateBook => Boolean(c));
}

function removeEliminated(activeIds: Set<string>, eliminatedIds: string[]): void {
	for (const id of eliminatedIds) {
		activeIds.delete(id);
	}
}

export function tallyRankedChoice(
	candidates: CandidateBook[],
	rawBallots: string[][],
): RankedChoiceTally {
	const candidateMap = new Map(candidates.map((c) => [c.id, c]));
	const validIds = new Set(candidates.map((c) => c.id));
	const ballots = rawBallots
		.map((b) => sanitizeRankedBallot(b, validIds))
		.filter((b) => b.length > 0);

	if (candidates.length === 0 || ballots.length === 0) {
		return { rounds: [], winner: null, isTie: false, tiedCandidates: [], totalBallots: 0 };
	}

	const activeIds = new Set(validIds);
	const rounds: RankedChoiceRound[] = [];

	for (let roundNumber = 1; activeIds.size > 0; roundNumber++) {
		const evaluated = evaluateRunoffRound(roundNumber, activeIds, ballots);
		if (!evaluated) break;

		rounds.push(evaluated.round);

		if (evaluated.outcome === "winner" && evaluated.winnerId) {
			return {
				rounds,
				winner: candidateMap.get(evaluated.winnerId) ?? null,
				isTie: false,
				tiedCandidates: [],
				totalBallots: ballots.length,
			};
		}

		if (evaluated.outcome === "tie") {
			const tied = mapCandidatesById(evaluated.tiedIds, candidateMap);
			return {
				rounds,
				winner: null,
				isTie: tied.length > 1,
				tiedCandidates: tied,
				totalBallots: ballots.length,
			};
		}

		removeEliminated(activeIds, evaluated.round.eliminatedIds);
	}

	return { rounds, winner: null, isTie: false, tiedCandidates: [], totalBallots: ballots.length };
}
