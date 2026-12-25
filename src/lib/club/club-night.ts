import { ADVANCED_CRITERIA_KEYS, type AdvancedCriteriaKey } from "#lib/constants/ratings.ts";

export interface RevealedBallot {
	userId: string;
	username: string;
	avatarUrl: string;
	rating: number;
	criteria: Partial<Record<AdvancedCriteriaKey, number>>;
	hotTake: string | null;
	lockedAt: number;
}

export interface CriterionRevealStat {
	key: AdvancedCriteriaKey;
	average: number;
	spread: number;
	sampleCount: number;
}

export interface RubricRevealSummary {
	ballotCount: number;
	averageRating: number;
	ratingSpread: number;
	criteriaStats: CriterionRevealStat[];
	mostAgreedCriterion: AdvancedCriteriaKey | null;
	mostControversialCriterion: AdvancedCriteriaKey | null;
}

function standardDeviation(values: number[]): number {
	if (values.length <= 1) return 0;
	const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
	const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
	return Number(Math.sqrt(variance).toFixed(2));
}

export function analyzeRubricReveal(ballots: RevealedBallot[]): RubricRevealSummary {
	if (ballots.length === 0) {
		return {
			ballotCount: 0,
			averageRating: 0,
			ratingSpread: 0,
			criteriaStats: [],
			mostAgreedCriterion: null,
			mostControversialCriterion: null,
		};
	}

	const ratings = ballots.map((b) => b.rating);
	const averageRating = Number(
		(ratings.reduce((sum, r) => sum + r, 0) / ratings.length).toFixed(2),
	);
	const ratingSpread = standardDeviation(ratings);

	const criteriaStats: CriterionRevealStat[] = [];
	for (const key of ADVANCED_CRITERIA_KEYS) {
		const scores = ballots
			.map((b) => b.criteria[key])
			.filter((val): val is number => typeof val === "number" && Number.isFinite(val));
		if (scores.length === 0) continue;
		const avg = Number((scores.reduce((sum, v) => sum + v, 0) / scores.length).toFixed(2));
		criteriaStats.push({
			key,
			average: avg,
			spread: standardDeviation(scores),
			sampleCount: scores.length,
		});
	}

	let mostAgreedCriterion: AdvancedCriteriaKey | null = null;
	let mostControversialCriterion: AdvancedCriteriaKey | null = null;

	const multiSampleStats = criteriaStats.filter((stat) => stat.sampleCount >= 2);
	if (multiSampleStats.length > 0) {
		const bySpreadAsc = [...multiSampleStats].sort((a, b) => a.spread - b.spread);
		mostAgreedCriterion = bySpreadAsc[0].key;
		mostControversialCriterion = bySpreadAsc[bySpreadAsc.length - 1].key;
	}

	return {
		ballotCount: ballots.length,
		averageRating,
		ratingSpread,
		criteriaStats,
		mostAgreedCriterion,
		mostControversialCriterion,
	};
}
