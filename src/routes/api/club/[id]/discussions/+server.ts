import { validateDiscussionMessage } from "#lib/club/discussion.ts";
import { requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { discussions } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readFiniteNumber, readString } from "#lib/server/validation.ts";
import type { DiscussionMessage } from "#lib/types/discussion.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { asc, eq } from "drizzle-orm";

export const GET: RequestHandler = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json(
			{ success: false, error: "Authentication required to view club discussions" },
			{ status: 401 },
		);
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	const records = await db
		.select()
		.from(discussions)
		.where(eq(discussions.clubId, clubId))
		.orderBy(asc(discussions.createdAt));

	const messages: DiscussionMessage[] = records.map((r) => ({
		id: r.id,
		clubId: r.clubId,
		cycleId: r.cycleId,
		userId: r.userId,
		username: r.username,
		avatarUrl: r.avatarUrl,
		content: r.content,
		pageReference: r.pageReference,
		createdAt: r.createdAt,
	}));

	return json({
		success: true,
		clubId,
		messages,
	});
};

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json(
			{ success: false, error: "Authentication required to post messages" },
			{ status: 401 },
		);
	}

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) {
		return json({ success: false, error: parsed.error }, { status: 400 });
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	const content = readString(parsed.data.content) ?? "";
	const pageReference = readFiniteNumber(parsed.data.pageReference) ?? Number.NaN;
	const cycleId = readString(parsed.data.cycleId)?.trim() || "cycle-active";

	const validation = validateDiscussionMessage(content, pageReference, 10000);
	if (!validation.valid) {
		return json({ success: false, error: validation.error }, { status: 400 });
	}

	const msgId = `msg-${crypto.randomUUID()}`;
	const now = Date.now();

	const newMessage: DiscussionMessage = {
		id: msgId,
		clubId,
		cycleId,
		userId: user.id,
		username: user.username,
		avatarUrl: user.avatarUrl,
		content: content.trim(),
		pageReference: Math.floor(pageReference),
		createdAt: now,
	};

	await db.insert(discussions).values({
		id: msgId,
		clubId,
		cycleId,
		userId: user.id,
		username: user.username,
		avatarUrl: user.avatarUrl,
		content: content.trim(),
		pageReference: Math.floor(pageReference),
		createdAt: now,
	});

	return json({
		success: true,
		message: newMessage,
	});
};
