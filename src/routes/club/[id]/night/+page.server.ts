import { requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubMembers, discussions, readingCycles } from "#lib/server/db/schema.ts";
import { loadClubNightState } from "#lib/server/live-state.ts";
import { error, redirect } from "@sveltejs/kit";
import { and, desc, eq } from "drizzle-orm";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) throw error(404, "Club not found");
	if (!user) throw redirect(303, `/?redirect=${encodeURIComponent(`/club/${clubId}/night`)}`);

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) throw error(access.status, access.error);

	const [session, activeCycles, memberRows] = await Promise.all([
		loadClubNightState(db, access.club.id, user.id),
		db
			.select({
				id: readingCycles.id,
				bookTitle: readingCycles.bookTitle,
				bookPageCount: readingCycles.bookPageCount,
				bookCoverUrl: readingCycles.bookCoverUrl,
			})
			.from(readingCycles)
			.where(and(eq(readingCycles.clubId, access.club.id), eq(readingCycles.status, "active")))
			.orderBy(desc(readingCycles.createdAt))
			.limit(1),
		db
			.select({ userId: clubMembers.userId })
			.from(clubMembers)
			.where(eq(clubMembers.clubId, access.club.id)),
	]);

	const activeCycle = activeCycles[0] ?? null;
	const agendaThreads = activeCycle
		? await db
				.select({
					id: discussions.id,
					username: discussions.username,
					content: discussions.content,
					pageReference: discussions.pageReference,
					createdAt: discussions.createdAt,
				})
				.from(discussions)
				.where(and(eq(discussions.clubId, access.club.id), eq(discussions.cycleId, activeCycle.id)))
				.orderBy(desc(discussions.createdAt))
				.limit(6)
		: [];

	return {
		club: {
			id: access.club.id,
			name: access.club.name,
			userRole: access.role,
			memberCount: memberRows.length,
		},
		activeCycle,
		initialSession: session,
		agendaThreads,
	};
};
