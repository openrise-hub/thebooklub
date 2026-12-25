import type { UserSession } from "#lib/server/auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubJoinRequests, clubMembers, clubs, discussions } from "#lib/server/db/schema.ts";
import {
	seedTestClub,
	seedTestCycle,
	seedTestMember,
	seedTestUser,
} from "#lib/server/test-fixtures.ts";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { load as loadHomeHub } from "../../../../+page.server";
import { POST as createClub } from "../../create/+server";
import { POST as joinClub } from "../../join/+server";
import { POST as launchSelection } from "../selection/+server";
import { POST as castVote } from "../selection/poll/vote/+server";
import { GET as getMembers, PATCH as patchMembers } from "./+server";

function makeJsonRequest(body: Record<string, unknown>, method = "POST"): Request {
	return new Request("http://localhost/api/test", {
		method,
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
}

async function createSeededUser(prefix: string): Promise<UserSession> {
	const uid = `${prefix}-${crypto.randomUUID()}`;
	const user: UserSession = {
		id: uid,
		email: `${uid}@example.com`,
		username: prefix,
		userType: 2,
		isEmailVerified: true,
		avatarUrl: "https://example.com/avatar.png",
		createdAt: Math.floor(Date.now() / 1000),
	};
	await seedTestUser(user);
	return user;
}

describe("Gatekeeping, Moderator Roles, Ranked Voting, and Multi-Club Hub", () => {
	it("queues join requests for approval-gated clubs and allows moderators to approve them", async () => {
		const admin = await createSeededUser("gate-admin");
		const mod = await createSeededUser("gate-mod");
		const applicant = await createSeededUser("gate-applicant");

		const createRes = await createClub({
			request: makeJsonRequest({
				name: "Private Scholars",
				cadence: "weekly",
				advancedReviews: true,
				requireApproval: true,
			}),
			locals: { user: admin, locale: "en" },
		} as Parameters<typeof createClub>[0]);

		expect(createRes.status).toBe(200);
		const created = await createRes.json();
		expect(created.requireApproval).toBe(true);

		await seedTestMember({ clubId: created.clubId, userId: mod.id, role: "member" });

		const promoteRes = await patchMembers({
			params: { id: created.clubId },
			request: makeJsonRequest({ action: "set_role", userId: mod.id, role: "moderator" }, "PATCH"),
			locals: { user: admin, locale: "en" },
		} as Parameters<typeof patchMembers>[0]);
		expect(promoteRes.status).toBe(200);

		const joinRes = await joinClub({
			request: makeJsonRequest({ code: created.inviteCode, message: "Love sci-fi!" }),
			locals: { user: applicant, locale: "en" },
		} as Parameters<typeof joinClub>[0]);
		expect(joinRes.status).toBe(202);
		const joinData = await joinRes.json();
		expect(joinData.status).toBe("pending");

		const db = await getDb();
		const memberBefore = await db
			.select()
			.from(clubMembers)
			.where(eq(clubMembers.userId, applicant.id));
		expect(memberBefore).toHaveLength(0);

		const rosterRes = await getMembers({
			params: { id: created.clubId },
			locals: { user: mod, locale: "en" },
		} as Parameters<typeof getMembers>[0]);
		expect(rosterRes.status).toBe(200);
		const roster = await rosterRes.json();
		expect(roster.pendingRequests).toHaveLength(1);
		expect(roster.pendingRequests[0].message).toBe("Love sci-fi!");

		const forbiddenToggle = await patchMembers({
			params: { id: created.clubId },
			request: makeJsonRequest({ action: "set_approval", requireApproval: false }, "PATCH"),
			locals: { user: mod, locale: "en" },
		} as Parameters<typeof patchMembers>[0]);
		expect(forbiddenToggle.status).toBe(403);

		const approveRes = await patchMembers({
			params: { id: created.clubId },
			request: makeJsonRequest(
				{ action: "approve_request", requestId: roster.pendingRequests[0].id },
				"PATCH",
			),
			locals: { user: mod, locale: "en" },
		} as Parameters<typeof patchMembers>[0]);
		expect(approveRes.status).toBe(200);

		const memberAfter = await db
			.select()
			.from(clubMembers)
			.where(eq(clubMembers.userId, applicant.id));
		expect(memberAfter).toHaveLength(1);
	});

	it("runs end-to-end ranked-choice voting and computes instant-runoff elimination", async () => {
		const admin = await createSeededUser("rcv-admin");
		const m1 = await createSeededUser("rcv-m1");
		const m2 = await createSeededUser("rcv-m2");
		const clubId = `club-${crypto.randomUUID()}`;
		await seedTestClub({
			clubId,
			inviteCode: `RCV1-${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
			createdBy: admin.id,
		});
		await seedTestMember({ clubId, userId: admin.id, role: "admin" });
		await seedTestMember({ clubId, userId: m1.id, role: "member" });
		await seedTestMember({ clubId, userId: m2.id, role: "member" });

		const launchRes = await launchSelection({
			params: { id: clubId },
			request: makeJsonRequest({
				mode: "ranked",
				pollDurationHours: 24,
				candidates: [
					{ id: "c1", title: "Dune", author: "Frank Herbert", totalPages: 412 },
					{ id: "c2", title: "Foundation", author: "Isaac Asimov", totalPages: 255 },
					{ id: "c3", title: "Hyperion", author: "Dan Simmons", totalPages: 482 },
				],
			}),
			locals: { user: admin, locale: "en" },
		} as Parameters<typeof launchSelection>[0]);
		expect(launchRes.status).toBe(200);
		const launched = await launchRes.json();
		expect(launched.session.mode).toBe("ranked");

		const ids = launched.session.candidates.map((c: { id: string }) => c.id);

		await castVote({
			params: { id: clubId },
			request: makeJsonRequest({ rankings: [ids[0], ids[1], ids[2]] }),
			locals: { user: admin, locale: "en" },
		} as Parameters<typeof castVote>[0]);

		await castVote({
			params: { id: clubId },
			request: makeJsonRequest({ rankings: [ids[1], ids[0], ids[2]] }),
			locals: { user: m1, locale: "en" },
		} as Parameters<typeof castVote>[0]);

		const finalVoteRes = await castVote({
			params: { id: clubId },
			request: makeJsonRequest({ rankings: [ids[2], ids[1], ids[0]] }),
			locals: { user: m2, locale: "en" },
		} as Parameters<typeof castVote>[0]);

		expect(finalVoteRes.status).toBe(200);
		const finalVote = await finalVoteRes.json();
		expect(finalVote.rankedTally.totalBallots).toBe(3);
	});

	it("loads multi-club hub summaries with spoiler-safe message counts and pending requests", async () => {
		const owner = await createSeededUser("hub-owner");
		const otherOwner = await createSeededUser("hub-other");
		const clubId = `club-${crypto.randomUUID()}`;
		const gatedClubId = `club-${crypto.randomUUID()}`;

		await seedTestClub({
			clubId,
			inviteCode: `HUB1-${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
			createdBy: owner.id,
		});
		await seedTestClub({
			clubId: gatedClubId,
			inviteCode: `HUB2-${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
			createdBy: otherOwner.id,
		});
		await seedTestMember({ clubId, userId: owner.id, role: "admin", currentPage: 50 });

		const db = await getDb();
		await db.update(clubs).set({ requireApproval: true }).where(eq(clubs.id, gatedClubId));

		const cycleId = `cyc-${crypto.randomUUID()}`;
		await seedTestCycle({ id: cycleId, clubId, bookTitle: "Piranesi", pageCount: 200 });

		await db.insert(discussions).values([
			{
				id: `d-${crypto.randomUUID()}`,
				clubId,
				cycleId,
				userId: owner.id,
				username: owner.username,
				avatarUrl: owner.avatarUrl,
				content: "Safe note",
				pageReference: 30,
				createdAt: Date.now(),
			},
			{
				id: `d-${crypto.randomUUID()}`,
				clubId,
				cycleId,
				userId: owner.id,
				username: owner.username,
				avatarUrl: owner.avatarUrl,
				content: "Future spoiler",
				pageReference: 180,
				createdAt: Date.now(),
			},
		]);

		await db.insert(clubJoinRequests).values({
			id: `req-${crypto.randomUUID()}`,
			clubId: gatedClubId,
			userId: owner.id,
			status: "pending",
			createdAt: Math.floor(Date.now() / 1000),
		});

		const hubData = await loadHomeHub({
			locals: { user: owner, locale: "en" },
		} as Parameters<typeof loadHomeHub>[0]);

		expect(hubData?.myClubs).toHaveLength(1);
		expect(hubData?.myClubs[0].spoilerSafeMessageCount).toBe(1);
		expect(hubData?.myClubs[0].activeCycle?.progressPercent).toBe(25);
		expect(hubData?.pendingJoinRequests).toHaveLength(1);
	});
});
