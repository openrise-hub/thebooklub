import type { CandidateBook } from "$lib/club/selection";
import { requireClubMember } from "$lib/server/club-auth";
import { getDb } from "$lib/server/db/index";
import { selectionNominations } from "$lib/server/db/schema";
import { safeJsonParse } from "$lib/server/json";
import { error, redirect } from "@sveltejs/kit";
import { eq } from "drizzle-orm";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) {
		throw error(404, "Club not found");
	}

	if (!user) {
		throw redirect(303, `/?redirect=${encodeURIComponent(`/club/${clubId}/select`)}`);
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		throw error(access.status, access.error);
	}

	const actualClubId = access.club.id;
	const isAdmin = access.role === "admin";

	const nominations = await db
		.select()
		.from(selectionNominations)
		.where(eq(selectionNominations.clubId, actualClubId));

	const candidates = nominations
		.map((n) => safeJsonParse<CandidateBook | null>(n.bookData, null))
		.filter((c): c is CandidateBook => c !== null);

	return {
		clubId: actualClubId,
		club: {
			id: actualClubId,
			name: access.club.name,
			inviteCode: access.club.inviteCode,
			isAdmin,
		},
		candidates,
	};
};
