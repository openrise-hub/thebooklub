import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import ReadingSprintBar from "./ReadingSprintBar.svelte";

afterEach(() => {
	vi.restoreAllMocks();
});

describe("ReadingSprintBar (DOM)", () => {
	it("renders active sprint progress, ambient soundscape buttons, and updates pages", async () => {
		const onprogresschange = vi.fn();
		const updatedSprint = {
			id: "sp-1",
			clubId: "club-1",
			cycleId: "cy-1",
			hostUserId: "u-1",
			hostUsername: "Clara",
			durationMinutes: 25,
			startedAt: Date.now() - 60000,
			endsAt: Date.now() + 24 * 60000,
			status: "active" as const,
			totalPagesRead: 15,
			participants: [
				{
					userId: "u-1",
					username: "Clara",
					avatarUrl: "",
					startPage: 20,
					currentPage: 35,
					pagesRead: 15,
				},
			],
		};

		vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
			new Response(JSON.stringify({ success: true, sprint: updatedSprint }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			}),
		);

		render(ReadingSprintBar, {
			props: {
				clubId: "club-1",
				currentUserId: "u-1",
				currentPage: 30,
				totalPages: 300,
				userRole: "admin",
				initialSprint: {
					...updatedSprint,
					totalPagesRead: 10,
					participants: [
						{
							userId: "u-1",
							username: "Clara",
							avatarUrl: "",
							startPage: 20,
							currentPage: 30,
							pagesRead: 10,
						},
					],
				},
				onprogresschange,
			},
		});

		expect(screen.getByText(/\+10 pages together/i)).toBeTruthy();
		expect(screen.getByRole("link", { name: /Club Night Mode/i })).toBeTruthy();

		const addFiveBtn = screen.getByRole("button", { name: "+5p" });
		await fireEvent.click(addFiveBtn);

		await waitFor(() => {
			expect(onprogresschange).toHaveBeenCalledWith(35);
		});
		expect(screen.getByRole("button", { name: "Rain" })).toBeTruthy();
	});
});
