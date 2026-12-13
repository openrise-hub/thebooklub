import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import ProgressSyncModal from "./ProgressSyncModal.svelte";
import RaceTrack from "./RaceTrack.svelte";

afterEach(() => {
	cleanup();
});

describe("Checkpoints Pace Nudge and Multi-Format Progress Sync (DOM)", () => {
	it("converts audiobook percentage to page number in ProgressSyncModal and invokes onsave", async () => {
		const handleSave = vi.fn().mockResolvedValue(undefined);
		const handleClose = vi.fn();

		render(ProgressSyncModal, {
			props: {
				isOpen: true,
				bookTitle: "Dune",
				currentPage: 40,
				totalPages: 400,
				onsave: handleSave,
				onclose: handleClose,
			},
		});

		const audioModeBtn = screen.getByRole("button", { name: /audiobook %/i });
		await fireEvent.click(audioModeBtn);

		const slider = screen.getByRole("slider");
		await fireEvent.input(slider, { target: { value: "50" } });

		expect(screen.getByText(/Page 200 \/ 400 \(50%\)/)).toBeTruthy();

		const saveBtn = screen.getByRole("button", { name: /^save$/i });
		await fireEvent.click(saveBtn);

		expect(handleSave).toHaveBeenCalledWith(200);
	});

	it("renders checkpoint milestone pin and pace nudge banner on RaceTrack", () => {
		render(RaceTrack, {
			props: {
				totalPages: 400,
				currentUserPage: 120,
				members: [{ id: "u1", username: "ReaderA", avatarUrl: "", currentPage: 120 }],
				readingCheckpoints: [
					{
						id: "cp-1",
						title: "Week 1 Goal",
						targetPage: 100,
						dueDate: Date.now() + 86400000 * 3,
					},
				],
			},
		});

		expect(screen.getByText(/Week 1 Goal \(Page 100\)/)).toBeTruthy();
		expect(screen.getByText(/20 pages ahead of pace/i)).toBeTruthy();
		expect(screen.getByLabelText("Checkpoint Week 1 Goal at page 100")).toBeTruthy();
	});
});
