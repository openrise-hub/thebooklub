import type { ReadingCheckpoint } from "#lib/club/checkpoints.ts";

export interface ClubCalendarInput {
	clubId: string;
	clubName: string;
	activeCycle: {
		id: string;
		bookTitle: string;
		endDate: number;
	} | null;
	checkpoints: ReadingCheckpoint[];
	activePoll: {
		id: string;
		expiresAt: number;
	} | null;
	nowMs?: number;
}

function escapeIcsText(value: string): string {
	return value
		.replace(/\\/g, "\\\\")
		.replace(/\r?\n/g, "\\n")
		.replace(/,/g, "\\,")
		.replace(/;/g, "\\;");
}

function formatIcsUtc(timestampMs: number): string {
	const d = new Date(timestampMs);
	const pad = (n: number) => String(n).padStart(2, "0");
	return (
		`${d.getUTCFullYear()}` +
		`${pad(d.getUTCMonth() + 1)}` +
		`${pad(d.getUTCDate())}T` +
		`${pad(d.getUTCHours())}` +
		`${pad(d.getUTCMinutes())}` +
		`${pad(d.getUTCSeconds())}Z`
	);
}

function buildEventBlock(options: {
	uid: string;
	dtstamp: string;
	startMs: number;
	summary: string;
	description: string;
}): string[] {
	const endMs = options.startMs + 60 * 60 * 1000;
	return [
		"BEGIN:VEVENT",
		`UID:${options.uid}@thebooklub.app`,
		`DTSTAMP:${options.dtstamp}`,
		`DTSTART:${formatIcsUtc(options.startMs)}`,
		`DTEND:${formatIcsUtc(endMs)}`,
		`SUMMARY:${escapeIcsText(options.summary)}`,
		`DESCRIPTION:${escapeIcsText(options.description)}`,
		"END:VEVENT",
	];
}

export function buildClubCalendarIcs(input: ClubCalendarInput): string {
	const dtstamp = formatIcsUtc(input.nowMs ?? Date.now());
	const lines: string[] = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//TheBookLub//Book Club Schedule//EN",
		"CALSCALE:GREGORIAN",
		"METHOD:PUBLISH",
		`X-WR-CALNAME:${escapeIcsText(`${input.clubName} Reading Schedule`)}`,
	];

	if (input.activeCycle) {
		lines.push(
			...buildEventBlock({
				uid: `cycle-${input.activeCycle.id}`,
				dtstamp,
				startMs: input.activeCycle.endDate,
				summary: `[${input.clubName}] Finish: ${input.activeCycle.bookTitle}`,
				description: `Reading cycle deadline for ${input.activeCycle.bookTitle}.`,
			}),
		);
	}

	for (const cp of input.checkpoints) {
		lines.push(
			...buildEventBlock({
				uid: `checkpoint-${cp.id}`,
				dtstamp,
				startMs: cp.dueDate,
				summary: `[${input.clubName}] ${cp.title} (Page ${cp.targetPage})`,
				description: `Reading checkpoint target: Page ${cp.targetPage}.`,
			}),
		);
	}

	if (input.activePoll) {
		lines.push(
			...buildEventBlock({
				uid: `poll-${input.activePoll.id}`,
				dtstamp,
				startMs: input.activePoll.expiresAt,
				summary: `[${input.clubName}] Book Selection Ballot Closes`,
				description: "Cast your vote before the club selection ballot closes.",
			}),
		);
	}

	lines.push("END:VCALENDAR");
	return `${lines.join("\r\n")}\r\n`;
}
