import { requireClubMember, requireClubModerator } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { cycleCheckpoints, readingCycles } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readFiniteNumber, readString } from "#lib/server/validation.ts";
import { dispatchClubWebhooks } from "#lib/server/webhooks.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, asc, desc, eq } from "drizzle-orm";

const MAX_CHECKPOINTS_PER_CYCLE = 20;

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
		return json({ success: true, checkpoints: [] });
	}

	const rows = await db
		.select()
		.from(cycleCheckpoints)
		.where(
			and(eq(cycleCheckpoints.clubId, clubId), eq(cycleCheckpoints.cycleId, activeCycleRows[0].id)),
		)
		.orderBy(asc(cycleCheckpoints.targetPage), asc(cycleCheckpoints.dueDate));

	return json({ success: true, checkpoints: rows });
};

function validateCheckpointInput(
	data: Record<string, unknown>,
	maxPages: number,
): { ok: true; title: string; targetPage: number; dueDate: number } | { ok: false; error: string } {
	const title = (readString(data.title) ?? "").trim();
	const targetPage = readFiniteNumber(data.targetPage);
	const dueDate = readFiniteNumber(data.dueDate);

	if (!title || title.length > 80) {
		return { ok: false, error: "Checkpoint title must be 1 to 80 characters" };
	}
	if (targetPage === undefined || targetPage < 1 || targetPage > maxPages) {
		return { ok: false, error: `Target page must be between 1 and ${maxPages}` };
	}
	if (dueDate === undefined || dueDate <= 0) {
		return { ok: false, error: "Valid due date timestamp is required" };
	}
	return { ok: true, title, targetPage: Math.floor(targetPage), dueDate: Math.floor(dueDate) };
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) return json({ success: false, error: parsed.error }, { status: 400 });

	const db = await getDb();
	const access = await requireClubModerator(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const activeCycleRows = await db
		.select()
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")))
		.orderBy(desc(readingCycles.createdAt))
		.limit(1);

	if (activeCycleRows.length === 0) {
		return json({ success: false, error: "No active reading cycle found" }, { status: 404 });
	}

	const activeCycle = activeCycleRows[0];
	const input = validateCheckpointInput(parsed.data, activeCycle.bookPageCount);
	if (!input.ok) {
		return json({ success: false, error: input.error }, { status: 400 });
	}

	const existing = await db
		.select({ id: cycleCheckpoints.id })
		.from(cycleCheckpoints)
		.where(eq(cycleCheckpoints.cycleId, activeCycle.id));

	if (existing.length >= MAX_CHECKPOINTS_PER_CYCLE) {
		return json(
			{ success: false, error: `Maximum ${MAX_CHECKPOINTS_PER_CYCLE} checkpoints per cycle` },
			{ status: 400 },
		);
	}

	const checkpoint = {
		id: `chk-${crypto.randomUUID()}`,
		clubId,
		cycleId: activeCycle.id,
		title: input.title,
		targetPage: input.targetPage,
		dueDate: input.dueDate,
		createdAt: Date.now(),
	};

	await db.insert(cycleCheckpoints).values(checkpoint);

	dispatchClubWebhooks(db, clubId, {
		type: "checkpoint_added",
		clubName: access.club.name,
		title: `New Checkpoint: ${checkpoint.title}`,
		message: `Target Page ${checkpoint.targetPage} for ${activeCycle.bookTitle}.`,
	}).catch(() => {});

	return json({ success: true, checkpoint }, { status: 201 });
};

export const DELETE: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) return json({ success: false, error: parsed.error }, { status: 400 });

	const db = await getDb();
	const access = await requireClubModerator(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const checkpointId = readString(parsed.data.checkpointId)?.trim();
	if (!checkpointId) {
		return json({ success: false, error: "Missing checkpointId" }, { status: 400 });
	}

	await db
		.delete(cycleCheckpoints)
		.where(and(eq(cycleCheckpoints.id, checkpointId), eq(cycleCheckpoints.clubId, clubId)));

	return json({ success: true, deletedId: checkpointId });
};
