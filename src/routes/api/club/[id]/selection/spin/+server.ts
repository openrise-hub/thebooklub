import { pickRandomWinnerIndex } from "#lib/club/roulette.ts";
import { MAX_CANDIDATE_BOOKS, MIN_CANDIDATE_BOOKS } from "#lib/constants/club.ts";
import { ROULETTE_SPIN_DURATION_MS } from "#lib/constants/selection.ts";
import { requireClubModerator } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import {
	isPlainObject,
	parseJsonObjectBody,
	readFiniteNumber,
	readString,
} from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";

interface SpinCandidate {
	id: string;
	title: string;
	author: string;
	coverUrl?: string;
	totalPages: number;
}

function parseSpinCandidates(raw: unknown): SpinCandidate[] | null {
	if (!Array.isArray(raw)) return null;
	const list: SpinCandidate[] = [];
	for (const item of raw) {
		if (!isPlainObject(item)) return null;
		const id = readString(item.id)?.trim();
		const title = readString(item.title)?.trim();
		const author = readString(item.author)?.trim();
		const totalPages = readFiniteNumber(item.totalPages) ?? 0;
		if (!id || !title || !author) return null;
		list.push({
			id,
			title,
			author,
			coverUrl: readString(item.coverUrl),
			totalPages,
		});
	}
	return list;
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) {
		return json({ error: "Missing club ID" }, { status: 400 });
	}

	if (!user) {
		return json({ error: "Authentication required to spin selection roulette" }, { status: 401 });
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
		"Only club administrators or moderators can spin selection roulette",
	);
	if (!access.ok) {
		return json({ error: access.error }, { status: access.status });
	}

	const candidates = parseSpinCandidates(parsed.data.candidates ?? []);
	if (!candidates) {
		return json({ error: "Invalid candidate list" }, { status: 400 });
	}

	if (candidates.length < MIN_CANDIDATE_BOOKS) {
		return json(
			{ error: `Roulette requires at least ${MIN_CANDIDATE_BOOKS} candidate books.` },
			{ status: 400 },
		);
	}

	if (candidates.length > MAX_CANDIDATE_BOOKS) {
		return json(
			{ error: `Roulette cannot exceed ${MAX_CANDIDATE_BOOKS} candidate books.` },
			{ status: 400 },
		);
	}

	const winnerIndex = pickRandomWinnerIndex(candidates.length);
	const winner = candidates[winnerIndex];
	const seed = Math.floor(Math.random() * 1000000);

	return json({
		success: true,
		winnerIndex,
		winner,
		durationMs: ROULETTE_SPIN_DURATION_MS,
		seed,
	});
};
