import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import EpubViewer from "./EpubViewer.svelte";
import ReaderHighlightsDrawer from "./ReaderHighlightsDrawer.svelte";

afterEach(() => {
	vi.restoreAllMocks();
});

describe("ReaderHighlightsDrawer and EpubViewer", () => {
	it("renders unlocked highlights and spoiler shield count in ReaderHighlightsDrawer", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
			new Response(
				JSON.stringify({
					success: true,
					lockedFutureCount: 3,
					highlights: [
						{
							id: "hl-1",
							userId: "u-1",
							username: "Maya",
							avatarUrl: null,
							pageNumber: 12,
							quote: "A brilliant turning point.",
							note: "Loved this line!",
							color: "yellow",
							reactions: { "🔥": ["u-2"] },
							createdAt: Date.now(),
						},
					],
				}),
				{ status: 200, headers: { "Content-Type": "application/json" } },
			),
		);

		render(ReaderHighlightsDrawer, {
			props: {
				clubId: "club-1",
				currentPage: 12,
				currentUserId: "u-1",
			},
		});

		expect(await screen.findByText(/A brilliant turning point/)).toBeTruthy();
		expect(screen.getByText(/3 future highlights hidden/)).toBeTruthy();
	});

	it("renders reflowable chapters in EpubViewer and toggles dyslexia spacing", async () => {
		const onpagechange = vi.fn();
		render(EpubViewer, {
			props: {
				isOpen: true,
				clubId: "club-1",
				bookTitle: "Piranesi",
				bookAuthor: "Susanna Clarke",
				epubUrl: "/api/club/club-1/pdf?fileKey=test.epub",
				cacheKey: "test.epub",
				totalPages: 250,
				initialChapters: [
					{
						id: "ch1",
						title: "The House",
						paragraphs: ["The Beauty of the House is immeasurable."],
					},
					{
						id: "ch2",
						title: "The Tides",
						paragraphs: ["The ocean rises on the Vestibule stairs."],
					},
				],
				onpagechange,
			},
		});

		expect(screen.getByText("The House")).toBeTruthy();
		expect(screen.getByText("The Beauty of the House is immeasurable.")).toBeTruthy();

		const dyslexiaBtn = screen.getByRole("button", { name: /Dyslexia Spacing/i });
		await fireEvent.click(dyslexiaBtn);
		expect(dyslexiaBtn.getAttribute("aria-pressed")).toBe("true");

		const nextBtn = screen.getByRole("button", { name: /Next Chapter/i });
		await fireEvent.click(nextBtn);
		expect(screen.getByText("The Tides")).toBeTruthy();
		expect(onpagechange).toHaveBeenCalledWith(250, 250);
	});
});
