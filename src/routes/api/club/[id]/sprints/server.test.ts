import type { UserSession } from "#lib/server/auth.ts";
import {
	seedTestClub,
	seedTestCycle,
	seedTestMember,
	seedTestUser,
} from "#lib/server/test-fixtures.ts";
import { describe, expect, it } from "vitest";
import { GET, PATCH, POST } from "./+server";

function makeUser(id: string, username: string): UserSession {
	return {
		id,
		email: `${username}@example.com`,
		username,
		userType: 1,
		isEmailVerified: true,
		avatarUrl: "",
		createdAt: Math.floor(Date.now() / 1000),
	};
}

describe("Live Reading Sprints API", () => {
	it("creates a sprint, lets members join and log pages, and computes club total", async () => {
		const suffix = crypto.randomUUID().slice(0, 8);
		const host = makeUser(`sp-host-${suffix}`, `sphost_${suffix}`);
		const member = makeUser(`sp-mem-${suffix}`, `spmem_${suffix}`);
		const clubId = `club-sp-${suffix}`;

		await seedTestUser(host);
		await seedTestUser(member);
		await seedTestClub({ clubId, inviteCode: `SP-${suffix}`, createdBy: host.id });
		await seedTestMember({ clubId, userId: host.id, role: "admin", currentPage: 20 });
		await seedTestMember({ clubId, userId: member.id, role: "member", currentPage: 40 });
		await seedTestCycle({ id: `cy-sp-${suffix}`, clubId, pageCount: 300 });

		const startRes = await POST({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/sprints", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ durationMinutes: 25 }),
			}),
			locals: { user: host, env: {} },
		} as Parameters<typeof POST>[0]);
		expect(startRes.status).toBe(201);

		const joinRes = await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/sprints", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "join" }),
			}),
			locals: { user: member, env: {} },
		} as Parameters<typeof PATCH>[0]);
		expect(joinRes.status).toBe(200);

		const progressRes = await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/sprints", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "progress", currentPage: 55 }),
			}),
			locals: { user: member, env: {} },
		} as Parameters<typeof PATCH>[0]);
		const progressBody = await progressRes.json();
		expect(progressBody.sprint.totalPagesRead).toBe(15);

		const unauthorizedEnd = await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/sprints", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "complete" }),
			}),
			locals: { user: member, env: {} },
		} as Parameters<typeof PATCH>[0]);
		expect(unauthorizedEnd.status).toBe(403);

		const hostEnd = await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/sprints", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "complete" }),
			}),
			locals: { user: host, env: {} },
		} as Parameters<typeof PATCH>[0]);
		expect(hostEnd.status).toBe(200);

		const finalGet = await GET({
			params: { id: clubId },
			locals: { user: member, env: {} },
		} as Parameters<typeof GET>[0]);
		const finalBody = await finalGet.json();
		expect(finalBody.sprint.status).toBe("completed");
		expect(finalBody.sprint.totalPagesRead).toBe(15);
	});
});
