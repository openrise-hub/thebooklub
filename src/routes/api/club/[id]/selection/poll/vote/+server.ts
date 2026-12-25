import { sanitizeRankedBallot, tallyRankedChoice } from "#lib/club/ranked-choice.ts";
import type { CandidateBook } from "#lib/club/selection.ts";
import { requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import {
	pollVotes,
	rankedBallots,
	selectionNominations,
	selectionPolls,
} from "#lib/server/db/schema.ts";
import { safeJsonParse, safeParseStringArray } from "#lib/server/json.ts";
import { parseJsonObjectBody, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

async function submitRankedBallot(
	db: Awaited<ReturnType<typeof getDb>>,
	pollId: string,
	clubId: string,
	userId: string,
	candidates: CandidateBook[],
	validCandidateIds: Set<string>,
	rawRankings: unknown,
	now: number,
) {
	if (!Array.isArray(rawRankings)) {
		return json({ error: "Rankings array is required for ranked-choice polls" }, { status: 400 });
	}
	const stringRankings = rawRankings.filter((item): item is string => typeof item === "string");
	const rankings = sanitizeRankedBallot(stringRankings, validCandidateIds);
	if (rankings.length === 0) {
		return json({ error: "Select at least one valid candidate to rank" }, { status: 400 });
	}

	await db
		.insert(rankedBallots)
		.values({
			id: `rbal-${crypto.randomUUID()}`,
			pollId,
			userId,
			rankings: JSON.stringify(rankings),
			createdAt: now,
		})
		.onConflictDoUpdate({
			target: [rankedBallots.pollId, rankedBallots.userId],
			set: { rankings: JSON.stringify(rankings), createdAt: now },
		});

	const allBallotRows = await db
		.select({ rankings: rankedBallots.rankings })
		.from(rankedBallots)
		.where(eq(rankedBallots.pollId, pollId));

	const allBallots = allBallotRows.map((row) => safeParseStringArray(row.rankings));
	const rankedTally = tallyRankedChoice(candidates, allBallots);

	return json({
		success: true,
		clubId,
		mode: "ranked",
		rankings,
		rankedTally,
		timestamp: new Date(now).toISOString(),
	});
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) {
		return json({ error: "Missing club ID" }, { status: 400 });
	}

	if (!user) {
		return json(
			{ error: "Authentication required to vote in book selection poll" },
			{ status: 401 },
		);
	}

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) {
		return json({ error: parsed.error }, { status: 400 });
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ error: access.error }, { status: access.status });
	}

	const activePoll = await db
		.select()
		.from(selectionPolls)
		.where(and(eq(selectionPolls.clubId, clubId), eq(selectionPolls.status, "active")))
		.limit(1);

	if (activePoll.length === 0) {
		return json({ error: "No active poll found for this club" }, { status: 404 });
	}

	const poll = activePoll[0];
	const now = Date.now();
	if (poll.expiresAt <= now) {
		return json({ error: "Poll has expired" }, { status: 400 });
	}

	const nominations = await db
		.select({ bookData: selectionNominations.bookData })
		.from(selectionNominations)
		.where(eq(selectionNominations.clubId, clubId));

	const candidates = nominations
		.map((n) => safeJsonParse<CandidateBook | null>(n.bookData, null))
		.filter((c): c is CandidateBook => c !== null && typeof c.id === "string" && c.id.length > 0);

	const validCandidateIds = new Set(candidates.map((c) => c.id));

	if (poll.mode === "ranked") {
		return submitRankedBallot(
			db,
			poll.id,
			clubId,
			user.id,
			candidates,
			validCandidateIds,
			parsed.data.rankings,
			now,
		);
	}

	const candidateId = readString(parsed.data.candidateId)?.trim();
	if (!candidateId) {
		return json({ error: "Missing candidate ID" }, { status: 400 });
	}

	if (validCandidateIds.size > 0 && !validCandidateIds.has(candidateId)) {
		return json({ error: "Candidate does not belong to this poll" }, { status: 400 });
	}

	await db
		.insert(pollVotes)
		.values({
			id: `vote-${crypto.randomUUID()}`,
			pollId: poll.id,
			userId: user.id,
			candidateId,
			createdAt: now,
		})
		.onConflictDoUpdate({
			target: [pollVotes.pollId, pollVotes.userId],
			set: { candidateId, createdAt: now },
		});

	return json({
		success: true,
		clubId,
		mode: "poll",
		votedCandidateId: candidateId,
		timestamp: new Date(now).toISOString(),
	});
};
