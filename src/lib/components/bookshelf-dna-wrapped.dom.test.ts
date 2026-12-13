import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import AiCompanionPanel from "./AiCompanionPanel.svelte";
import TasteDnaPanel from "./TasteDnaPanel.svelte";
import VisualBookshelf from "./VisualBookshelf.svelte";
import WrappedModal from "./WrappedModal.svelte";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe("Bookshelf, Taste DNA, Wrapped, and AI Companion (DOM)", () => {
	it("switches selected book details when clicking a spine in VisualBookshelf", async () => {
		render(VisualBookshelf, {
			props: {
				books: [
					{
						id: "b1",
						title: "Dune",
						authors: ["Frank Herbert"],
						pageCount: 688,
						coverUrl: null,
						averageRating: 4.8,
						totalReviews: 5,
						endDate: 1000,
					},
					{
						id: "b2",
						title: "Piranesi",
						authors: ["Susanna Clarke"],
						pageCount: 272,
						coverUrl: null,
						averageRating: 4.5,
						totalReviews: 4,
						endDate: 2000,
					},
				],
			},
		});

		const piranesiSpine = screen.getByRole("button", { name: /Piranesi - 4.5 stars/i });
		await fireEvent.click(piranesiSpine);
		expect(screen.getByText("Susanna Clarke")).toBeTruthy();
	});

	it("renders TasteDnaPanel radar SVG and member archetypes", () => {
		render(TasteDnaPanel, {
			props: {
				dna: {
					clubAverages: { plot: 4.5, characters: 4.2, pacing: 3.9, writing: 4.7, emotion: 4.1 },
					dominantAxis: "writing",
					members: [
						{
							userId: "u1",
							username: "Elena",
							reviewCount: 3,
							averageRating: 4.6,
							criteriaAverages: { plot: 5, characters: 4, pacing: 4, writing: 5, emotion: 4 },
							archetype: "The Pacesetter",
							archetypeSummary: "Always ahead on the reading race track.",
						},
					],
					compatibilityPairs: [
						{ userA: "Elena", userB: "Marco", matchPercent: 94, label: "Twin Readers" },
					],
				},
			},
		});

		expect(screen.getByRole("img", { name: /radar chart/i })).toBeTruthy();
		expect(screen.getByText("94%")).toBeTruthy();
		expect(screen.getByText("The Pacesetter")).toBeTruthy();
	});

	it("navigates slides in WrappedModal and runs spoiler-safe recap in AiCompanionPanel", async () => {
		render(WrappedModal, {
			props: {
				isOpen: true,
				clubName: "Night Owls",
				slides: [
					{
						id: "s1",
						kicker: "Wrapped",
						headline: "1,200 Pages",
						metric: "3 Books",
						subtext: "Great reading year.",
						theme: "purple",
					},
					{
						id: "s2",
						kicker: "Champion",
						headline: "Dune",
						metric: "4.9 / 5.0",
						subtext: "Top pick.",
						theme: "yellow",
					},
				],
				onclose: () => {},
			},
		});

		expect(screen.getByText("1,200 Pages")).toBeTruthy();
		await fireEvent.click(screen.getByRole("button", { name: /Next/i }));
		expect(screen.getByText("Dune")).toBeTruthy();

		vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
			new Response(
				JSON.stringify({
					success: true,
					result: {
						mode: "recap",
						provider: "local",
						safeMaxPage: 80,
						headline: "Spoiler-Safe Catch-Up through Page 80",
						summary: "Safe summary up to page 80.",
						bullets: ["No spoilers beyond page 80."],
						recommendations: [],
					},
				}),
				{ status: 200, headers: { "Content-Type": "application/json" } },
			),
		);

		render(AiCompanionPanel, {
			props: {
				clubId: "club-1",
				currentPage: 80,
				totalPages: 320,
				hasActiveCycle: true,
			},
		});

		await fireEvent.click(screen.getByRole("button", { name: /Catch Me Up Without Spoilers/i }));
		await waitFor(() => {
			expect(screen.getByText("Spoiler-Safe Catch-Up through Page 80")).toBeTruthy();
		});
	});
});
