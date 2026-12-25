import { getDb } from "#lib/server/db/index.ts";
import { clubs, cycleCheckpoints, readingCycles, selectionPolls } from "#lib/server/db/schema.ts";
import { buildClubCalendarIcs } from "#lib/server/ics.ts";
import { constantTimeEqualStrings } from "#lib/server/timing-safe.ts";
import type { RequestHandler } from "@sveltejs/kit";
import { and, asc, desc, eq } from "drizzle-orm";

export const GET: RequestHandler = async ({ params, url }) => {
	const clubId = params.id;
	const token = url.searchParams.get("token") ?? "";
	if (!clubId || !token) {
		return new Response("Unauthorized", { status: 401 });
	}

	const db = await getDb();
	const clubRows = await db.select().from(clubs).where(eq(clubs.id, clubId)).limit(1);
	if (clubRows.length === 0) {
		return new Response("Club not found", { status: 404 });
	}

	const club = clubRows[0];
	if (!club.calendarToken || !constantTimeEqualStrings(token, club.calendarToken)) {
		return new Response("Unauthorized", { status: 401 });
	}

	const [activeCycles, activePolls] = await Promise.all([
		db
			.select()
			.from(readingCycles)
			.where(and(eq(readingCycles.clubId, club.id), eq(readingCycles.status, "active")))
			.orderBy(desc(readingCycles.createdAt))
			.limit(1),
		db
			.select()
			.from(selectionPolls)
			.where(and(eq(selectionPolls.clubId, club.id), eq(selectionPolls.status, "active")))
			.orderBy(desc(selectionPolls.createdAt))
			.limit(1),
	]);

	const activeCycle = activeCycles[0] ?? null;
	const checkpoints = activeCycle
		? await db
				.select({
					id: cycleCheckpoints.id,
					title: cycleCheckpoints.title,
					targetPage: cycleCheckpoints.targetPage,
					dueDate: cycleCheckpoints.dueDate,
				})
				.from(cycleCheckpoints)
				.where(
					and(eq(cycleCheckpoints.clubId, club.id), eq(cycleCheckpoints.cycleId, activeCycle.id)),
				)
				.orderBy(asc(cycleCheckpoints.targetPage))
		: [];

	const activePoll =
		activePolls[0] && activePolls[0].expiresAt > Date.now() ? activePolls[0] : null;
	const icsContent = buildClubCalendarIcs({
		clubId: club.id,
		clubName: club.name,
		activeCycle: activeCycle
			? {
					id: activeCycle.id,
					bookTitle: activeCycle.bookTitle,
					endDate: activeCycle.endDate,
				}
			: null,
		checkpoints,
		activePoll: activePoll ? { id: activePoll.id, expiresAt: activePoll.expiresAt } : null,
	});

	return new Response(icsContent, {
		status: 200,
		headers: {
			"Content-Type": "text/calendar; charset=utf-8",
			"Content-Disposition": `inline; filename="thebooklub-${club.id.slice(0, 8)}.ics"`,
			"Cache-Control": "private, max-age=300",
		},
	});
};
