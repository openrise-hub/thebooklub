import { requireClubMember } from "$lib/server/club-auth";
import { getDb } from "$lib/server/db/index";
import { pollVotes, selectionNominations, selectionPolls } from "$lib/server/db/schema";
import { safeJsonParse } from "$lib/server/json";
import { parseJsonObjectBody, readString } from "$lib/server/validation";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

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

	const candidateId = readString(parsed.data.candidateId)?.trim();
	if (!candidateId) {
		return json({ error: "Missing candidate ID" }, { status: 400 });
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

	const validCandidateIds = new Set(
		nominations
			.map((n) => safeJsonParse<{ id?: string } | null>(n.bookData, null)?.id)
			.filter((id): id is string => typeof id === "string" && id.length > 0),
	);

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
		votedCandidateId: candidateId,
		timestamp: new Date(now).toISOString(),
	});
};
