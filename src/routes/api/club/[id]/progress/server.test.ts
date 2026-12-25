import type { UserSession } from "#lib/server/auth.ts";
import { seedTestClub, seedTestMember, seedTestUser } from "#lib/server/test-fixtures.ts";
import type { RequestEvent } from "@sveltejs/kit";
import { beforeAll, describe, expect, it } from "vitest";
import { GET, POST } from "./+server";

function createMockPostEvent(
	user: UserSession | null,
	clubId: string | undefined,
	body: unknown,
): RequestEvent {
	const request = new Request(`http://localhost/api/club/${clubId ?? ""}/progress`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: typeof body === "string" ? body : JSON.stringify(body),
	});

	return {
		request,
		params: { id: clubId },
		locals: { user },
		url: new URL(`http://localhost/api/club/${clubId ?? ""}/progress`),
	} as unknown as RequestEvent;
}

function createMockGetEvent(user: UserSession | null, clubId: string | undefined): RequestEvent {
	return {
		request: new Request(`http://localhost/api/club/${clubId ?? ""}/progress`),
		params: { id: clubId },
		locals: { user },
		url: new URL(`http://localhost/api/club/${clubId ?? ""}/progress`),
	} as unknown as RequestEvent;
}

const clubId = "progress-club-123";
const verifiedUser: UserSession = {
	id: "user-sync-99",
	email: "sync@example.com",
	username: "speedsync",
	userType: 2,
	isEmailVerified: true,
	avatarUrl: "https://gravatar.com/avatar/sync",
	createdAt: 1000,
};

beforeAll(async () => {
	await seedTestUser(verifiedUser);
	await seedTestClub({ clubId, inviteCode: "PROG-0123", createdBy: verifiedUser.id });
	await seedTestMember({ clubId, userId: verifiedUser.id, role: "member", currentPage: 20 });
});

describe("POST /api/club/[id]/progress", () => {
	it("returns 401 Unauthorized if user is not authenticated", async () => {
		const event = createMockPostEvent(null, clubId, {
			currentPage: 42,
			totalPages: 300,
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(401);
		expect(data.success).toBe(false);
		expect(data.error).toContain("Authentication required");
	});

	it("returns 400 Bad Request if club ID is missing", async () => {
		const event = createMockPostEvent(verifiedUser, "", {
			currentPage: 42,
			totalPages: 300,
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toBe("Club ID is required");
	});

	it("returns 400 Bad Request if body is invalid JSON", async () => {
		const event = createMockPostEvent(verifiedUser, clubId, "{ invalid json");
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toContain("Invalid JSON");
	});

	it("returns 400 Bad Request if currentPage is negative", async () => {
		const event = createMockPostEvent(verifiedUser, clubId, {
			currentPage: -5,
			totalPages: 100,
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toContain("cannot be negative");
	});

	it("returns 400 Bad Request if currentPage exceeds totalPages", async () => {
		const event = createMockPostEvent(verifiedUser, clubId, {
			currentPage: 250,
			totalPages: 200,
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toContain("cannot exceed total pages");
	});

	it("returns 200 and calculates reading percentage accurately", async () => {
		const event = createMockPostEvent(verifiedUser, clubId, {
			currentPage: 184,
			totalPages: 412,
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(200);
		expect(data.success).toBe(true);
		expect(data.clubId).toBe(clubId);
		expect(data.userId).toBe("user-sync-99");
		expect(data.currentPage).toBe(184);
		expect(data.totalPages).toBe(412);
		expect(data.percent).toBe(45);
		expect(data.updatedAt).toBeGreaterThan(0);
	});
});

describe("GET /api/club/[id]/progress", () => {
	it("returns 401 Unauthorized if user is not authenticated", async () => {
		const event = createMockGetEvent(null, clubId);
		const response = await GET(event);
		const data = await response.json();

		expect(response.status).toBe(401);
		expect(data.success).toBe(false);
		expect(data.error).toContain("Authentication required");
	});

	it("returns 400 Bad Request if club ID is missing", async () => {
		const event = createMockGetEvent(verifiedUser, "");
		const response = await GET(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toBe("Club ID is required");
	});

	it("returns 200 with reading progress status for authenticated member", async () => {
		const event = createMockGetEvent(verifiedUser, clubId);
		const response = await GET(event);
		const data = await response.json();

		expect(response.status).toBe(200);
		expect(data.success).toBe(true);
		expect(data.clubId).toBe(clubId);
		expect(data.userId).toBe("user-sync-99");
		expect(data.currentPage).toBeDefined();
		expect(data.totalPages).toBeDefined();
		expect(data.percent).toBeDefined();
	});
});
