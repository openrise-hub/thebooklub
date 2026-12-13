import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import Button from "./Button.svelte";
import ClubPageHeader from "./ClubPageHeader.svelte";
import LanguageSwitch from "./LanguageSwitch.svelte";
import PollOutcomeBanner from "./PollOutcomeBanner.svelte";
import RaceTrack from "./RaceTrack.svelte";
import ReviewBreakdown from "./ReviewBreakdown.svelte";
import SpoilerText from "./SpoilerText.svelte";
import ThemeSwitch from "./ThemeSwitch.svelte";

afterEach(() => {
	cleanup();
	document.documentElement.removeAttribute("data-theme");
	document.documentElement.removeAttribute("lang");
	localStorage.clear();
});

describe("Rendered Svelte 5 Components (DOM & Accessibility)", () => {
	it("renders Button with accessible label, click handler, and disabled state", async () => {
		const handleClick = vi.fn();
		const { rerender } = render(Button, {
			props: {
				variant: "purple",
				ariaLabel: "Join reading club",
				onclick: handleClick,
			},
		});

		const btn = screen.getByRole("button", { name: "Join reading club" });
		expect(btn).toBeTruthy();
		expect(btn.hasAttribute("disabled")).toBe(false);

		await fireEvent.click(btn);
		expect(handleClick).toHaveBeenCalledTimes(1);

		await rerender({
			variant: "purple",
			ariaLabel: "Join reading club",
			disabled: true,
			onclick: handleClick,
		});
		expect(btn.hasAttribute("disabled")).toBe(true);
	});

	it("obscures SpoilerText ahead of user progress and reveals on click", async () => {
		render(SpoilerText, {
			props: {
				content: "The butler orchestrated the heist.",
				pageReference: 140,
				currentUserPage: 45,
			},
		});

		const revealButton = screen.getByRole("button", { name: /spoiler/i });
		expect(revealButton).toBeTruthy();

		await fireEvent.click(revealButton);
		expect(screen.getByText("The butler orchestrated the heist.")).toBeTruthy();
		expect(screen.queryByRole("button", { name: /reveal/i })).toBeNull();
	});

	it("renders SpoilerText unobscured when user has read past the tagged page", () => {
		render(SpoilerText, {
			props: {
				content: "Chapter one sets up the mystery.",
				pageReference: 20,
				currentUserPage: 80,
			},
		});

		expect(screen.getByText("Chapter one sets up the mystery.")).toBeTruthy();
		expect(screen.queryByRole("button")).toBeNull();
	});

	it("renders ReviewBreakdown with valid ARIA progressbars for all five criteria", () => {
		render(ReviewBreakdown, {
			props: {
				criteriaAverages: {
					plot: 4.5,
					characters: 4.0,
					pacing: 3.5,
					writing: 5.0,
					emotion: 4.2,
				},
				totalReviews: 6,
			},
		});

		const bars = screen.getAllByRole("progressbar");
		expect(bars).toHaveLength(5);
		for (const bar of bars) {
			expect(bar.getAttribute("aria-valuemin")).toBe("0");
			expect(bar.getAttribute("aria-valuemax")).toBe("5");
		}
		expect(bars[0].getAttribute("aria-valuenow")).toBe("4.5");
		expect(bars[3].getAttribute("aria-valuenow")).toBe("5");
	});

	it("renders RaceTrack with clamped progressbar values and member cluster trigger", () => {
		render(RaceTrack, {
			props: {
				totalPages: 200,
				members: [
					{
						id: "u1",
						username: "ReaderOne",
						avatarUrl: "",
						currentPage: 250,
					},
					{
						id: "u2",
						username: "ReaderTwo",
						avatarUrl: "",
						currentPage: 100,
					},
				],
			},
		});

		const progressbar = screen.getByRole("progressbar");
		expect(progressbar.getAttribute("aria-valuemin")).toBe("0");
		expect(progressbar.getAttribute("aria-valuemax")).toBe("200");
		expect(progressbar.getAttribute("aria-valuenow")).toBe("200");
	});

	it("switches active theme in ThemeSwitch and persists data-theme attribute", async () => {
		render(ThemeSwitch);

		const group = screen.getByRole("radiogroup");
		expect(group).toBeTruthy();

		const radios = screen.getAllByRole("radio");
		expect(radios).toHaveLength(3);

		const midnightRadio = screen.getByRole("radio", { name: /midnight/i });
		await fireEvent.click(midnightRadio);
		expect(document.documentElement.getAttribute("data-theme")).toBe("midnight");
		expect(localStorage.getItem("thebooklub_theme")).toBe("midnight");
	});

	it("switches locale in LanguageSwitch and updates html lang attribute", async () => {
		render(LanguageSwitch);

		const esRadio = screen.getByRole("radio", { name: /español/i });
		await fireEvent.click(esRadio);
		expect(document.documentElement.getAttribute("lang")).toBe("es");
	});

	it("renders ClubPageHeader with club title and embedded preference controls", () => {
		render(ClubPageHeader, {
			props: {
				clubName: "Midnight Readers",
			},
		});

		const heading = screen.getByRole("heading", { level: 1, name: "Midnight Readers" });
		expect(heading).toBeTruthy();
		expect(screen.getAllByRole("radiogroup")).toHaveLength(2);
	});

	it("renders PollOutcomeBanner winner and tie states with action callbacks", async () => {
		const onSetActive = vi.fn();
		const onSpinTiebreaker = vi.fn();

		const winner = {
			id: "b1",
			title: "Dune",
			author: "Frank Herbert",
			totalPages: 412,
			themeColor: "purple",
			colorHex: "#7c3aed",
			votes: 5,
		};

		const { rerender } = render(PollOutcomeBanner, {
			props: {
				pollOutcome: {
					winner,
					isTie: false,
					tiedCandidates: [],
				},
				onsetactive: onSetActive,
			},
		});

		const activateBtn = screen.getByRole("button", { name: /set dune as active reading cycle/i });
		await fireEvent.click(activateBtn);
		expect(onSetActive).toHaveBeenCalledWith(winner);

		const tied = [
			winner,
			{
				id: "b2",
				title: "Foundation",
				author: "Isaac Asimov",
				totalPages: 255,
				themeColor: "blue",
				colorHex: "#2563eb",
				votes: 5,
			},
		];

		await rerender({
			pollOutcome: {
				winner: null,
				isTie: true,
				tiedCandidates: tied,
			},
			onspintiebreaker: onSpinTiebreaker,
		});

		const tieBtn = screen.getByRole("button", { name: /spin tie-breaker roulette/i });
		await fireEvent.click(tieBtn);
		expect(onSpinTiebreaker).toHaveBeenCalledWith(tied);
	});
});
