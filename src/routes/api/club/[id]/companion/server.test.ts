import type { UserSession } from "#lib/server/auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { discussions } from "#lib/server/db/schema.ts";
import {
	seedTestClub,
	seedTestCycle,
	seedTestMember,
	seedTestUser,
} from "#lib/server/test-fixtures.ts";
import { describe, expect, it } from "vitest";
import { load as loadShowcase } from "../../../../showcase/[slug]/+page.server";
import { PATCH as patchShowcase } from "../showcase/+server";
import { POST as postCompanion } from "./+server";

function makeSession(id: string, username: string): UserSession {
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

describe("Spoiler-Safe AI Companion & Public Showcase APIs", () => {
	it("enforces server-side member.currentPage shielding in recaps and omits inviteCode in public showcase", async () => {
		const suffix = crypto.randomUUID().slice(0, 8);
		const admin = makeSession(`ai-admin-${suffix}`, `aiadmin_${suffix}`);
		const reader = makeSession(`ai-reader-${suffix}`, `aireader_${suffix}`);
		const clubId = `club-ai-${suffix}`;
		const activeCycleId = `cy-ai-active-${suffix}`;
		const pastCycleId = `cy-ai-past-${suffix}`;
		const secretInvite = `SECRET-${suffix}`;
		const slug = `night-owls-${suffix}`;

		await seedTestUser(admin);
		await seedTestUser(reader);
		await seedTestClub({
			clubId,
			inviteCode: secretInvite,
			name: "Night Owls",
			createdBy: admin.id,
		});
		await seedTestMember({ clubId, userId: admin.id, role: "admin", currentPage: 280 });
		await seedTestMember({ clubId, userId: reader.id, role: "member", currentPage: 60 });
		await seedTestCycle({
			id: activeCycleId,
			clubId,
			bookTitle: "The Left Hand of Darkness",
			pageCount: 304,
		});
		await seedTestCycle({
			id: pastCycleId,
			clubId,
			bookTitle: "Circe",
			pageCount: 393,
			status: "completed",
		});

		const db = await getDb();
		await db.insert(discussions).values([
			{
				id: `d-safe-${suffix}`,
				clubId,
				cycleId: activeCycleId,
				userId: admin.id,
				username: admin.username,
				avatarUrl: "",
				content: "Safe early observation about Karhide winter.",
				pageReference: 40,
				createdAt: Date.now() - 2000,
			},
			{
				id: `d-spoiler-${suffix}`,
				clubId,
				cycleId: activeCycleId,
				userId: admin.id,
				username: admin.username,
				avatarUrl: "",
				content: "MASSIVE_ENDGAME_SPOILER_SECRET_TOKEN on the ice sheet!",
				pageReference: 250,
				createdAt: Date.now() - 1000,
			},
		]);

		const recapRes = await postCompanion({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/companion", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ mode: "recap", page: 300 }),
			}),
			locals: { user: reader, env: { AUTH_SECRET: "test-secret" } },
		} as Parameters<typeof postCompanion>[0]);

		expect(recapRes.status).toBe(200);
		const recapBody = await recapRes.json();
		expect(recapBody.result.safeMaxPage).toBe(60);
		expect(recapBody.result.provider).toBe("local");
		const serializedRecap = JSON.stringify(recapBody.result);
		expect(serializedRecap).toContain("Karhide winter");
		expect(serializedRecap).not.toContain("MASSIVE_ENDGAME_SPOILER_SECRET_TOKEN");

		const recRes = await postCompanion({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/companion", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ mode: "recommend" }),
			}),
			locals: { user: reader, env: { AUTH_SECRET: "test-secret" } },
		} as Parameters<typeof postCompanion>[0]);
		const recBody = await recRes.json();
		expect(recBody.result.recommendations).toHaveLength(3);

		const esRecapRes = await postCompanion({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/companion", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ mode: "recap" }),
			}),
			locals: { user: reader, env: { AUTH_SECRET: "test-secret" }, locale: "es" },
		} as Parameters<typeof postCompanion>[0]);
		const esRecapBody = await esRecapRes.json();
		expect(esRecapBody.result.headline).toContain("Resumen Sin Spoilers");

		const esRecRes = await postCompanion({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/companion", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ mode: "recommend" }),
			}),
			locals: { user: reader, env: { AUTH_SECRET: "test-secret" }, locale: "es" },
		} as Parameters<typeof postCompanion>[0]);
		const esRecBody = await esRecRes.json();
		expect(esRecBody.result.headline).toBe("Próximos Libros Ideales para tu Club");

		const showcasePatch = await patchShowcase({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/showcase", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ isPublicShowcase: true, publicSlug: slug }),
			}),
			locals: { user: admin, env: { AUTH_SECRET: "test-secret" } },
		} as Parameters<typeof patchShowcase>[0]);
		expect(showcasePatch.status).toBe(200);

		const showcasePage = await loadShowcase({
			params: { slug },
		} as Parameters<typeof loadShowcase>[0]);
		const serializedShowcase = JSON.stringify(showcasePage);
		expect(serializedShowcase).toContain("Night Owls");
		expect(serializedShowcase).toContain("Circe");
		expect(serializedShowcase).not.toContain(secretInvite);
	});
});
