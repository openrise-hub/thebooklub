import type { SupportedLocale } from "#lib/constants/i18n.ts";
import type { ArchivedReadingCycle } from "#lib/types/cycle.ts";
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

function formatDnaHeadline(tasteDna: ClubTasteDna, isEs: boolean): string {
	const topPair = tasteDna.compatibilityPairs[0];
	const leadMember = tasteDna.members[0];
	if (topPair) return `${topPair.userA} & ${topPair.userB}`;
	if (leadMember) return `${leadMember.username}: ${leadMember.archetype}`;
	return isEs ? "Lectores Imparables" : "Unstoppable Readers";
}

function formatDnaMetric(totalBooks: number, tasteDna: ClubTasteDna, isEs: boolean): string {
	const topPair = tasteDna.compatibilityPairs[0];
	if (topPair) return `${topPair.matchPercent}% ${topPair.label}`;
	if (tasteDna.dominantAxis) {
		return isEs
			? `Eje Principal: ${tasteDna.dominantAxis.toUpperCase()}`
			: `Top Axis: ${tasteDna.dominantAxis.toUpperCase()}`;
	}
	return isEs ? `${totalBooks} Ciclos Fuertes` : `${totalBooks} Cycles Strong`;
}

function formatDnaSubtext(tasteDna: ClubTasteDna, isEs: boolean): string {
	const leadMember = tasteDna.members[0];
	if (leadMember) {
		const verb = isEs ? "obtuvo" : "earned";
		return `${leadMember.username} ${verb} "${leadMember.archetype}" - ${leadMember.archetypeSummary}`;
	}
	return isEs
		? "Sigan enviando reseñas con rúbrica para revelar compatibilidades y arquetipos."
		: "Keep logging rubric reviews to unlock compatibility twins and club archetypes.";
}

function buildDnaSlide(
	totalBooks: number,
	tasteDna: ClubTasteDna,
	locale: SupportedLocale,
): WrappedSlide {
	const isEs = locale === "es";
	return {
		id: "dna",
		kicker: isEs ? "ADN Lector del Club" : "Club Taste DNA",
		headline: formatDnaHeadline(tasteDna, isEs),
		metric: formatDnaMetric(totalBooks, tasteDna, isEs),
		subtext: formatDnaSubtext(tasteDna, isEs),
		theme: "green",
	};
}

function buildChampionSlide(top: ArchivedReadingCycle, isEs: boolean): WrappedSlide {
	return {
		id: "champion",
		kicker: isEs ? "Libro Mejor Calificado" : "Highest-Rated Pick",
		headline: top.book.title,
		metric: `${(top.averageRating ?? 0).toFixed(1)} / 5.0 ★`,
		subtext: isEs
			? `por ${top.book.authors.join(", ")} - la lectura favorita del club.`
			: `by ${top.book.authors.join(", ")} - crowned the club's favorite read.`,
		theme: "yellow",
	};
}

function buildPolarizingSlide(
	polarizing: { cycle: ArchivedReadingCycle; spread: number },
	isEs: boolean,
): WrappedSlide {
	return {
		id: "polarizing",
		kicker: isEs ? "Debate Más Dividido" : "Most Polarizing Debate",
		headline: polarizing.cycle.book.title,
		metric: isEs ? `±${polarizing.spread} Estrellas` : `±${polarizing.spread} Star Split`,
		subtext: isEs
			? "Esta lectura provocó las opiniones más encontradas del grupo."
			: "This pick sparked the wildest split in member scores across the shelf.",
		theme: "red",
	};
}

function buildChattiestSlide(spiciest: ArchivedReadingCycle, isEs: boolean): WrappedSlide {
	const count = spiciest.discussions?.length ?? 0;
	return {
		id: "chattiest",
		kicker: isEs ? "Hilo Más Activo" : "Spiciest Discussion Thread",
		headline: spiciest.book.title,
		metric: isEs ? `${count} Notas` : `${count} Notes`,
		subtext: isEs
			? "El club no dejó de compartir teorías y reacciones en cada capítulo."
			: "Readers could not stop sharing theories and reactions on this book.",
		theme: "blue",
	};
}

export function buildClubWrappedDeck(
	clubName: string,
	cycles: ArchivedReadingCycle[],
	tasteDna: ClubTasteDna,
	locale: SupportedLocale = "en",
): WrappedSlide[] {
	const isEs = locale === "es";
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
			kicker: isEs ? `Resumen ${clubName}` : `${clubName} Wrapped`,
			headline: isEs
				? `${totalPages.toLocaleString()} Páginas Leídas`
				: `${totalPages.toLocaleString()} Pages Conquered`,
			metric: isEs ? `${totalBooks} Libros Terminados` : `${totalBooks} Books Finished`,
			subtext: isEs
				? `${totalReviews} reseñas escritas y ${totalMessages} mensajes sin spoilers compartidos.`
				: `${totalReviews} reviews written and ${totalMessages} spoiler-safe messages exchanged together.`,
			theme: "purple",
		},
	];

	const topRated = [...cycles]
		.filter((c) => (c.averageRating ?? 0) > 0)
		.sort((a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0))[0];
	if (topRated) slides.push(buildChampionSlide(topRated, isEs));

	const polarizing = findMostPolarizingCycle(cycles);
	if (polarizing) slides.push(buildPolarizingSlide(polarizing, isEs));

	const spiciest = findSpiciestCycle(cycles);
	if (spiciest && (spiciest.discussions?.length ?? 0) > 0) {
		slides.push(buildChattiestSlide(spiciest, isEs));
	}

	slides.push(buildDnaSlide(totalBooks, tasteDna, locale));
	return slides;
}
