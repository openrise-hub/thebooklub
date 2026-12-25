import { isClubStaffRole, requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { cycleWikiEntries, readingCycles } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readFiniteNumber, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, asc, desc, eq } from "drizzle-orm";

const WIKI_CATEGORIES = ["character", "place", "term", "quote"] as const;
type WikiCategory = (typeof WIKI_CATEGORIES)[number];

export const GET: RequestHandler = async ({ params, locals }) => {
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
		return json({ success: true, entries: [] });
	}

	const entries = await db
		.select()
		.from(cycleWikiEntries)
		.where(
			and(eq(cycleWikiEntries.clubId, clubId), eq(cycleWikiEntries.cycleId, activeCycleRows[0].id)),
		)
		.orderBy(asc(cycleWikiEntries.pageReference), desc(cycleWikiEntries.createdAt));

	return json({ success: true, entries });
};

function validateWikiInput(
	data: Record<string, unknown>,
	maxPages: number,
):
	| { ok: true; category: WikiCategory; title: string; content: string; pageReference: number }
	| { ok: false; error: string } {
	const categoryRaw = readString(data.category)?.trim() ?? "";
	if (!WIKI_CATEGORIES.includes(categoryRaw as WikiCategory)) {
		return { ok: false, error: "Invalid wiki category" };
	}
	const title = (readString(data.title) ?? "").trim();
	const content = (readString(data.content) ?? "").trim();
	const rawPage = readFiniteNumber(data.pageReference) ?? 0;

	if (!title || title.length > 100) {
		return { ok: false, error: "Title must be 1 to 100 characters" };
	}
	if (!content || content.length > 1000) {
		return { ok: false, error: "Content must be 1 to 1000 characters" };
	}
	return {
		ok: true,
		category: categoryRaw as WikiCategory,
		title,
		content,
		pageReference: Math.min(maxPages, Math.max(0, Math.floor(rawPage))),
	};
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

	const input = validateWikiInput(parsed.data, activeCycleRows[0].bookPageCount);
	if (!input.ok) {
		return json({ success: false, error: input.error }, { status: 400 });
	}

	const entry = {
		id: `wiki-${crypto.randomUUID()}`,
		clubId,
		cycleId: activeCycleRows[0].id,
		userId: user.id,
		username: user.username,
		category: input.category,
		title: input.title,
		content: input.content,
		pageReference: input.pageReference,
		createdAt: Date.now(),
	};

	await db.insert(cycleWikiEntries).values(entry);
	return json({ success: true, entry }, { status: 201 });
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

	const entryId = readString(parsed.data.entryId)?.trim();
	if (!entryId) return json({ success: false, error: "Missing entryId" }, { status: 400 });

	const rows = await db
		.select()
		.from(cycleWikiEntries)
		.where(and(eq(cycleWikiEntries.id, entryId), eq(cycleWikiEntries.clubId, clubId)))
		.limit(1);

	if (rows.length === 0) {
		return json({ success: false, error: "Entry not found" }, { status: 404 });
	}

	if (rows[0].userId !== user.id && !isClubStaffRole(access.role)) {
		return json({ success: false, error: "Not authorized to delete this entry" }, { status: 403 });
	}

	await db.delete(cycleWikiEntries).where(eq(cycleWikiEntries.id, entryId));
	return json({ success: true, deletedId: entryId });
};
