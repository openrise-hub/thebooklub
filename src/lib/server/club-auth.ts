import type { ClubMemberRole } from "#lib/server/auth.ts";
import type { getDb } from "#lib/server/db/index.ts";
import { type Club, type ClubMember, clubMembers, clubs } from "#lib/server/db/schema.ts";
import { and, eq } from "drizzle-orm";

export type ClubAccessResult =
	| {
			ok: true;
			club: Club;
			member: ClubMember;
			role: ClubMemberRole;
	  }
	| {
			ok: false;
			status: 403 | 404;
			error: string;
	  };

export function normalizeClubRole(rawRole: string | null | undefined): ClubMemberRole {
	if (rawRole === "admin") return "admin";
	if (rawRole === "moderator") return "moderator";
	return "member";
}

export function isClubStaffRole(role: ClubMemberRole): boolean {
	return role === "admin" || role === "moderator";
}

export async function requireClubMember(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	userId: string,
): Promise<ClubAccessResult> {
	const clubRows = await db.select().from(clubs).where(eq(clubs.id, clubId)).limit(1);
	if (clubRows.length === 0) {
		return { ok: false, status: 404, error: "Club not found" };
	}

	const memberRows = await db
		.select()
		.from(clubMembers)
		.where(and(eq(clubMembers.clubId, clubId), eq(clubMembers.userId, userId)))
		.limit(1);

	if (memberRows.length === 0) {
		return { ok: false, status: 403, error: "You are not a member of this club" };
	}

	const role = normalizeClubRole(memberRows[0].role);
	return {
		ok: true,
		club: clubRows[0],
		member: memberRows[0],
		role,
	};
}

export async function requireClubModerator(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	userId: string,
	forbiddenError = "Only club administrators or moderators can perform this action",
): Promise<ClubAccessResult> {
	const access = await requireClubMember(db, clubId, userId);
	if (!access.ok) {
		return access;
	}

	if (!isClubStaffRole(access.role)) {
		return { ok: false, status: 403, error: forbiddenError };
	}

	return access;
}

export async function requireClubAdmin(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	userId: string,
	forbiddenError = "Only club administrators can perform this action",
): Promise<ClubAccessResult> {
	const access = await requireClubMember(db, clubId, userId);
	if (!access.ok) {
		return access;
	}

	if (access.role !== "admin") {
		return { ok: false, status: 403, error: forbiddenError };
	}

	return access;
}

export function isClubScopedPdfKey(clubId: string, fileKey: string): boolean {
	if (!fileKey || fileKey.includes("..") || fileKey.includes("\\")) {
		return false;
	}
	const sanitizedClub = clubId.replace(/[^a-zA-Z0-9_-]/g, "");
	if (!sanitizedClub) {
		return false;
	}
	return (
		fileKey.startsWith(`clubs/${sanitizedClub}/`) &&
		(fileKey.endsWith(".pdf") || fileKey.endsWith(".epub"))
	);
}
