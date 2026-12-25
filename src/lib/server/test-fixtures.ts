import type { ClubMemberRole, UserSession } from "#lib/server/auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubMembers, clubs, readingCycles, users } from "#lib/server/db/schema.ts";

export async function seedTestUser(user: UserSession): Promise<void> {
	const db = await getDb();
	await db
		.insert(users)
		.values({
			id: user.id,
			email: user.email,
			username: user.username,
			passwordHash: "seeded-test-hash",
			userType: user.userType,
			isEmailVerified: user.isEmailVerified,
			avatarUrl: user.avatarUrl,
			createdAt: user.createdAt,
		})
		.onConflictDoNothing();
}

export async function seedTestClub(options: {
	clubId: string;
	inviteCode: string;
	name?: string;
	cadence?: string;
	createdBy: string;
}): Promise<void> {
	const db = await getDb();
	await db
		.insert(clubs)
		.values({
			id: options.clubId,
			name: options.name ?? "Test Book Club",
			cadence: options.cadence ?? "weekly",
			inviteCode: options.inviteCode,
			advancedReviews: true,
			createdBy: options.createdBy,
			createdAt: Math.floor(Date.now() / 1000),
		})
		.onConflictDoNothing();
}

export async function seedTestMember(options: {
	id?: string;
	clubId: string;
	userId: string;
	role: ClubMemberRole;
	currentPage?: number;
}): Promise<void> {
	const db = await getDb();
	await db
		.insert(clubMembers)
		.values({
			id: options.id ?? `mem-${options.clubId}-${options.userId}`,
			clubId: options.clubId,
			userId: options.userId,
			role: options.role,
			currentPage: options.currentPage ?? 0,
			joinedAt: Math.floor(Date.now() / 1000),
		})
		.onConflictDoNothing();
}

export async function seedTestCycle(options: {
	id: string;
	clubId: string;
	bookTitle?: string;
	bookAuthors?: string[];
	pageCount?: number;
	status?: "active" | "completed" | "purged";
	pdfKey?: string | null;
	startDate?: number;
	endDate?: number;
}): Promise<void> {
	const db = await getDb();
	const nowMs = Date.now();
	await db
		.insert(readingCycles)
		.values({
			id: options.id,
			clubId: options.clubId,
			bookId: `book-${options.id}`,
			bookTitle: options.bookTitle ?? "Test Book",
			bookAuthors: JSON.stringify(options.bookAuthors ?? ["Test Author"]),
			bookPageCount: options.pageCount ?? 300,
			startDate: options.startDate ?? nowMs - 86400000,
			endDate: options.endDate ?? nowMs + 86400000 * 6,
			cadence: "weekly",
			status: options.status ?? "active",
			pdfKey: options.pdfKey ?? null,
			createdAt: Math.floor(nowMs / 1000),
		})
		.onConflictDoNothing();
}
