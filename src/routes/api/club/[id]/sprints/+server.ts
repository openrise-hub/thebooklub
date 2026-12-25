import type { ClubMemberRole } from "#lib/server/auth.ts";
import { isClubStaffRole, requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import {
	clubMembers,
	readingCycles,
	readingSprints,
	sprintParticipants,
} from "#lib/server/db/schema.ts";
import { loadClubSprintState } from "#lib/server/live-state.ts";
import { parseJsonObjectBody, readFiniteNumber, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, desc, eq } from "drizzle-orm";

const ALLOWED_DURATIONS = [15, 25, 45] as const;

async function handleJoinSprint(
	db: Awaited<ReturnType<typeof getDb>>,
	sprintId: string,
	user: { id: string; username: string; avatarUrl: string },
	startPage: number,
) {
	const now = Date.now();
	await db
		.insert(sprintParticipants)
		.values({
			id: `sp-${crypto.randomUUID()}`,
			sprintId,
			userId: user.id,
			username: user.username,
			avatarUrl: user.avatarUrl,
			startPage,
			currentPage: startPage,
			joinedAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing();
}

async function handleUpdateSprintProgress(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	sprintId: string,
	user: { id: string; username: string; avatarUrl: string },
	memberCurrentPage: number,
	nextPage: number,
) {
	const now = Date.now();
	const safePage = Math.max(0, Math.floor(nextPage));

	const existing = await db
		.select()
		.from(sprintParticipants)
		.where(and(eq(sprintParticipants.sprintId, sprintId), eq(sprintParticipants.userId, user.id)))
		.limit(1);

	if (existing.length === 0) {
		await db.insert(sprintParticipants).values({
			id: `sp-${crypto.randomUUID()}`,
			sprintId,
			userId: user.id,
			username: user.username,
			avatarUrl: user.avatarUrl,
			startPage: memberCurrentPage,
			currentPage: safePage,
			joinedAt: now,
			updatedAt: now,
		});
	} else {
		await db
			.update(sprintParticipants)
			.set({ currentPage: safePage, updatedAt: now })
			.where(eq(sprintParticipants.id, existing[0].id));
	}

	await db
		.update(clubMembers)
		.set({ currentPage: safePage })
		.where(and(eq(clubMembers.clubId, clubId), eq(clubMembers.userId, user.id)));
}

export const GET: RequestHandler = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const sprint = await loadClubSprintState(db, clubId);
	return json({ success: true, sprint });
};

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

	const durationRaw = readFiniteNumber(parsed.data.durationMinutes) ?? 25;
	const durationMinutes = ALLOWED_DURATIONS.includes(
		durationRaw as (typeof ALLOWED_DURATIONS)[number],
	)
		? durationRaw
		: 25;

	const currentSprint = await loadClubSprintState(db, clubId);
	if (currentSprint && currentSprint.status === "active") {
		return json({ success: false, error: "A reading sprint is already active" }, { status: 409 });
	}

	const activeCycleRows = await db
		.select({ id: readingCycles.id })
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")))
		.orderBy(desc(readingCycles.createdAt))
		.limit(1);

	const now = Date.now();
	const sprintId = `sprint-${crypto.randomUUID()}`;
	await db.insert(readingSprints).values({
		id: sprintId,
		clubId,
		cycleId: activeCycleRows[0]?.id ?? null,
		hostUserId: user.id,
		hostUsername: user.username,
		durationMinutes,
		startedAt: now,
		endsAt: now + durationMinutes * 60 * 1000,
		status: "active",
	});

	await handleJoinSprint(db, sprintId, user, access.member.currentPage);
	const sprint = await loadClubSprintState(db, clubId);
	return json({ success: true, sprint }, { status: 201 });
};

async function applySprintAction(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	activeSprint: { id: string; hostUserId: string },
	user: { id: string; username: string; avatarUrl: string },
	role: ClubMemberRole,
	memberCurrentPage: number,
	action: string,
	data: Record<string, unknown>,
): Promise<{ status: number; error?: string }> {
	if (action === "join") {
		await handleJoinSprint(db, activeSprint.id, user, memberCurrentPage);
		return { status: 200 };
	}
	if (action === "progress") {
		const nextPage = readFiniteNumber(data.currentPage);
		if (nextPage === undefined || nextPage < 0) {
			return { status: 400, error: "Valid currentPage required" };
		}
		await handleUpdateSprintProgress(
			db,
			clubId,
			activeSprint.id,
			user,
			memberCurrentPage,
			nextPage,
		);
		return { status: 200 };
	}
	if (action === "complete") {
		if (activeSprint.hostUserId !== user.id && !isClubStaffRole(role)) {
			return { status: 403, error: "Only the sprint host or club staff can end early" };
		}
		await db
			.update(readingSprints)
			.set({ status: "completed", endsAt: Date.now() })
			.where(eq(readingSprints.id, activeSprint.id));
		return { status: 200 };
	}
	return { status: 400, error: "Unsupported sprint action" };
}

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

	const activeSprint = await loadClubSprintState(db, clubId);
	if (activeSprint?.status !== "active") {
		return json({ success: false, error: "No active reading sprint" }, { status: 404 });
	}

	const action = readString(parsed.data.action)?.trim() ?? "";
	const result = await applySprintAction(
		db,
		clubId,
		activeSprint,
		user,
		access.role,
		access.member.currentPage,
		action,
		parsed.data,
	);
	if (result.error) return json({ success: false, error: result.error }, { status: result.status });

	const sprint = await loadClubSprintState(db, clubId);
	return json({ success: true, sprint });
};
