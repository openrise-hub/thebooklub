import type { UserSession } from "#lib/server/auth.ts";
import { seedTestClub, seedTestMember, seedTestUser } from "#lib/server/test-fixtures.ts";
import type { RequestEvent } from "@sveltejs/kit";
import { beforeAll, describe, expect, it } from "vitest";
import { POST } from "./+server";

function createMockCadenceEvent(
	user: UserSession | null,
	clubId: string | undefined,
	body: unknown,
): RequestEvent {
	const request = new Request(`http://localhost/api/club/${clubId ?? ""}/cadence`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: typeof body === "string" ? body : JSON.stringify(body),
	});

	return {
		request,
		params: { id: clubId },
		locals: { user },
		url: new URL(`http://localhost/api/club/${clubId ?? ""}/cadence`),
	} as unknown as RequestEvent;
}

describe("POST /api/club/[id]/cadence", () => {
	const clubId = "cadence-club-1";
	const adminUser: UserSession = {
		id: "cadence-admin-user",
		email: "cadence-admin@example.com",
		username: "clubadmin",
		userType: 2,
		isEmailVerified: true,
		avatarUrl: "https://gravatar.com/avatar/admin",
		createdAt: 1000,
	};
	const memberUser: UserSession = {
		id: "cadence-member-user",
		email: "cadence-member@example.com",
		username: "clubmember",
		userType: 2,
		isEmailVerified: true,
		avatarUrl: "https://gravatar.com/avatar/member",
		createdAt: 1000,
	};

	beforeAll(async () => {
		await seedTestUser(adminUser);
		await seedTestUser(memberUser);
		await seedTestClub({ clubId, inviteCode: "CADN-0001", createdBy: adminUser.id });
		await seedTestMember({ clubId, userId: adminUser.id, role: "admin" });
		await seedTestMember({ clubId, userId: memberUser.id, role: "member" });
	});

	it("returns 401 Unauthorized if user is not authenticated", async () => {
		const event = createMockCadenceEvent(null, clubId, {
			endDate: Date.now() + 1000000,
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(401);
		expect(data.success).toBe(false);
		expect(data.error).toContain("Authentication required");
	});

	it("returns 400 Bad Request if club ID is missing", async () => {
		const event = createMockCadenceEvent(adminUser, "", {
			endDate: Date.now() + 1000000,
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toBe("Club ID is required");
	});

	it("returns 400 Bad Request if extended deadline is in the past", async () => {
		const event = createMockCadenceEvent(adminUser, clubId, {
			endDate: Date.now() - 5000,
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toContain("must be in the future");
	});

	it("returns 400 Bad Request if cadence type is invalid", async () => {
		const event = createMockCadenceEvent(adminUser, clubId, {
			endDate: Date.now() + 86400000,
			cadence: "biweekly",
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toContain("Invalid cadence type");
	});

	it("returns 200 and resets status to active with purge aborted", async () => {
		const futureDate = Date.now() + 7 * 24 * 60 * 60 * 1000;
		const event = createMockCadenceEvent(adminUser, clubId, {
			endDate: futureDate,
			cadence: "custom",
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(200);
		expect(data.success).toBe(true);
		expect(data.clubId).toBe(clubId);
		expect(data.status).toBe("active");
		expect(data.purgeAborted).toBe(true);
		expect(data.endDate).toBe(futureDate);
	});

	it("returns 403 Forbidden if non-admin member attempts cadence modification", async () => {
		const futureDate = Date.now() + 7 * 24 * 60 * 60 * 1000;
		const event = createMockCadenceEvent(memberUser, clubId, {
			endDate: futureDate,
			cadence: "custom",
		});
		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(403);
		expect(data.success).toBe(false);
		expect(data.error).toContain("Only club administrators");
	});
});
