import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import MultiClubHub from "./MultiClubHub.svelte";
import RankedChoicePoll from "./RankedChoicePoll.svelte";
import TbrImportModal from "./TbrImportModal.svelte";

afterEach(() => {
	cleanup();
});

describe("Multi-Club Hub, Ranked-Choice Poll, and TBR Importer (DOM)", () => {
	it("renders MultiClubHub cards with progressbars, badges, and pending join requests", () => {
		render(MultiClubHub, {
			props: {
				myClubs: [
					{
						id: "club-1",
						name: "Apex Readers",
						cadence: "weekly",
						role: "admin",
						requireApproval: true,
						memberCount: 4,
						currentPage: 100,
						activeCycle: {
							id: "cyc-1",
							bookTitle: "Dune",
							bookAuthors: ["Frank Herbert"],
							bookCoverUrl: null,
							pageCount: 400,
							endDate: Date.now() + 86400000,
							progressPercent: 25,
						},
						spoilerSafeMessageCount: 3,
						hasOpenPoll: true,
						needsMyVote: true,
						pendingRequestCount: 2,
					},
				],
				pendingJoinRequests: [
					{
						id: "req-1",
						clubId: "club-2",
						clubName: "Secret Folio",
						createdAt: Math.floor(Date.now() / 1000),
					},
				],
			},
		});

		expect(screen.getByText("Apex Readers")).toBeTruthy();
		expect(screen.getByText("Dune")).toBeTruthy();
		expect(screen.getByText("Secret Folio")).toBeTruthy();
		const bar = screen.getByRole("progressbar");
		expect(bar.getAttribute("aria-valuenow")).toBe("100");
		expect(bar.getAttribute("aria-valuemax")).toBe("400");
	});

	it("reorders candidates in RankedChoicePoll and submits ranked preferences", async () => {
		const handleRankVote = vi.fn().mockResolvedValue(undefined);
		render(RankedChoicePoll, {
			props: {
				candidates: [
					{
						id: "c1",
						title: "Dune",
						author: "Frank Herbert",
						totalPages: 412,
						themeColor: "purple",
						colorHex: "#46178f",
						votes: 0,
					},
					{
						id: "c2",
						title: "Piranesi",
						author: "Susanna Clarke",
						totalPages: 272,
						themeColor: "blue",
						colorHex: "#1368ce",
						votes: 0,
					},
				],
				endsAt: new Date(Date.now() + 3600_000).toISOString(),
				onrankvote: handleRankVote,
			},
		});

		const moveUpBtn = screen.getByRole("button", { name: "Move Piranesi up" });
		await fireEvent.click(moveUpBtn);

		const submitBtn = screen.getByRole("button", { name: /submit ranked ballot/i });
		await fireEvent.click(submitBtn);

		expect(handleRankVote).toHaveBeenCalledWith(["c2", "c1"]);
	});

	it("parses pasted Goodreads CSV in TbrImportModal and imports selected books", async () => {
		const handleImport = vi.fn();
		const handleClose = vi.fn();

		render(TbrImportModal, {
			props: {
				isOpen: true,
				maxSelectable: 5,
				onimport: handleImport,
				onclose: handleClose,
			},
		});

		const textarea = screen.getByPlaceholderText(/Frank Herbert/i);
		await fireEvent.input(textarea, {
			target: {
				value:
					"Title,Author,Number of Pages,Exclusive Shelf\nDune,Frank Herbert,412,to-read\nPiranesi,Susanna Clarke,272,to-read",
			},
		});

		expect(screen.getByText(/Detected format: GOODREADS/)).toBeTruthy();
		const importBtn = screen.getByRole("button", { name: /import 2 books/i });
		await fireEvent.click(importBtn);

		expect(handleImport).toHaveBeenCalledTimes(1);
		expect(handleImport.mock.calls[0][0]).toHaveLength(2);
		expect(handleClose).toHaveBeenCalledTimes(1);
	});
});
