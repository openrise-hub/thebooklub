import { convertProgressToPage, evaluateCheckpointPace } from "#lib/club/checkpoints.ts";
import { buildClubCalendarIcs } from "#lib/server/ics.ts";
import { formatWebhookPayload, maskWebhookUrl, validateWebhookUrl } from "#lib/server/webhooks.ts";
import { describe, expect, it } from "vitest";

describe("Checkpoints, Progress Conversion, ICS, and Webhook Utilities", () => {
	it("converts audiobook percentages and physical chapters accurately onto page counts", () => {
		expect(convertProgressToPage("percent", 50, 400)).toBe(200);
		expect(convertProgressToPage("percent", 120, 400)).toBe(400);
		expect(convertProgressToPage("chapter", 10, 400, 20)).toBe(200);
		expect(convertProgressToPage("page", 142, 400)).toBe(142);
	});

	it("evaluates ahead, on_track, behind, and completed checkpoint pace statuses", () => {
		const now = Date.UTC(2026, 5, 10);
		const checkpoints = [
			{ id: "c1", title: "Week 1", targetPage: 100, dueDate: Date.UTC(2026, 5, 14) },
			{ id: "c2", title: "Week 2", targetPage: 200, dueDate: Date.UTC(2026, 5, 21) },
		];

		expect(evaluateCheckpointPace(118, 300, checkpoints, now)).toMatchObject({
			status: "ahead",
			pagesDelta: 18,
		});
		expect(evaluateCheckpointPace(100, 300, checkpoints, now)).toMatchObject({
			status: "on_track",
			pagesDelta: 0,
		});
		expect(evaluateCheckpointPace(88, 300, checkpoints, now)).toMatchObject({
			status: "behind",
			pagesDelta: -12,
		});
		expect(evaluateCheckpointPace(300, 300, checkpoints, now).status).toBe("completed");
	});

	it("generates valid RFC 5545 iCalendar output with cycle, checkpoints, and active poll", () => {
		const ics = buildClubCalendarIcs({
			clubId: "club-123",
			clubName: "Sci-Fi, Readers",
			activeCycle: { id: "cyc-1", bookTitle: "Dune", endDate: Date.UTC(2026, 6, 1, 18, 0, 0) },
			checkpoints: [
				{
					id: "cp-1",
					title: "Part One",
					targetPage: 120,
					dueDate: Date.UTC(2026, 5, 20, 18, 0, 0),
				},
			],
			activePoll: { id: "poll-1", expiresAt: Date.UTC(2026, 5, 25, 12, 0, 0) },
			nowMs: Date.UTC(2026, 5, 10, 12, 0, 0),
		});

		expect(ics).toContain("BEGIN:VCALENDAR");
		expect(ics).toContain("END:VCALENDAR");
		expect(ics).toContain("SUMMARY:[Sci-Fi\\, Readers] Finish: Dune");
		expect(ics).toContain("SUMMARY:[Sci-Fi\\, Readers] Part One (Page 120)");
		expect(ics).toContain("Book Selection Ballot Closes");
	});

	it("blocks SSRF webhook URLs targeting localhost, private networks, or plain HTTP", () => {
		expect(validateWebhookUrl("http://discord.com/api/webhooks/123").valid).toBe(false);
		expect(validateWebhookUrl("https://localhost:8080/hook").valid).toBe(false);
		expect(validateWebhookUrl("https://127.0.0.1/hook").valid).toBe(false);
		expect(validateWebhookUrl("https://169.254.169.254/latest/meta-data").valid).toBe(false);
		expect(validateWebhookUrl("https://10.0.0.5/internal").valid).toBe(false);
		expect(validateWebhookUrl("https://192.168.1.1/hook").valid).toBe(false);
		expect(validateWebhookUrl("https://user:pass@discord.com/api/webhooks/1").valid).toBe(false);

		const ok = validateWebhookUrl("https://discord.com/api/webhooks/12345/secretToken99");
		expect(ok.valid).toBe(true);
		expect(maskWebhookUrl(ok.url ?? "")).toBe("https://discord.com...oken99");

		const discordPayload = formatWebhookPayload("discord", {
			type: "cycle_started",
			clubName: "Sci-Fi",
			title: "New Book",
			message: "Reading Dune",
		});
		expect(discordPayload.content).toBe("[Sci-Fi] New Book");
	});
});
