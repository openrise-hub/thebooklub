import type { UserSession } from "#lib/server/auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubs } from "#lib/server/db/schema.ts";
import {
	seedTestClub,
	seedTestCycle,
	seedTestMember,
	seedTestUser,
} from "#lib/server/test-fixtures.ts";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { GET as getCalendarIcs } from "../calendar.ics/+server";
import {
	DELETE as deleteCheckpoint,
	GET as getCheckpoints,
	POST as createCheckpoint,
} from "../checkpoints/+server";
import { GET as getWebhooks, POST as createWebhook } from "../webhooks/+server";
import { DELETE as deleteWiki, GET as getWiki, POST as createWiki } from "./+server";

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

describe("Checkpoints, Wiki, Calendar ICS, and Webhooks APIs", () => {
	it("creates checkpoints, serves authenticated ICS calendar feed, and rejects bad tokens", async () => {
		const admin = await createSeededUser("chk-admin");
		const member = await createSeededUser("chk-member");
		const clubId = `club-${crypto.randomUUID()}`;
		const token = "caltoken1234567890abcdef";

		await seedTestClub({
			clubId,
			inviteCode: `CHK1-${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
			createdBy: admin.id,
		});
		await seedTestMember({ clubId, userId: admin.id, role: "admin" });
		await seedTestMember({ clubId, userId: member.id, role: "member" });
		await seedTestCycle({
			id: `cyc-${crypto.randomUUID()}`,
			clubId,
			bookTitle: "Dune",
			pageCount: 412,
		});

		const db = await getDb();
		await db.update(clubs).set({ calendarToken: token }).where(eq(clubs.id, clubId));

		const memberCreateRes = await createCheckpoint({
			params: { id: clubId },
			request: makeJsonRequest({
				title: "Unauthorized",
				targetPage: 50,
				dueDate: Date.now() + 86400000,
			}),
			locals: { user: member, locale: "en" },
		} as Parameters<typeof createCheckpoint>[0]);
		expect(memberCreateRes.status).toBe(403);

		const createRes = await createCheckpoint({
			params: { id: clubId },
			request: makeJsonRequest({
				title: "Week 1",
				targetPage: 100,
				dueDate: Date.now() + 86400000 * 3,
			}),
			locals: { user: admin, locale: "en" },
		} as Parameters<typeof createCheckpoint>[0]);
		expect(createRes.status).toBe(201);
		const created = await createRes.json();

		const listRes = await getCheckpoints({
			params: { id: clubId },
			locals: { user: member, locale: "en" },
		} as Parameters<typeof getCheckpoints>[0]);
		expect((await listRes.json()).checkpoints).toHaveLength(1);

		const badCalRes = await getCalendarIcs({
			params: { id: clubId },
			url: new URL(`http://localhost/api/club/${clubId}/calendar.ics?token=wrong`),
		} as Parameters<typeof getCalendarIcs>[0]);
		expect(badCalRes.status).toBe(401);

		const okCalRes = await getCalendarIcs({
			params: { id: clubId },
			url: new URL(`http://localhost/api/club/${clubId}/calendar.ics?token=${token}`),
		} as Parameters<typeof getCalendarIcs>[0]);
		expect(okCalRes.status).toBe(200);
		expect(okCalRes.headers.get("content-type")).toContain("text/calendar");
		const icsText = await okCalRes.text();
		expect(icsText).toContain("Week 1 (Page 100)");

		const delRes = await deleteCheckpoint({
			params: { id: clubId },
			request: makeJsonRequest({ checkpointId: created.checkpoint.id }, "DELETE"),
			locals: { user: admin, locale: "en" },
		} as Parameters<typeof deleteCheckpoint>[0]);
		expect(delRes.status).toBe(200);
	});

	it("manages spoiler-safe club wiki entries and enforces deletion ownership", async () => {
		const author = await createSeededUser("wiki-author");
		const otherMember = await createSeededUser("wiki-other");
		const clubId = `club-${crypto.randomUUID()}`;
		await seedTestClub({
			clubId,
			inviteCode: `WIK1-${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
			createdBy: author.id,
		});
		await seedTestMember({ clubId, userId: author.id, role: "member" });
		await seedTestMember({ clubId, userId: otherMember.id, role: "member" });
		await seedTestCycle({
			id: `cyc-${crypto.randomUUID()}`,
			clubId,
			bookTitle: "Dune",
			pageCount: 412,
		});

		const postRes = await createWiki({
			params: { id: clubId },
			request: makeJsonRequest({
				category: "character",
				title: "Lady Jessica",
				content: "Bene Gesserit mother of Paul.",
				pageReference: 45,
			}),
			locals: { user: author, locale: "en" },
		} as Parameters<typeof createWiki>[0]);
		expect(postRes.status).toBe(201);
		const created = await postRes.json();

		const listRes = await getWiki({
			params: { id: clubId },
			locals: { user: otherMember, locale: "en" },
		} as Parameters<typeof getWiki>[0]);
		expect((await listRes.json()).entries).toHaveLength(1);

		const forbiddenDel = await deleteWiki({
			params: { id: clubId },
			request: makeJsonRequest({ entryId: created.entry.id }, "DELETE"),
			locals: { user: otherMember, locale: "en" },
		} as Parameters<typeof deleteWiki>[0]);
		expect(forbiddenDel.status).toBe(403);

		const okDel = await deleteWiki({
			params: { id: clubId },
			request: makeJsonRequest({ entryId: created.entry.id }, "DELETE"),
			locals: { user: author, locale: "en" },
		} as Parameters<typeof deleteWiki>[0]);
		expect(okDel.status).toBe(200);
	});

	it("rejects private-network webhook URLs and masks stored webhook secrets", async () => {
		const admin = await createSeededUser("wh-admin");
		const clubId = `club-${crypto.randomUUID()}`;
		await seedTestClub({
			clubId,
			inviteCode: `WHK1-${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
			createdBy: admin.id,
		});
		await seedTestMember({ clubId, userId: admin.id, role: "admin" });

		const ssrfRes = await createWebhook({
			params: { id: clubId },
			request: makeJsonRequest({ provider: "discord", url: "https://127.0.0.1/secret" }),
			locals: { user: admin, locale: "en" },
		} as Parameters<typeof createWebhook>[0]);
		expect(ssrfRes.status).toBe(400);

		const okRes = await createWebhook({
			params: { id: clubId },
			request: makeJsonRequest({
				provider: "discord",
				url: "https://discord.com/api/webhooks/123456789/supersecret99",
			}),
			locals: { user: admin, locale: "en" },
		} as Parameters<typeof createWebhook>[0]);
		expect(okRes.status).toBe(201);

		const getRes = await getWebhooks({
			params: { id: clubId },
			locals: { user: admin, locale: "en" },
		} as Parameters<typeof getWebhooks>[0]);
		const list = await getRes.json();
		expect(list.webhooks).toHaveLength(1);
		expect(list.webhooks[0].maskedUrl).not.toContain("supersecret");
	});
});
