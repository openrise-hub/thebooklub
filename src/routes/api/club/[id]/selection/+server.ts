import { createCandidateBook, validateCandidateCount } from "#lib/club/selection.ts";
import {
	DEFAULT_POLL_HOURS,
	DEFAULT_SELECTION_MODE,
	type SelectionMode,
} from "#lib/constants/selection.ts";
import { requireClubMember, requireClubModerator } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { selectionNominations, selectionPolls } from "#lib/server/db/schema.ts";
import { safeJsonParse } from "#lib/server/json.ts";
import {
	isPlainObject,
	parseJsonObjectBody,
	readFiniteNumber,
	readString,
} from "#lib/server/validation.ts";
import { dispatchClubWebhooks } from "#lib/server/webhooks.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { eq } from "drizzle-orm";

interface RawCandidateInput {
	id?: string;
	title: string;
	author: string;
	coverUrl?: string;
	totalPages?: number;
}

function parseCandidateInputs(raw: unknown): RawCandidateInput[] | null {
	if (!Array.isArray(raw)) {
		return null;
	}
	const parsed: RawCandidateInput[] = [];
	for (const item of raw) {
		if (!isPlainObject(item)) return null;
		const title = readString(item.title)?.trim();
		const author = readString(item.author)?.trim();
		if (!title || !author) return null;
		parsed.push({
			id: readString(item.id),
			title,
			author,
			coverUrl: readString(item.coverUrl),
			totalPages: readFiniteNumber(item.totalPages),
		});
	}
	return parsed;
}

function resolveSelectionMode(raw: string | undefined): SelectionMode {
	if (raw === "poll") return "poll";
	if (raw === "ranked") return "ranked";
	return DEFAULT_SELECTION_MODE;
}

export const GET: RequestHandler = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) {
		return json({ error: "Missing club ID" }, { status: 400 });
	}

	if (!user) {
		return json({ error: "Authentication required" }, { status: 401 });
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ error: access.error }, { status: access.status });
	}

	const nominations = await db
		.select()
		.from(selectionNominations)
		.where(eq(selectionNominations.clubId, clubId));

	const activePoll = await db
		.select()
		.from(selectionPolls)
		.where(eq(selectionPolls.clubId, clubId))
		.limit(1);

	const candidates = nominations
		.map((n) => safeJsonParse<Record<string, unknown> | null>(n.bookData, null))
		.filter((c): c is Record<string, unknown> => c !== null);

	return json({
		clubId,
		candidates,
		session:
			activePoll.length > 0
				? {
						id: activePoll[0].id,
						clubId,
						mode: activePoll[0].mode === "ranked" ? "ranked" : "poll",
						status: activePoll[0].status,
						candidates,
						pollEndsAt: new Date(activePoll[0].expiresAt).toISOString(),
						createdAt: new Date(activePoll[0].createdAt).toISOString(),
					}
				: null,
	});
};

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) {
		return json({ error: "Missing club ID" }, { status: 400 });
	}

	if (!user) {
		return json({ error: "Authentication required to configure book selection" }, { status: 401 });
	}

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) {
		return json({ error: parsed.error }, { status: 400 });
	}

	const db = await getDb();
	const access = await requireClubModerator(
		db,
		clubId,
		user.id,
		"Only club administrators or moderators can configure book selection",
	);
	if (!access.ok) {
		return json({ error: access.error }, { status: access.status });
	}

	const rawCandidates = parseCandidateInputs(parsed.data.candidates ?? []);
	if (!rawCandidates) {
		return json({ error: "Invalid candidate list" }, { status: 400 });
	}

	const validation = validateCandidateCount(rawCandidates.length);
	if (!validation.valid) {
		return json({ error: validation.error }, { status: 400 });
	}

	const mode = resolveSelectionMode(readString(parsed.data.mode));
	const candidates = rawCandidates.map((c, idx) => createCandidateBook(c, idx));
	const requestedHours = readFiniteNumber(parsed.data.pollDurationHours) ?? DEFAULT_POLL_HOURS;
	const pollDurationHours = Math.min(168, Math.max(1, requestedHours));

	const now = Date.now();
	const pollEndsAt = now + pollDurationHours * 60 * 60 * 1000;
	const sessionId = `selection-${crypto.randomUUID()}`;
	const isTimedBallot = mode === "poll" || mode === "ranked";

	await db.transaction(async (tx) => {
		await tx.delete(selectionNominations).where(eq(selectionNominations.clubId, clubId));
		for (let i = 0; i < candidates.length; i++) {
			await tx.insert(selectionNominations).values({
				id: `nom-${crypto.randomUUID()}`,
				clubId,
				bookData: JSON.stringify(candidates[i]),
				colorIndex: i,
				nominatedBy: user.id,
				createdAt: now,
			});
		}

		await tx.delete(selectionPolls).where(eq(selectionPolls.clubId, clubId));
		if (isTimedBallot) {
			await tx.insert(selectionPolls).values({
				id: sessionId,
				clubId,
				mode,
				status: "active",
				expiresAt: pollEndsAt,
				createdAt: now,
			});
		}
	});

	const session = {
		id: sessionId,
		clubId,
		mode,
		status: "active",
		candidates,
		pollDurationHours: isTimedBallot ? pollDurationHours : undefined,
		pollEndsAt: isTimedBallot ? new Date(pollEndsAt).toISOString() : undefined,
		seed: Math.floor(Math.random() * 1000000),
		createdAt: new Date(now).toISOString(),
	};

	dispatchClubWebhooks(db, clubId, {
		type: "selection_launched",
		clubName: access.club.name,
		title: mode === "roulette" ? "Roulette Candidates Ready" : "Book Selection Ballot Opened",
		message: `${candidates.length} nominated books are ready for ${access.club.name}.`,
	}).catch(() => {});

	return json({
		success: true,
		session,
	});
};
