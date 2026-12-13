import type { ArchivedReadingCycle } from "$lib/types/cycle";
import type { ClubTasteDna } from "./taste-dna";

export interface WrappedSlide {
	id: string;
	kicker: string;
	headline: string;
	metric: string;
	subtext: string;
	theme: "purple" | "yellow" | "blue" | "green" | "red";
}

function ratingVariance(ratings: number[]): number {
	if (ratings.length < 2) return 0;
	const mean = ratings.reduce((s, r) => s + r, 0) / ratings.length;
	const variance = ratings.reduce((s, r) => s + (r - mean) ** 2, 0) / ratings.length;
	return Number(Math.sqrt(variance).toFixed(2));
}

function findMostPolarizingCycle(cycles: ArchivedReadingCycle[]): {
	cycle: ArchivedReadingCycle;
	spread: number;
} | null {
	let best: { cycle: ArchivedReadingCycle; spread: number } | null = null;
	for (const cycle of cycles) {
		const ratings = (cycle.reviews ?? []).map((r) => r.rating);
		if (ratings.length < 2) continue;
		const spread = ratingVariance(ratings);
		if (!best || spread > best.spread) {
			best = { cycle, spread };
		}
	}
	return best;
}

function findSpiciestCycle(cycles: ArchivedReadingCycle[]): ArchivedReadingCycle | null {
	let best: ArchivedReadingCycle | null = null;
	for (const cycle of cycles) {
		const count = cycle.discussions?.length ?? 0;
		if (count > (best?.discussions?.length ?? 0)) {
			best = cycle;
		}
	}
	return best;
}

function buildDnaSlide(totalBooks: number, tasteDna: ClubTasteDna): WrappedSlide {
	const topPair = tasteDna.compatibilityPairs[0];
	const leadMember = tasteDna.members[0];

	let headline = "Unstoppable Readers";
	if (topPair) {
		headline = `${topPair.userA} & ${topPair.userB}`;
	} else if (leadMember) {
		headline = `${leadMember.username}: ${leadMember.archetype}`;
	}

	let metric = `${totalBooks} Cycles Strong`;
	if (topPair) {
		metric = `${topPair.matchPercent}% ${topPair.label}`;
	} else if (tasteDna.dominantAxis) {
		metric = `Top Axis: ${tasteDna.dominantAxis.toUpperCase()}`;
	}

	const subtext = leadMember
		? `${leadMember.username} earned "${leadMember.archetype}" - ${leadMember.archetypeSummary}`
		: "Keep logging rubric reviews to unlock compatibility twins and club archetypes.";

	return {
		id: "dna",
		kicker: "Club Taste DNA",
		headline,
		metric,
		subtext,
		theme: "green",
	};
}

export function buildClubWrappedDeck(
	clubName: string,
	cycles: ArchivedReadingCycle[],
	tasteDna: ClubTasteDna,
): WrappedSlide[] {
	const totalBooks = cycles.length;
	const totalPages = cycles.reduce((sum, c) => sum + (c.book.pageCount || 0), 0);
	const totalReviews = cycles.reduce(
		(sum, c) => sum + (c.totalReviews ?? c.reviews?.length ?? 0),
		0,
	);
	const totalMessages = cycles.reduce((sum, c) => sum + (c.discussions?.length ?? 0), 0);

	const slides: WrappedSlide[] = [
		{
			id: "volume",
			kicker: `${clubName} Wrapped`,
			headline: `${totalPages.toLocaleString()} Pages Conquered`,
			metric: `${totalBooks} Books Finished`,
			subtext: `${totalReviews} reviews written and ${totalMessages} spoiler-safe messages exchanged together.`,
			theme: "purple",
		},
	];

	const sortedByRating = [...cycles]
		.filter((c) => (c.averageRating ?? 0) > 0)
		.sort((a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0));

	if (sortedByRating.length > 0) {
		const top = sortedByRating[0];
		slides.push({
			id: "champion",
			kicker: "Highest-Rated Pick",
			headline: top.book.title,
			metric: `${(top.averageRating ?? 0).toFixed(1)} / 5.0 ★`,
			subtext: `by ${top.book.authors.join(", ")} - crowned the club's favorite read.`,
			theme: "yellow",
		});
	}

	const polarizing = findMostPolarizingCycle(cycles);
	if (polarizing) {
		slides.push({
			id: "polarizing",
			kicker: "Most Polarizing Debate",
			headline: polarizing.cycle.book.title,
			metric: `±${polarizing.spread} Star Split`,
			subtext: "This pick sparked the wildest split in member scores across the shelf.",
			theme: "red",
		});
	}

	const spiciest = findSpiciestCycle(cycles);
	if (spiciest && (spiciest.discussions?.length ?? 0) > 0) {
		slides.push({
			id: "chattiest",
			kicker: "Spiciest Discussion Thread",
			headline: spiciest.book.title,
			metric: `${spiciest.discussions?.length ?? 0} Notes`,
			subtext: "Readers could not stop sharing theories and reactions on this book.",
			theme: "blue",
		});
	}

	slides.push(buildDnaSlide(totalBooks, tasteDna));
	return slides;
}
