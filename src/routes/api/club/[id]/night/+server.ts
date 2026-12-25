import { ADVANCED_CRITERIA_KEYS } from "#lib/constants/ratings.ts";
import type { ClubMemberRole } from "#lib/server/auth.ts";
import { isClubStaffRole, requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import {
	clubNightBallots,
	clubNightQueue,
	clubNightSessions,
	readingCycles,
} from "#lib/server/db/schema.ts";
import { safeJsonParse } from "#lib/server/json.ts";
import { loadClubNightState } from "#lib/server/live-state.ts";
import { parseJsonObjectBody, readFiniteNumber, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, asc, desc, eq } from "drizzle-orm";

const LIVE_EMOJIS = ["🔥", "👏", "🤯", "❤️", "😂"] as const;

function sanitizeCriteria(raw: unknown): Record<string, number> {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const record = raw as Record<string, unknown>;
	const clean: Record<string, number> = {};
	for (const key of ADVANCED_CRITERIA_KEYS) {
		const val = record[key];
		if (typeof val === "number" && Number.isFinite(val) && val >= 1 && val <= 5) {
			clean[key] = Math.round(val);
		}
	}
	return clean;
}

async function lockSecretBallot(
	db: Awaited<ReturnType<typeof getDb>>,
	sessionId: string,
	user: { id: string; username: string; avatarUrl: string },
	data: Record<string, unknown>,
): Promise<string | null> {
	const ratingRaw = readFiniteNumber(data.rating);
	if (ratingRaw === undefined || ratingRaw < 1 || ratingRaw > 5) {
		return "Rating must be between 1 and 5";
	}
	const rating = Math.round(ratingRaw);
	const criteria = sanitizeCriteria(data.criteria);
	const hotTake = (readString(data.hotTake) ?? "").trim().slice(0, 280) || null;
	const now = Date.now();

	const existing = await db
		.select({ id: clubNightBallots.id })
		.from(clubNightBallots)
		.where(and(eq(clubNightBallots.sessionId, sessionId), eq(clubNightBallots.userId, user.id)))
		.limit(1);

	if (existing.length > 0) {
		await db
			.update(clubNightBallots)
			.set({ rating, criteriaJson: JSON.stringify(criteria), hotTake, lockedAt: now })
			.where(eq(clubNightBallots.id, existing[0].id));
	} else {
		await db.insert(clubNightBallots).values({
			id: `cnb-${crypto.randomUUID()}`,
			sessionId,
			userId: user.id,
			username: user.username,
			avatarUrl: user.avatarUrl,
			rating,
			criteriaJson: JSON.stringify(criteria),
			hotTake,
			lockedAt: now,
		});
	}

	await db
		.update(clubNightSessions)
		.set({ updatedAt: now })
		.where(eq(clubNightSessions.id, sessionId));
	return null;
}

async function handleRaiseHand(
	db: Awaited<ReturnType<typeof getDb>>,
	sessionId: string,
	user: { id: string; username: string; avatarUrl: string },
	topicRaw: string | undefined,
) {
	const existing = await db
		.select({ id: clubNightQueue.id, status: clubNightQueue.status })
		.from(clubNightQueue)
		.where(and(eq(clubNightQueue.sessionId, sessionId), eq(clubNightQueue.userId, user.id)));

	const activeEntry = existing.find(
		(item) => item.status === "waiting" || item.status === "speaking",
	);
	if (activeEntry) return;

	const now = Date.now();
	await db.insert(clubNightQueue).values({
		id: `cnq-${crypto.randomUUID()}`,
		sessionId,
		userId: user.id,
		username: user.username,
		avatarUrl: user.avatarUrl,
		topic: (topicRaw ?? "").trim().slice(0, 140) || null,
		status: "waiting",
		createdAt: now,
	});
	await db
		.update(clubNightSessions)
		.set({ updatedAt: now })
		.where(eq(clubNightSessions.id, sessionId));
}

async function handleAdvanceSpeaker(db: Awaited<ReturnType<typeof getDb>>, sessionId: string) {
	const queue = await db
		.select()
		.from(clubNightQueue)
		.where(eq(clubNightQueue.sessionId, sessionId))
		.orderBy(asc(clubNightQueue.createdAt));

	const currentSpeaking = queue.find((item) => item.status === "speaking");
	if (currentSpeaking) {
		await db
			.update(clubNightQueue)
			.set({ status: "done" })
			.where(eq(clubNightQueue.id, currentSpeaking.id));
	}

	const nextWaiting = queue.find((item) => item.status === "waiting");
	if (nextWaiting) {
		await db
			.update(clubNightQueue)
			.set({ status: "speaking" })
			.where(eq(clubNightQueue.id, nextWaiting.id));
	}

	await db
		.update(clubNightSessions)
		.set({ updatedAt: Date.now() })
		.where(eq(clubNightSessions.id, sessionId));
}

async function handleEmojiReaction(
	db: Awaited<ReturnType<typeof getDb>>,
	sessionId: string,
	emoji: string,
): Promise<boolean> {
	if (!LIVE_EMOJIS.includes(emoji as (typeof LIVE_EMOJIS)[number])) return false;

	const rows = await db
		.select({ reactionsJson: clubNightSessions.reactionsJson })
		.from(clubNightSessions)
		.where(eq(clubNightSessions.id, sessionId))
		.limit(1);

	if (rows.length === 0) return false;
	const counts = safeJsonParse<Record<string, number>>(rows[0].reactionsJson, {});
	counts[emoji] = (typeof counts[emoji] === "number" ? counts[emoji] : 0) + 1;

	await db
		.update(clubNightSessions)
		.set({ reactionsJson: JSON.stringify(counts), updatedAt: Date.now() })
		.where(eq(clubNightSessions.id, sessionId));
	return true;
}

export const GET: RequestHandler = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const session = await loadClubNightState(db, clubId, user.id);
	return json({ success: true, session });
};

export const POST: RequestHandler = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const activeCycles = await db
		.select({ id: readingCycles.id })
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.status, "active")))
		.orderBy(desc(readingCycles.createdAt))
		.limit(1);

	const now = Date.now();
	await db.insert(clubNightSessions).values({
		id: `night-${crypto.randomUUID()}`,
		clubId,
		cycleId: activeCycles[0]?.id ?? null,
		hostUserId: user.id,
		status: "collecting",
		revealAt: null,
		reactionsJson: "{}",
		createdAt: now,
		updatedAt: now,
	});

	const session = await loadClubNightState(db, clubId, user.id);
	return json({ success: true, session }, { status: 201 });
};

async function applyStaffNightAction(
	db: Awaited<ReturnType<typeof getDb>>,
	sessionId: string,
	action: string,
	data: Record<string, unknown>,
): Promise<{ status: number; error?: string }> {
	if (action === "trigger_reveal") {
		const delayMs = readFiniteNumber(data.delayMs) ?? 3000;
		const boundedDelay = Math.max(0, Math.min(10000, delayMs));
		const now = Date.now();
		await db
			.update(clubNightSessions)
			.set({
				status: boundedDelay === 0 ? "revealed" : "countdown",
				revealAt: now + boundedDelay,
				updatedAt: now,
			})
			.where(eq(clubNightSessions.id, sessionId));
		return { status: 200 };
	}
	if (action === "advance_speaker") {
		await handleAdvanceSpeaker(db, sessionId);
		return { status: 200 };
	}
	await db
		.update(clubNightSessions)
		.set({ status: "ended", updatedAt: Date.now() })
		.where(eq(clubNightSessions.id, sessionId));
	return { status: 200 };
}

const STAFF_NIGHT_ACTIONS = new Set(["trigger_reveal", "advance_speaker", "end_session"]);

async function applyClubNightAction(
	db: Awaited<ReturnType<typeof getDb>>,
	sessionId: string,
	sessionHostId: string,
	user: { id: string; username: string; avatarUrl: string },
	role: ClubMemberRole,
	action: string,
	data: Record<string, unknown>,
): Promise<{ status: number; error?: string }> {
	if (action === "lock_ballot") {
		const err = await lockSecretBallot(db, sessionId, user, data);
		return err ? { status: 400, error: err } : { status: 200 };
	}
	if (action === "raise_hand") {
		await handleRaiseHand(db, sessionId, user, readString(data.topic));
		return { status: 200 };
	}
	if (action === "react") {
		const ok = await handleEmojiReaction(db, sessionId, readString(data.emoji) ?? "");
		return ok ? { status: 200 } : { status: 400, error: "Invalid reaction emoji" };
	}
	if (!STAFF_NIGHT_ACTIONS.has(action)) {
		return { status: 400, error: "Unsupported Club Night action" };
	}
	if (sessionHostId !== user.id && !isClubStaffRole(role)) {
		return { status: 403, error: "Only host or club staff can run this action" };
	}
	return applyStaffNightAction(db, sessionId, action, data);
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

	const current = await loadClubNightState(db, clubId, user.id);
	if (!current) {
		return json({ success: false, error: "No Club Night session found" }, { status: 404 });
	}

	const action = readString(parsed.data.action)?.trim() ?? "";
	const outcome = await applyClubNightAction(
		db,
		current.id,
		current.hostUserId,
		user,
		access.role,
		action,
		parsed.data,
	);
	if (outcome.error) {
		return json({ success: false, error: outcome.error }, { status: outcome.status });
	}

	const session = await loadClubNightState(db, clubId, user.id);
	return json({ success: true, session });
};
