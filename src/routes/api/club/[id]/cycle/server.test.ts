import type { UserSession } from "#lib/server/auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubMembers, readingCycles } from "#lib/server/db/schema.ts";
import {
	seedTestClub,
	seedTestCycle,
	seedTestMember,
	seedTestUser,
} from "#lib/server/test-fixtures.ts";
import type { RequestEvent } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { POST } from "./+server";

describe("POST /api/club/[id]/cycle", () => {
	const clubId = "cycle-act-club-1";
	const adminUser: UserSession = {
		id: "cycle-act-admin",
		email: "cycle-admin@example.com",
		username: "CycleAdmin",
		userType: 2,
		isEmailVerified: true,
		avatarUrl: "https://gravatar.com/avatar/a",
		createdAt: 1000,
	};
	const memberUser: UserSession = {
		id: "cycle-act-member",
		email: "cycle-member@example.com",
		username: "CycleMember",
		userType: 2,
		isEmailVerified: true,
		avatarUrl: "https://gravatar.com/avatar/m",
		createdAt: 1000,
	};

	beforeAll(async () => {
		await seedTestUser(adminUser);
		await seedTestUser(memberUser);
		await seedTestClub({ clubId, inviteCode: "CYCL-0001", createdBy: adminUser.id });
		await seedTestMember({ clubId, userId: adminUser.id, role: "admin", currentPage: 120 });
		await seedTestMember({ clubId, userId: memberUser.id, role: "member", currentPage: 80 });
		await seedTestCycle({
			id: "old-active-cycle",
			clubId,
			bookTitle: "Old Book",
			status: "active",
		});
	});

	it("rejects non-admin members with 403", async () => {
		const res = await POST({
			params: { id: clubId },
			locals: { user: memberUser },
			request: {
				json: async () => ({ title: "New Book", author: "Author", totalPages: 300 }),
			},
		} as unknown as RequestEvent);
		expect(res.status).toBe(403);
	});

	it("activates a new cycle, completes the previous one, and resets member pages", async () => {
		const res = await POST({
			params: { id: clubId },
			locals: { user: adminUser },
			request: {
				json: async () => ({
					id: "cand-winner-1",
					title: "The Left Hand of Darkness",
					author: "Ursula K. Le Guin",
					totalPages: 304,
				}),
			},
		} as unknown as RequestEvent);
		const data = await res.json();

		expect(res.status).toBe(200);
		expect(data.success).toBe(true);
		expect(data.cycle.book.title).toBe("The Left Hand of Darkness");

		const db = await getDb();
		const oldCycle = await db
			.select()
			.from(readingCycles)
			.where(eq(readingCycles.id, "old-active-cycle"))
			.limit(1);
		expect(oldCycle[0]?.status).toBe("completed");

		const memberRow = await db
			.select()
			.from(clubMembers)
			.where(and(eq(clubMembers.clubId, clubId), eq(clubMembers.userId, memberUser.id)))
			.limit(1);
		expect(memberRow[0]?.currentPage).toBe(0);
	});
});
