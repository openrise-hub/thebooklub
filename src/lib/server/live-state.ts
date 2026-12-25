import {
	type RevealedBallot,
	type RubricRevealSummary,
	analyzeRubricReveal,
} from "#lib/club/club-night.ts";
import type { AdvancedCriteriaKey } from "#lib/constants/ratings.ts";
import type { getDb } from "#lib/server/db/index.ts";
import {
	clubNightBallots,
	clubNightQueue,
	clubNightSessions,
	readingSprints,
	sprintParticipants,
} from "#lib/server/db/schema.ts";
import { safeJsonParse } from "#lib/server/json.ts";
import { asc, desc, eq } from "drizzle-orm";

export interface SprintParticipantSummary {
	userId: string;
	username: string;
	avatarUrl: string;
	startPage: number;
	currentPage: number;
	pagesRead: number;
}

export interface LiveSprintState {
	id: string;
	clubId: string;
	cycleId: string | null;
	hostUserId: string;
	hostUsername: string;
	durationMinutes: number;
	startedAt: number;
	endsAt: number;
	status: "active" | "completed";
	totalPagesRead: number;
	participants: SprintParticipantSummary[];
}

export interface LockedParticipantStub {
	userId: string;
	username: string;
	avatarUrl: string;
	lockedAt: number;
}

export interface SpeakerQueueItem {
	id: string;
	userId: string;
	username: string;
	avatarUrl: string;
	topic: string | null;
	status: "waiting" | "speaking" | "done";
	createdAt: number;
}

export interface LiveClubNightState {
	id: string;
	clubId: string;
	cycleId: string | null;
	hostUserId: string;
	status: "collecting" | "countdown" | "revealed" | "ended";
	revealAt: number | null;
	reactions: Record<string, number>;
	lockedParticipants: LockedParticipantStub[];
	myBallot: RevealedBallot | null;
	revealedBallots: RevealedBallot[];
	summary: RubricRevealSummary | null;
	queue: SpeakerQueueItem[];
	updatedAt: number;
}

export async function loadClubSprintState(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	nowMs: number = Date.now(),
): Promise<LiveSprintState | null> {
	const sprints = await db
		.select()
		.from(readingSprints)
		.where(eq(readingSprints.clubId, clubId))
		.orderBy(desc(readingSprints.startedAt))
		.limit(1);

	if (sprints.length === 0) return null;
	const sprint = sprints[0];

	let status = sprint.status as "active" | "completed";
	if (status === "active" && nowMs >= sprint.endsAt) {
		status = "completed";
		await db
			.update(readingSprints)
			.set({ status: "completed" })
			.where(eq(readingSprints.id, sprint.id));
	}

	const rows = await db
		.select()
		.from(sprintParticipants)
		.where(eq(sprintParticipants.sprintId, sprint.id))
		.orderBy(desc(sprintParticipants.updatedAt));

	const participants: SprintParticipantSummary[] = rows.map((row) => ({
		userId: row.userId,
		username: row.username,
		avatarUrl: row.avatarUrl,
		startPage: row.startPage,
		currentPage: row.currentPage,
		pagesRead: Math.max(0, row.currentPage - row.startPage),
	}));

	const totalPagesRead = participants.reduce((sum, p) => sum + p.pagesRead, 0);

	return {
		id: sprint.id,
		clubId: sprint.clubId,
		cycleId: sprint.cycleId,
		hostUserId: sprint.hostUserId,
		hostUsername: sprint.hostUsername,
		durationMinutes: sprint.durationMinutes,
		startedAt: sprint.startedAt,
		endsAt: sprint.endsAt,
		status,
		totalPagesRead,
		participants,
	};
}

function parseCriteriaJson(raw: string): Partial<Record<AdvancedCriteriaKey, number>> {
	const parsed = safeJsonParse<Record<string, unknown>>(raw, {});
	const clean: Partial<Record<AdvancedCriteriaKey, number>> = {};
	for (const [k, v] of Object.entries(parsed)) {
		if (typeof v === "number" && Number.isFinite(v)) {
			clean[k as AdvancedCriteriaKey] = v;
		}
	}
	return clean;
}

function parseReactionCounts(raw: string): Record<string, number> {
	const parsed = safeJsonParse<Record<string, unknown>>(raw, {});
	const counts: Record<string, number> = {};
	for (const [emoji, val] of Object.entries(parsed)) {
		if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
			counts[emoji] = Math.floor(val);
		}
	}
	return counts;
}

export async function loadClubNightState(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	viewerUserId: string,
	nowMs: number = Date.now(),
): Promise<LiveClubNightState | null> {
	const sessions = await db
		.select()
		.from(clubNightSessions)
		.where(eq(clubNightSessions.clubId, clubId))
		.orderBy(desc(clubNightSessions.createdAt))
		.limit(1);

	if (sessions.length === 0) return null;
	const session = sessions[0];

	let status = session.status as LiveClubNightState["status"];
	if (status === "countdown" && session.revealAt && nowMs >= session.revealAt) {
		status = "revealed";
		await db
			.update(clubNightSessions)
			.set({ status: "revealed", updatedAt: nowMs })
			.where(eq(clubNightSessions.id, session.id));
	}

	const [ballotRows, queueRows] = await Promise.all([
		db
			.select()
			.from(clubNightBallots)
			.where(eq(clubNightBallots.sessionId, session.id))
			.orderBy(asc(clubNightBallots.lockedAt)),
		db
			.select()
			.from(clubNightQueue)
			.where(eq(clubNightQueue.sessionId, session.id))
			.orderBy(asc(clubNightQueue.createdAt)),
	]);

	const allBallots: RevealedBallot[] = ballotRows.map((row) => ({
		userId: row.userId,
		username: row.username,
		avatarUrl: row.avatarUrl,
		rating: row.rating,
		criteria: parseCriteriaJson(row.criteriaJson),
		hotTake: row.hotTake,
		lockedAt: row.lockedAt,
	}));

	const isRevealed = status === "revealed" || status === "ended";
	const myBallot = allBallots.find((b) => b.userId === viewerUserId) ?? null;

	return {
		id: session.id,
		clubId: session.clubId,
		cycleId: session.cycleId,
		hostUserId: session.hostUserId,
		status,
		revealAt: session.revealAt,
		reactions: parseReactionCounts(session.reactionsJson),
		lockedParticipants: allBallots.map((b) => ({
			userId: b.userId,
			username: b.username,
			avatarUrl: b.avatarUrl,
			lockedAt: b.lockedAt,
		})),
		myBallot,
		revealedBallots: isRevealed ? allBallots : [],
		summary: isRevealed ? analyzeRubricReveal(allBallots) : null,
		queue: queueRows.map((q) => ({
			id: q.id,
			userId: q.userId,
			username: q.username,
			avatarUrl: q.avatarUrl,
			topic: q.topic,
			status: q.status as SpeakerQueueItem["status"],
			createdAt: q.createdAt,
		})),
		updatedAt: session.updatedAt,
	};
}
