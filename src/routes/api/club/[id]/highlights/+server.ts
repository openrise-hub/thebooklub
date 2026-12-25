import { isClubStaffRole, requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { readingCycles, readingHighlights } from "#lib/server/db/schema.ts";
import { safeJsonParse } from "#lib/server/json.ts";
import { parseJsonObjectBody, readFiniteNumber, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, asc, desc, eq } from "drizzle-orm";

const HIGHLIGHT_COLORS = ["yellow", "purple", "blue", "green"] as const;
const ALLOWED_EMOJIS = ["🔥", "💡", "🤯", "❤️"] as const;

type ReactionsMap = Record<string, string[]>;

function parseReactions(raw: string): ReactionsMap {
	const parsed = safeJsonParse<Record<string, unknown>>(raw, {});
	const clean: ReactionsMap = {};
	for (const [emoji, users] of Object.entries(parsed)) {
		if (Array.isArray(users)) {
			clean[emoji] = users.filter((u): u is string => typeof u === "string");
		}
	}
	return clean;
}

export const GET: RequestHandler = async ({ params, url, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const activeCycleRows = await db
		.select({ id: readingCycles.id })
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")))
		.orderBy(desc(readingCycles.createdAt))
		.limit(1);

	if (activeCycleRows.length === 0) {
		return json({ success: true, highlights: [], lockedFutureCount: 0 });
	}

	const requestedPageParam = url.searchParams.get("page");
	const requestedPage = requestedPageParam ? Number.parseInt(requestedPageParam, 10) : null;
	const memberPage = access.member.currentPage;

	const rows = await db
		.select()
		.from(readingHighlights)
		.where(
			and(
				eq(readingHighlights.clubId, clubId),
				eq(readingHighlights.cycleId, activeCycleRows[0].id),
			),
		)
		.orderBy(asc(readingHighlights.pageNumber), desc(readingHighlights.createdAt));

	let lockedFutureCount = 0;
	const visible = [];

	for (const row of rows) {
		const isUnlocked = row.pageNumber <= memberPage || row.userId === user.id;
		if (!isUnlocked) {
			lockedFutureCount++;
			continue;
		}
		if (
			requestedPage !== null &&
			!Number.isNaN(requestedPage) &&
			row.pageNumber !== requestedPage
		) {
			continue;
		}
		visible.push({
			id: row.id,
			userId: row.userId,
			username: row.username,
			avatarUrl: row.avatarUrl,
			pageNumber: row.pageNumber,
			quote: row.quote,
			note: row.note,
			color: row.color,
			reactions: parseReactions(row.reactionsJson),
			createdAt: row.createdAt,
		});
	}

	return json({
		success: true,
		memberPage,
		lockedFutureCount,
		highlights: visible,
	});
};

function validateHighlightInput(
	data: Record<string, unknown>,
	maxPages: number,
):
	| { ok: true; quote: string; note: string | null; pageNumber: number; color: string }
	| { ok: false; error: string } {
	const quote = (readString(data.quote) ?? "").trim();
	const noteRaw = (readString(data.note) ?? "").trim();
	const pageRaw = readFiniteNumber(data.pageNumber);
	const colorRaw = readString(data.color) ?? "yellow";

	if (!quote || quote.length > 500) {
		return { ok: false, error: "Highlight quote must be 1 to 500 characters" };
	}
	if (noteRaw.length > 500) {
		return { ok: false, error: "Margin note cannot exceed 500 characters" };
	}
	if (pageRaw === undefined || pageRaw < 1 || pageRaw > maxPages) {
		return { ok: false, error: `Page number must be between 1 and ${maxPages}` };
	}

	const color = HIGHLIGHT_COLORS.includes(colorRaw as (typeof HIGHLIGHT_COLORS)[number])
		? colorRaw
		: "yellow";
	return { ok: true, quote, note: noteRaw || null, pageNumber: Math.floor(pageRaw), color };
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) return json({ success: false, error: parsed.error }, { status: 400 });

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const activeCycleRows = await db
		.select({ id: readingCycles.id, bookPageCount: readingCycles.bookPageCount })
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")))
		.orderBy(desc(readingCycles.createdAt))
		.limit(1);

	if (activeCycleRows.length === 0) {
		return json({ success: false, error: "No active reading cycle found" }, { status: 404 });
	}

	const validated = validateHighlightInput(parsed.data, activeCycleRows[0].bookPageCount);
	if (!validated.ok) return json({ success: false, error: validated.error }, { status: 400 });

	const record = {
		id: `hl-${crypto.randomUUID()}`,
		clubId,
		cycleId: activeCycleRows[0].id,
		userId: user.id,
		username: user.username,
		avatarUrl: user.avatarUrl,
		pageNumber: validated.pageNumber,
		quote: validated.quote,
		note: validated.note,
		color: validated.color,
		reactionsJson: "{}",
		createdAt: Date.now(),
	};

	await db.insert(readingHighlights).values(record);

	return json(
		{
			success: true,
			highlight: {
				id: record.id,
				userId: record.userId,
				username: record.username,
				avatarUrl: record.avatarUrl,
				pageNumber: record.pageNumber,
				quote: record.quote,
				note: record.note,
				color: record.color,
				reactions: {} as ReactionsMap,
				createdAt: record.createdAt,
			},
		},
		{ status: 201 },
	);
};

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) return json({ success: false, error: parsed.error }, { status: 400 });

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const highlightId = readString(parsed.data.highlightId)?.trim() ?? "";
	const emoji = readString(parsed.data.emoji)?.trim() ?? "";

	if (!highlightId || !ALLOWED_EMOJIS.includes(emoji as (typeof ALLOWED_EMOJIS)[number])) {
		return json(
			{ success: false, error: "Valid highlightId and reaction emoji required" },
			{ status: 400 },
		);
	}

	const rows = await db
		.select()
		.from(readingHighlights)
		.where(and(eq(readingHighlights.id, highlightId), eq(readingHighlights.clubId, clubId)))
		.limit(1);

	if (rows.length === 0) {
		return json({ success: false, error: "Highlight not found" }, { status: 404 });
	}

	const reactions = parseReactions(rows[0].reactionsJson);
	const existing = new Set(reactions[emoji] ?? []);
	if (existing.has(user.id)) {
		existing.delete(user.id);
	} else {
		existing.add(user.id);
	}
	reactions[emoji] = Array.from(existing);

	await db
		.update(readingHighlights)
		.set({ reactionsJson: JSON.stringify(reactions) })
		.where(eq(readingHighlights.id, highlightId));

	return json({ success: true, highlightId, reactions });
};

export const DELETE: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) return json({ success: false, error: parsed.error }, { status: 400 });

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const highlightId = readString(parsed.data.highlightId)?.trim() ?? "";
	if (!highlightId) return json({ success: false, error: "Missing highlightId" }, { status: 400 });

	const rows = await db
		.select()
		.from(readingHighlights)
		.where(and(eq(readingHighlights.id, highlightId), eq(readingHighlights.clubId, clubId)))
		.limit(1);

	if (rows.length === 0)
		return json({ success: false, error: "Highlight not found" }, { status: 404 });

	if (rows[0].userId !== user.id && !isClubStaffRole(access.role)) {
		return json(
			{ success: false, error: "Not authorized to delete this highlight" },
			{ status: 403 },
		);
	}

	await db.delete(readingHighlights).where(eq(readingHighlights.id, highlightId));
	return json({ success: true, deletedId: highlightId });
};
