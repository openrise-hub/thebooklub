import type { UserSession } from "#lib/server/auth.ts";
import { createPdfStorageKey, validatePdfUploadMetadata } from "#lib/server/storage.ts";
import {
	seedTestClub,
	seedTestCycle,
	seedTestMember,
	seedTestUser,
} from "#lib/server/test-fixtures.ts";
import { describe, expect, it } from "vitest";
import { DELETE, GET, PATCH, POST } from "./+server";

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

describe("Reading Highlights API & EPUB storage rules", () => {
	it("enforces server-side page spoiler shielding, supports reactions, and checks delete ownership", async () => {
		const suffix = crypto.randomUUID().slice(0, 8);
		const host = makeSession(`host-hl-${suffix}`, `host_hl_${suffix}`);
		const reader = makeSession(`reader-hl-${suffix}`, `reader_hl_${suffix}`);
		const clubId = `club-hl-${suffix}`;
		const cycleId = `cycle-hl-${suffix}`;

		await seedTestUser(host);
		await seedTestUser(reader);
		await seedTestClub({
			clubId,
			inviteCode: `HL-${suffix}`,
			name: "Margin Club",
			createdBy: host.id,
		});
		await seedTestMember({ clubId, userId: host.id, role: "admin", currentPage: 200 });
		await seedTestMember({ clubId, userId: reader.id, role: "member", currentPage: 50 });
		await seedTestCycle({ id: cycleId, clubId, bookTitle: "Hyperion", pageCount: 300 });

		const postEarly = await POST({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/highlights", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					pageNumber: 30,
					quote: "The Consul sat on the balcony.",
					note: "Great opening atmosphere.",
					color: "purple",
				}),
			}),
			locals: { user: host, env: {} },
		} as Parameters<typeof POST>[0]);
		expect(postEarly.status).toBe(201);
		const earlyData = await postEarly.json();

		const postLate = await POST({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/highlights", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					pageNumber: 180,
					quote: "Major late-book twist reveal!",
					note: "Wild turn.",
					color: "yellow",
				}),
			}),
			locals: { user: host, env: {} },
		} as Parameters<typeof POST>[0]);
		expect(postLate.status).toBe(201);
		const lateData = await postLate.json();

		const readerGet = await GET({
			params: { id: clubId },
			url: new URL("http://localhost/api/club/highlights"),
			locals: { user: reader, env: {} },
		} as Parameters<typeof GET>[0]);
		const readerBody = await readerGet.json();

		expect(readerBody.success).toBe(true);
		expect(readerBody.highlights).toHaveLength(1);
		expect(readerBody.highlights[0].pageNumber).toBe(30);
		expect(readerBody.lockedFutureCount).toBe(1);

		const patchRes = await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/highlights", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ highlightId: earlyData.highlight.id, emoji: "🔥" }),
			}),
			locals: { user: reader, env: {} },
		} as Parameters<typeof PATCH>[0]);
		const patchBody = await patchRes.json();
		expect(patchBody.success).toBe(true);
		expect(patchBody.reactions["🔥"]).toContain(reader.id);

		const unauthorizedDelete = await DELETE({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/highlights", {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ highlightId: lateData.highlight.id }),
			}),
			locals: { user: reader, env: {} },
		} as Parameters<typeof DELETE>[0]);
		expect(unauthorizedDelete.status).toBe(403);

		const hostDelete = await DELETE({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/highlights", {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ highlightId: lateData.highlight.id }),
			}),
			locals: { user: host, env: {} },
		} as Parameters<typeof DELETE>[0]);
		expect(hostDelete.status).toBe(200);
	});

	it("accepts EPUB metadata and generates .epub storage keys", () => {
		const validation = validatePdfUploadMetadata("application/epub+zip", 4 * 1024 * 1024);
		expect(validation.valid).toBe(true);
		const key = createPdfStorageKey("club-1", "cycle-1", "application/epub+zip");
		expect(key).toMatch(/^clubs\/club-1\/cycles\/cycle-1\/[a-f0-9-]+\.epub$/);
	});
});
