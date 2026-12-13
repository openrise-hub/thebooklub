import { ADVANCED_CRITERIA_KEYS, type AdvancedCriteriaKey } from "$lib/constants/ratings";
import type { ReviewCriteriaScores } from "$lib/types/review";

export interface TasteReviewInput {
	userId: string;
	username: string;
	rating: number;
	criteria?: ReviewCriteriaScores;
}

export interface TasteMemberInput {
	id: string;
	username: string;
	currentPage: number;
}

export interface MemberTasteProfile {
	userId: string;
	username: string;
	reviewCount: number;
	averageRating: number;
	criteriaAverages: Record<AdvancedCriteriaKey, number>;
	archetype: string;
	archetypeSummary: string;
}

export interface ReaderCompatibilityPair {
	userA: string;
	userB: string;
	matchPercent: number;
	label: string;
}

export interface ClubTasteDna {
	clubAverages: Record<AdvancedCriteriaKey, number>;
	dominantAxis: AdvancedCriteriaKey | null;
	members: MemberTasteProfile[];
	compatibilityPairs: ReaderCompatibilityPair[];
}

function emptyAxes(): Record<AdvancedCriteriaKey, number> {
	return { plot: 0, characters: 0, pacing: 0, writing: 0, emotion: 0 };
}

function averageCriteria(list: TasteReviewInput[]): Record<AdvancedCriteriaKey, number> {
	const totals = emptyAxes();
	const counts = emptyAxes();

	for (const review of list) {
		if (!review.criteria) continue;
		for (const key of ADVANCED_CRITERIA_KEYS) {
			const val = review.criteria[key];
			if (typeof val === "number" && Number.isFinite(val) && val > 0) {
				totals[key] += val;
				counts[key] += 1;
			}
		}
	}

	const result = emptyAxes();
	for (const key of ADVANCED_CRITERIA_KEYS) {
		result[key] = counts[key] > 0 ? Number((totals[key] / counts[key]).toFixed(2)) : 0;
	}
	return result;
}

function findTopAxis(axes: Record<AdvancedCriteriaKey, number>): AdvancedCriteriaKey | null {
	let bestKey: AdvancedCriteriaKey | null = null;
	let bestVal = 0;
	for (const key of ADVANCED_CRITERIA_KEYS) {
		if (axes[key] > bestVal) {
			bestVal = axes[key];
			bestKey = key;
		}
	}
	return bestKey;
}

function pickMemberArchetype(
	avgRating: number,
	clubOverallAvg: number,
	topAxis: AdvancedCriteriaKey | null,
	isPacesetter: boolean,
): { archetype: string; summary: string } {
	if (isPacesetter) {
		return { archetype: "The Pacesetter", summary: "Always ahead on the reading race track." };
	}
	if (avgRating > 0 && clubOverallAvg > 0 && avgRating <= clubOverallAvg - 0.6) {
		return { archetype: "The Tough Critic", summary: "Holds every chapter to a high bar." };
	}
	if (avgRating >= 4.4) {
		return { archetype: "The Enthusiast", summary: "Brings pure joy to every club pick." };
	}
	if (topAxis === "plot") {
		return {
			archetype: "The Plot Devotee",
			summary: "Lives for twists and razor-sharp structure.",
		};
	}
	if (topAxis === "emotion") {
		return { archetype: "The Emotional Heart", summary: "Rates books by how deeply they hit." };
	}
	if (topAxis === "writing") {
		return { archetype: "The Style Connoisseur", summary: "Savors standout prose and voice." };
	}
	return { archetype: "The Balanced Reader", summary: "Weighs story, craft, and pacing evenly." };
}

function computePairMatch(
	a: Record<AdvancedCriteriaKey, number>,
	b: Record<AdvancedCriteriaKey, number>,
): number | null {
	let sharedAxes = 0;
	let totalDiff = 0;
	for (const key of ADVANCED_CRITERIA_KEYS) {
		if (a[key] > 0 && b[key] > 0) {
			sharedAxes++;
			totalDiff += Math.abs(a[key] - b[key]);
		}
	}
	if (sharedAxes === 0) return null;
	const maxPossibleDiff = sharedAxes * 4;
	return Math.max(0, Math.min(100, Math.round((1 - totalDiff / maxPossibleDiff) * 100)));
}

function compatibilityLabel(matchPercent: number): string {
	if (matchPercent >= 85) return "Twin Readers";
	if (matchPercent >= 65) return "Kindred Spirits";
	return "Friendly Rivals";
}

function buildCompatibilityPairs(profiles: MemberTasteProfile[]): ReaderCompatibilityPair[] {
	const pairs: ReaderCompatibilityPair[] = [];
	for (let i = 0; i < profiles.length; i++) {
		for (let j = i + 1; j < profiles.length; j++) {
			const match = computePairMatch(profiles[i].criteriaAverages, profiles[j].criteriaAverages);
			if (match === null) continue;
			pairs.push({
				userA: profiles[i].username,
				userB: profiles[j].username,
				matchPercent: match,
				label: compatibilityLabel(match),
			});
		}
	}
	return pairs.sort((a, b) => b.matchPercent - a.matchPercent).slice(0, 4);
}

export function computeClubTasteDna(
	reviews: TasteReviewInput[],
	members: TasteMemberInput[] = [],
): ClubTasteDna {
	const clubAverages = averageCriteria(reviews);
	const dominantAxis = findTopAxis(clubAverages);
	const clubOverallAvg =
		reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;

	const reviewsByUser = new Map<string, TasteReviewInput[]>();
	for (const review of reviews) {
		const list = reviewsByUser.get(review.userId) ?? [];
		list.push(review);
		reviewsByUser.set(review.userId, list);
	}

	let pacesetterId: string | null = null;
	let highestPage = 0;
	for (const member of members) {
		if (member.currentPage > highestPage) {
			highestPage = member.currentPage;
			pacesetterId = member.id;
		}
	}

	const profiles: MemberTasteProfile[] = [];
	for (const [userId, userReviews] of reviewsByUser.entries()) {
		const avgRating = Number(
			(userReviews.reduce((sum, r) => sum + r.rating, 0) / userReviews.length).toFixed(2),
		);
		const criteriaAverages = averageCriteria(userReviews);
		const topAxis = findTopAxis(criteriaAverages);
		const badge = pickMemberArchetype(
			avgRating,
			clubOverallAvg,
			topAxis,
			userId === pacesetterId && highestPage > 0,
		);
		profiles.push({
			userId,
			username: userReviews[0].username,
			reviewCount: userReviews.length,
			averageRating: avgRating,
			criteriaAverages,
			archetype: badge.archetype,
			archetypeSummary: badge.summary,
		});
	}

	profiles.sort((a, b) => b.reviewCount - a.reviewCount);

	return {
		clubAverages,
		dominantAxis,
		members: profiles,
		compatibilityPairs: buildCompatibilityPairs(profiles),
	};
}
