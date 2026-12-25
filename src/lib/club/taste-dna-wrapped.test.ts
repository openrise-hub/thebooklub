import type { ArchivedReadingCycle } from "#lib/types/cycle.ts";
import { describe, expect, it } from "vitest";
import { computeClubTasteDna } from "./taste-dna";
import { buildClubWrappedDeck } from "./wrapped";

describe("Taste DNA & BookLub Wrapped engines", () => {
	it("computes club radar averages, reader compatibility twins, archetypes, and wrapped slides", () => {
		const dna = computeClubTasteDna(
			[
				{
					userId: "u1",
					username: "Elena",
					rating: 5,
					criteria: { plot: 5, characters: 4, pacing: 4, writing: 5, emotion: 5 },
				},
				{
					userId: "u2",
					username: "Marco",
					rating: 5,
					criteria: { plot: 5, characters: 4, pacing: 4, writing: 5, emotion: 4 },
				},
				{
					userId: "u3",
					username: "Sora",
					rating: 2,
					criteria: { plot: 2, characters: 2, pacing: 1, writing: 3, emotion: 2 },
				},
			],
			[
				{ id: "u1", username: "Elena", currentPage: 220 },
				{ id: "u2", username: "Marco", currentPage: 120 },
				{ id: "u3", username: "Sora", currentPage: 80 },
			],
		);

		expect(dna.clubAverages.writing).toBe(4.33);
		expect(dna.dominantAxis).toBe("writing");
		expect(dna.compatibilityPairs[0].userA).toBe("Elena");
		expect(dna.compatibilityPairs[0].userB).toBe("Marco");
		expect(dna.compatibilityPairs[0].matchPercent).toBeGreaterThanOrEqual(90);
		expect(dna.compatibilityPairs[0].label).toBe("Twin Readers");

		const elena = dna.members.find((m) => m.username === "Elena");
		const sora = dna.members.find((m) => m.username === "Sora");
		expect(elena?.archetype).toBe("The Pacesetter");
		expect(sora?.archetype).toBe("The Tough Critic");

		const cycles: ArchivedReadingCycle[] = [
			{
				id: "c1",
				clubId: "club-1",
				book: {
					id: "b1",
					title: "Dune",
					authors: ["Frank Herbert"],
					pageCount: 688,
					requiresManualPages: false,
					coverUrl: null,
					sourceProvider: "google_books",
				},
				startDate: 1000,
				endDate: 2000,
				cadence: "monthly",
				status: "completed",
				averageRating: 4.7,
				totalReviews: 2,
				reviews: [
					{ id: "r1", userId: "u1", username: "Elena", avatarUrl: "", rating: 5, createdAt: 1 },
					{ id: "r2", userId: "u3", username: "Sora", avatarUrl: "", rating: 2, createdAt: 2 },
				],
				discussions: [
					{
						id: "d1",
						userId: "u1",
						username: "Elena",
						avatarUrl: "",
						pageReference: 50,
						content: "Incredible worldbuilding",
						createdAt: 1,
					},
				],
			},
		];

		const slides = buildClubWrappedDeck("Night Owls", cycles, dna);
		expect(slides.length).toBeGreaterThanOrEqual(4);
		expect(slides[0].headline).toContain("688 Pages");
		expect(slides.some((s) => s.id === "champion" && s.headline === "Dune")).toBe(true);
		expect(slides.some((s) => s.id === "polarizing")).toBe(true);
	});

	it("generates Spanish archetypes, compatibility labels, and Wrapped slides when locale is es", () => {
		const dna = computeClubTasteDna(
			[
				{
					userId: "u1",
					username: "Elena",
					rating: 5,
					criteria: { plot: 5, characters: 5, pacing: 4, writing: 5, emotion: 5 },
				},
				{
					userId: "u2",
					username: "Marco",
					rating: 5,
					criteria: { plot: 5, characters: 5, pacing: 4, writing: 5, emotion: 5 },
				},
			],
			[{ id: "u1", username: "Elena", currentPage: 150 }],
			"es",
		);

		expect(dna.compatibilityPairs[0].label).toBe("Lectores Gemelos");
		expect(dna.members[0].archetype).toBe("El Veloz");

		const slides = buildClubWrappedDeck("Búhos", [], dna, "es");
		expect(slides[0].headline).toContain("Páginas Leídas");
		expect(slides[slides.length - 1].kicker).toBe("ADN Lector del Club");
	});
});
