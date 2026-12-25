import type { UserSession } from "#lib/server/auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { selectionNominations, selectionPolls } from "#lib/server/db/schema.ts";
import { seedTestClub, seedTestMember, seedTestUser } from "#lib/server/test-fixtures.ts";
import type { RequestEvent } from "@sveltejs/kit";
import { beforeAll, describe, expect, it } from "vitest";
import { POST } from "./+server";

const clubId = "vote-club-123";
const memberUser: UserSession = {
	id: "vote-member-1",
	email: "vote-member@club.com",
	username: "MemberUser",
	userType: 2,
	isEmailVerified: true,
	avatarUrl: "",
	createdAt: Math.floor(Date.now() / 1000),
};

function createMockVoteEvent(options: {
	clubId?: string;
	body?: Record<string, unknown>;
	user?: unknown;
}): RequestEvent {
	const { clubId: id, body, user = memberUser } = options;
	return {
		params: id !== undefined ? { id } : {},
		request: {
			json: async () => body ?? {},
		},
		locals: {
			user,
		},
	} as unknown as RequestEvent;
}

beforeAll(async () => {
	await seedTestUser(memberUser);
	await seedTestClub({ clubId, inviteCode: "VOTE-0123", createdBy: memberUser.id });
	await seedTestMember({ clubId, userId: memberUser.id, role: "member" });

	const db = await getDb();
	const now = Date.now();
	await db
		.insert(selectionNominations)
		.values({
			id: "vote-nom-1",
			clubId,
			bookData: JSON.stringify({ id: "cand-456", title: "Dune", author: "Frank Herbert" }),
			colorIndex: 0,
			nominatedBy: memberUser.id,
			createdAt: now,
		})
		.onConflictDoNothing();

	await db
		.insert(selectionPolls)
		.values({
			id: "vote-poll-1",
			clubId,
			status: "active",
			expiresAt: now + 3600 * 1000,
			createdAt: now,
		})
		.onConflictDoNothing();
});

describe("POST /api/club/[id]/selection/poll/vote", () => {
	it("records user vote successfully", async () => {
		const event = createMockVoteEvent({
			clubId,
			body: { candidateId: "cand-456" },
		});

		const res = await POST(event);
		const data = await res.json();

		expect(res.status).toBe(200);
		expect(data.success).toBe(true);
		expect(data.votedCandidateId).toBe("cand-456");
	});

	it("rejects missing candidate ID", async () => {
		const event = createMockVoteEvent({
			clubId,
			body: {},
		});

		const res = await POST(event);
		expect(res.status).toBe(400);
	});

	it("rejects missing club ID", async () => {
		const event = createMockVoteEvent({
			body: { candidateId: "cand-456" },
		});

		const res = await POST(event);
		expect(res.status).toBe(400);
	});
});
