import fs from "node:fs";
import path from "node:path";
import { formatPollCountdown } from "#lib/club/poll.ts";
import { createProgressSynchronizer } from "#lib/club/progress.ts";
import { calculateTimeRemaining } from "#lib/club/selection.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("Core Workflow Regressions", () => {
	it("guards invalid date strings in formatPollCountdown and calculateTimeRemaining", () => {
		const pollRes = formatPollCountdown("not-a-valid-date");
		expect(pollRes.isExpired).toBe(true);
		expect(pollRes.label).not.toContain("NaN");
		expect(Number.isNaN(pollRes.hours)).toBe(false);

		const selRes = calculateTimeRemaining("not-a-valid-date");
		expect(selRes.isExpired).toBe(true);
		expect(selRes.totalMs).toBe(0);
		expect(Number.isNaN(selRes.hours)).toBe(false);
	});

	describe("createProgressSynchronizer AbortController", () => {
		beforeEach(() => {
			vi.useFakeTimers();
		});

		afterEach(() => {
			vi.useRealTimers();
		});

		it("passes AbortSignal to fetch and aborts in-flight sync on cancel", async () => {
			let capturedSignal: AbortSignal | undefined;
			const mockFetch = vi.fn((_url: string, init?: RequestInit) => {
				capturedSignal = init?.signal ?? undefined;
				return new Promise(() => {});
			});

			const sync = createProgressSynchronizer("club-abort-1", {
				fetchFn: mockFetch as unknown as typeof fetch,
			});
			sync.syncPage(42, 200);
			vi.advanceTimersByTime(350);

			expect(mockFetch).toHaveBeenCalledTimes(1);
			expect(capturedSignal).toBeDefined();
			expect(capturedSignal?.aborted).toBe(false);

			sync.cancel();
			expect(capturedSignal?.aborted).toBe(true);
		});
	});

	it("removes unpkg CDN scripts from PDFViewer and {@html} from QRCodeModal", () => {
		const pdfSource = fs.readFileSync(
			path.resolve(process.cwd(), "src/lib/components/PDFViewer.svelte"),
			"utf8",
		);
		expect(pdfSource).not.toContain("unpkg.com");
		expect(pdfSource).toContain("downloadUrl");
		expect(pdfSource).toContain("destroy");

		const qrSource = fs.readFileSync(
			path.resolve(process.cwd(), "src/lib/components/QRCodeModal.svelte"),
			"utf8",
		);
		expect(qrSource).not.toContain("{@html");
	});

	it("wires all five previously unmounted components and removes coming-soon placeholders", () => {
		const dashboardSource = fs.readFileSync(
			path.resolve(process.cwd(), "src/routes/club/[id]/+page.svelte"),
			"utf8",
		);
		const selectSource = fs.readFileSync(
			path.resolve(process.cwd(), "src/routes/club/[id]/select/+page.svelte"),
			"utf8",
		);
		const combined = `${dashboardSource}\n${selectSource}`;

		expect(dashboardSource).not.toMatch(/coming soon/i);
		expect(combined).toContain("Roulette.svelte");
		expect(combined).toContain("SelectionPoll.svelte");
		expect(combined).toContain("QRCodeModal.svelte");
		expect(combined).toContain("ExportModal.svelte");
		expect(combined).toContain("SocialCard.svelte");
	});
});
