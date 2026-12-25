import { isClubStaffRole, requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { loadClubSelectionState } from "#lib/server/selection-loader.ts";
import { error, redirect } from "@sveltejs/kit";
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
	const isAdmin = isClubStaffRole(access.role);
	const selectionState = await loadClubSelectionState(db, actualClubId, user.id);

	return {
		clubId: actualClubId,
		club: {
			id: actualClubId,
			name: access.club.name,
			inviteCode: access.club.inviteCode,
			isAdmin,
		},
		candidates: selectionState.candidates,
		activePoll: selectionState.activePoll,
	};
};
