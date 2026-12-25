import {
	PASSWORD_HASH_ITERATIONS,
	PASSWORD_MAX_LENGTH,
	USER_TYPE_ADMIN,
	USER_TYPE_DEFAULT,
	USER_TYPE_PDF_UPLOADER,
} from "#lib/constants/auth.ts";
import { type UserSession, createSessionToken, verifySessionToken } from "#lib/server/auth.ts";
import { hashPassword, verifyPassword } from "#lib/server/db/crypto.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubMembers, clubs, readingCycles, users } from "#lib/server/db/schema.ts";
import { validateEnv } from "#lib/server/env.ts";
import type { RequestEvent } from "@sveltejs/kit";
import type { ResolveOptions } from "@sveltejs/kit/hooks";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { handle } from "../../hooks.server";
import { POST as authPost } from "../../routes/api/auth/+server";
import { POST as cadencePost } from "../../routes/api/club/[id]/cadence/+server";
import {
	GET as discussionsGet,
	POST as discussionsPost,
} from "../../routes/api/club/[id]/discussions/+server";
import {
	DELETE as pdfDelete,
	GET as pdfGet,
	POST as pdfPost,
} from "../../routes/api/club/[id]/pdf/+server";
import {
	GET as progressGet,
	POST as progressPost,
} from "../../routes/api/club/[id]/progress/+server";
import { GET as reviewsGet, POST as reviewsPost } from "../../routes/api/club/[id]/reviews/+server";
import {
	GET as selectionGet,
	POST as selectionPost,
} from "../../routes/api/club/[id]/selection/+server";
import { POST as pollVotePost } from "../../routes/api/club/[id]/selection/poll/vote/+server";
import { POST as selectionSpinPost } from "../../routes/api/club/[id]/selection/spin/+server";
import { POST as clubCreatePost } from "../../routes/api/club/create/+server";
import { POST as clubJoinPost } from "../../routes/api/club/join/+server";
import { GET as cronPurgeGet, POST as cronPurgePost } from "../../routes/api/cron/purge/+server";
import { load as dashboardLoad } from "../../routes/club/[id]/+page.server";
import { load as historyLoad } from "../../routes/club/[id]/history/+page.server";
import { load as selectLoad } from "../../routes/club/[id]/select/+page.server";

const clubId = "11111111-1111-4111-8111-111111111111";
const otherClubId = "22222222-2222-4222-8222-222222222222";
const clubInviteCode = "SAFE-1234";
const activeCycleId = "cycle-sec-active";
const completedCycleId = "cycle-sec-completed";
const activePdfCycleId = "cycle-sec-with-pdf";
const otherClubPdfKey = `clubs/${otherClubId}/cycles/other-cycle/secret.pdf`;
const clubPdfKey = `clubs/${clubId}/cycles/${activePdfCycleId}/book.pdf`;

const adminUser: UserSession = {
	id: "sec-admin-1",
	email: "sec-admin@club.example.com",
	username: "ClubAdmin",
	userType: USER_TYPE_PDF_UPLOADER,
	isEmailVerified: true,
	avatarUrl: "https://gravatar.com/avatar/admin",
	createdAt: Math.floor(Date.now() / 1000),
};

const memberUser: UserSession = {
	id: "sec-member-2",
	email: "sec-member@club.example.com",
	username: "ClubMember",
	userType: USER_TYPE_DEFAULT,
	isEmailVerified: true,
	avatarUrl: "https://gravatar.com/avatar/member",
	createdAt: Math.floor(Date.now() / 1000),
};

const outsiderUser: UserSession = {
	id: "sec-outsider-3",
	email: "sec-outsider@club.example.com",
	username: "Outsider",
	userType: USER_TYPE_ADMIN,
	isEmailVerified: true,
	avatarUrl: "https://gravatar.com/avatar/outsider",
	createdAt: Math.floor(Date.now() / 1000),
};

const outsiderUploaderUser: UserSession = {
	id: "sec-outsider-uploader-4",
	email: "sec-outsider-uploader@club.example.com",
	username: "OutsiderUploader",
	userType: USER_TYPE_PDF_UPLOADER,
	isEmailVerified: true,
	avatarUrl: "https://gravatar.com/avatar/outsider-uploader",
	createdAt: Math.floor(Date.now() / 1000),
};

function createMockEvent(options: {
	path: string;
	clubId?: string;
	user: UserSession | null;
	body?: Record<string, unknown>;
	searchParams?: Record<string, string>;
	env?: Record<string, string | undefined>;
	headers?: Record<string, string>;
	protocol?: "http:" | "https:";
}): RequestEvent {
	const { path, clubId: id, user, body, searchParams, env, headers, protocol = "http:" } = options;
	const url = new URL(`${protocol}//localhost${path}`);
	if (searchParams) {
		for (const [key, value] of Object.entries(searchParams)) {
			url.searchParams.set(key, value);
		}
	}

	const cookieCalls: Array<{ name: string; value: string; opts: Record<string, unknown> }> = [];
	const reqHeaders = new Headers({ "Content-Type": "application/json", ...headers });

	return {
		params: id !== undefined ? { id } : {},
		locals: {
			user,
			env: env ?? {
				AUTH_SECRET: "test-auth-secret-32-chars-long-audit-key",
				AUTH_PROVIDER: "local",
			},
			locale: "en",
		},
		url,
		cookies: {
			get: () => undefined,
			set: (name: string, value: string, opts: Record<string, unknown>) => {
				cookieCalls.push({ name, value, opts });
			},
			delete: () => undefined,
			_calls: cookieCalls,
		},
		request: new Request(url.toString(), {
			method: body !== undefined ? "POST" : "GET",
			headers: reqHeaders,
			body: body !== undefined ? JSON.stringify(body) : undefined,
		}),
	} as unknown as RequestEvent;
}

beforeAll(async () => {
	const db = await getDb();
	const now = Math.floor(Date.now() / 1000);
	const nowMs = Date.now();

	await db
		.insert(users)
		.values([
			{
				id: adminUser.id,
				email: adminUser.email,
				username: adminUser.username,
				passwordHash: "seeded",
				userType: adminUser.userType,
				isEmailVerified: true,
				avatarUrl: adminUser.avatarUrl,
				createdAt: now,
			},
			{
				id: memberUser.id,
				email: memberUser.email,
				username: memberUser.username,
				passwordHash: "seeded",
				userType: memberUser.userType,
				isEmailVerified: true,
				avatarUrl: memberUser.avatarUrl,
				createdAt: now,
			},
			{
				id: outsiderUser.id,
				email: outsiderUser.email,
				username: outsiderUser.username,
				passwordHash: "seeded",
				userType: outsiderUser.userType,
				isEmailVerified: true,
				avatarUrl: outsiderUser.avatarUrl,
				createdAt: now,
			},
			{
				id: outsiderUploaderUser.id,
				email: outsiderUploaderUser.email,
				username: outsiderUploaderUser.username,
				passwordHash: "seeded",
				userType: outsiderUploaderUser.userType,
				isEmailVerified: true,
				avatarUrl: outsiderUploaderUser.avatarUrl,
				createdAt: now,
			},
		])
		.onConflictDoNothing();

	await db
		.insert(clubs)
		.values([
			{
				id: clubId,
				name: "Security Test Club",
				cadence: "weekly",
				inviteCode: clubInviteCode,
				advancedReviews: true,
				createdBy: adminUser.id,
				createdAt: now,
			},
			{
				id: otherClubId,
				name: "Other Private Club",
				cadence: "monthly",
				inviteCode: "OTHR-9999",
				advancedReviews: false,
				createdBy: outsiderUser.id,
				createdAt: now,
			},
		])
		.onConflictDoNothing();

	await db
		.insert(clubMembers)
		.values([
			{
				id: "sec-mem-1",
				clubId,
				userId: adminUser.id,
				role: "admin",
				currentPage: 50,
				joinedAt: now,
			},
			{
				id: "sec-mem-2",
				clubId,
				userId: memberUser.id,
				role: "member",
				currentPage: 25,
				joinedAt: now,
			},
			{
				id: "sec-mem-3",
				clubId: otherClubId,
				userId: outsiderUser.id,
				role: "admin",
				currentPage: 10,
				joinedAt: now,
			},
		])
		.onConflictDoNothing();

	await db
		.insert(readingCycles)
		.values([
			{
				id: activeCycleId,
				clubId,
				bookId: "b-active",
				bookTitle: "Active Book",
				bookAuthors: JSON.stringify(["Author One"]),
				bookPageCount: 300,
				startDate: nowMs - 86400000,
				endDate: nowMs + 86400000 * 6,
				cadence: "weekly",
				status: "active",
				pdfKey: null,
				createdAt: now,
			},
			{
				id: completedCycleId,
				clubId,
				bookId: "b-done",
				bookTitle: "Completed Book",
				bookAuthors: JSON.stringify(["Author Two"]),
				bookPageCount: 250,
				startDate: nowMs - 86400000 * 14,
				endDate: nowMs - 86400000 * 7,
				cadence: "weekly",
				status: "completed",
				pdfKey: null,
				createdAt: now,
			},
			{
				id: activePdfCycleId,
				clubId,
				bookId: "b-pdf",
				bookTitle: "PDF Book",
				bookAuthors: JSON.stringify(["Author Three"]),
				bookPageCount: 200,
				startDate: nowMs - 86400000,
				endDate: nowMs + 86400000 * 5,
				cadence: "weekly",
				status: "active",
				pdfKey: clubPdfKey,
				createdAt: now,
			},
			{
				id: "other-cycle",
				clubId: otherClubId,
				bookId: "b-other",
				bookTitle: "Other Club Book",
				bookAuthors: JSON.stringify(["Other Author"]),
				bookPageCount: 150,
				startDate: nowMs - 86400000,
				endDate: nowMs + 86400000 * 5,
				cadence: "monthly",
				status: "active",
				pdfKey: otherClubPdfKey,
				createdAt: now,
			},
		])
		.onConflictDoNothing();
});

describe("Server-Side DB-Backed RBAC & IDOR Protection", () => {
	it("rejects non-member even with userType 42 and forged userRole admin on cadence update", async () => {
		const event = createMockEvent({
			path: `/api/club/${clubId}/cadence`,
			clubId,
			user: outsiderUser,
			body: { endDate: Date.now() + 86400000, userRole: "admin" },
		});
		const response = await cadencePost(event);
		expect(response.status).toBe(403);
	});

	it("rejects regular member forging userRole admin on cadence update", async () => {
		const event = createMockEvent({
			path: `/api/club/${clubId}/cadence`,
			clubId,
			user: memberUser,
			body: { endDate: Date.now() + 86400000, userRole: "admin" },
		});
		const response = await cadencePost(event);
		expect(response.status).toBe(403);
	});

	it("rejects unauthenticated and non-member requests on selection GET", async () => {
		const unauthRes = await selectionGet(
			createMockEvent({ path: `/api/club/${clubId}/selection`, clubId, user: null }),
		);
		expect(unauthRes.status).toBe(401);

		const outsiderRes = await selectionGet(
			createMockEvent({ path: `/api/club/${clubId}/selection`, clubId, user: outsiderUser }),
		);
		expect(outsiderRes.status).toBe(403);
	});

	it("rejects regular member forging userRole admin on selection POST and spin", async () => {
		const candidates = [
			{ id: "1", title: "Book A", author: "Author A", totalPages: 100 },
			{ id: "2", title: "Book B", author: "Author B", totalPages: 200 },
		];

		const selRes = await selectionPost(
			createMockEvent({
				path: `/api/club/${clubId}/selection`,
				clubId,
				user: memberUser,
				body: { mode: "roulette", userRole: "admin", candidates },
			}),
		);
		expect(selRes.status).toBe(403);

		const spinRes = await selectionSpinPost(
			createMockEvent({
				path: `/api/club/${clubId}/selection/spin`,
				clubId,
				user: memberUser,
				body: { userRole: "admin", candidates },
			}),
		);
		expect(spinRes.status).toBe(403);
	});

	it("rejects non-members on discussions, reviews, progress, and poll votes", async () => {
		const discGetRes = await discussionsGet(
			createMockEvent({ path: `/api/club/${clubId}/discussions`, clubId, user: outsiderUser }),
		);
		expect(discGetRes.status).toBe(403);

		const discPostRes = await discussionsPost(
			createMockEvent({
				path: `/api/club/${clubId}/discussions`,
				clubId,
				user: outsiderUser,
				body: { content: "Intruder message", pageReference: 1 },
			}),
		);
		expect(discPostRes.status).toBe(403);

		const revGetRes = await reviewsGet(
			createMockEvent({ path: `/api/club/${clubId}/reviews`, clubId, user: outsiderUser }),
		);
		expect(revGetRes.status).toBe(403);

		const revPostRes = await reviewsPost(
			createMockEvent({
				path: `/api/club/${clubId}/reviews`,
				clubId,
				user: outsiderUser,
				body: { rating: 5, cycleId: activeCycleId },
			}),
		);
		expect(revPostRes.status).toBe(403);

		const progGetRes = await progressGet(
			createMockEvent({ path: `/api/club/${clubId}/progress`, clubId, user: outsiderUser }),
		);
		expect(progGetRes.status).toBe(403);

		const progPostRes = await progressPost(
			createMockEvent({
				path: `/api/club/${clubId}/progress`,
				clubId,
				user: outsiderUser,
				body: { currentPage: 10, totalPages: 300 },
			}),
		);
		expect(progPostRes.status).toBe(403);

		const voteRes = await pollVotePost(
			createMockEvent({
				path: `/api/club/${clubId}/selection/poll/vote`,
				clubId,
				user: outsiderUser,
				body: { candidateId: "cand-1" },
			}),
		);
		expect(voteRes.status).toBe(403);
	});

	it("enforces DB cycle status, uploader membership, and fileKey ownership on PDF endpoints", async () => {
		const outsiderUploadRes = await pdfPost(
			createMockEvent({
				path: `/api/club/${clubId}/pdf`,
				clubId,
				user: outsiderUploaderUser,
				body: {
					cycleId: activeCycleId,
					contentType: "application/pdf",
					fileSize: 1024,
				},
			}),
		);
		expect(outsiderUploadRes.status).toBe(403);

		const forgedTypeUploadRes = await pdfPost(
			createMockEvent({
				path: `/api/club/${clubId}/pdf`,
				clubId,
				user: memberUser,
				body: {
					cycleId: activeCycleId,
					contentType: "application/pdf",
					fileSize: 1024,
					userType: USER_TYPE_PDF_UPLOADER,
				},
			}),
		);
		expect(forgedTypeUploadRes.status).toBe(403);

		const completedCycleRes = await pdfPost(
			createMockEvent({
				path: `/api/club/${clubId}/pdf`,
				clubId,
				user: adminUser,
				body: {
					cycleId: completedCycleId,
					cycleStatus: "active",
					contentType: "application/pdf",
					fileSize: 1024,
				},
			}),
		);
		expect(completedCycleRes.status).toBe(400);

		const existingPdfCycleRes = await pdfPost(
			createMockEvent({
				path: `/api/club/${clubId}/pdf`,
				clubId,
				user: adminUser,
				body: {
					cycleId: activePdfCycleId,
					existingPdfKey: null,
					contentType: "application/pdf",
					fileSize: 1024,
				},
			}),
		);
		expect(existingPdfCycleRes.status).toBe(400);

		const crossClubDownloadRes = await pdfGet(
			createMockEvent({
				path: `/api/club/${clubId}/pdf`,
				clubId,
				user: memberUser,
				searchParams: { fileKey: otherClubPdfKey },
			}),
		);
		expect(crossClubDownloadRes.status).toBe(403);

		const outsiderDownloadRes = await pdfGet(
			createMockEvent({
				path: `/api/club/${clubId}/pdf`,
				clubId,
				user: outsiderUser,
				searchParams: { fileKey: clubPdfKey },
			}),
		);
		expect(outsiderDownloadRes.status).toBe(403);

		const forgedDeleteRes = await pdfDelete(
			createMockEvent({
				path: `/api/club/${clubId}/pdf`,
				clubId,
				user: memberUser,
				body: { userRole: "admin", fileKey: clubPdfKey },
			}),
		);
		expect(forgedDeleteRes.status).toBe(403);
	});

	it("enforces membership and real member role on club page server loads", async () => {
		const memberDashboard = await dashboardLoad(
			createMockEvent({
				path: `/club/${clubId}`,
				clubId,
				user: memberUser,
			}) as unknown as Parameters<typeof dashboardLoad>[0],
		);
		expect(memberDashboard?.club.userRole).toBe("member");

		await expect(
			dashboardLoad(
				createMockEvent({
					path: `/club/${clubId}`,
					clubId,
					user: outsiderUser,
				}) as unknown as Parameters<typeof dashboardLoad>[0],
			),
		).rejects.toMatchObject({ status: 403 });

		await expect(
			dashboardLoad(
				createMockEvent({
					path: "/club/nonexistent-club-uuid",
					clubId: "nonexistent-club-uuid",
					user: adminUser,
				}) as unknown as Parameters<typeof dashboardLoad>[0],
			),
		).rejects.toMatchObject({ status: 404 });

		await expect(
			historyLoad(
				createMockEvent({
					path: `/club/${clubId}/history`,
					clubId,
					user: outsiderUser,
				}) as unknown as Parameters<typeof historyLoad>[0],
			),
		).rejects.toMatchObject({ status: 403 });

		await expect(
			selectLoad(
				createMockEvent({
					path: `/club/${clubId}/select`,
					clubId,
					user: outsiderUser,
				}) as unknown as Parameters<typeof selectLoad>[0],
			),
		).rejects.toMatchObject({ status: 403 });

		const memberSelect = await selectLoad(
			createMockEvent({
				path: `/club/${clubId}/select`,
				clubId,
				user: memberUser,
			}) as unknown as Parameters<typeof selectLoad>[0],
		);
		expect(memberSelect?.club.isAdmin).toBe(false);
	});
});

describe("Club ID and Invite Code Separation", () => {
	it("creates clubs with an opaque UUID distinct from inviteCode", async () => {
		const res = await clubCreatePost(
			createMockEvent({
				path: "/api/club/create",
				user: adminUser,
				body: { name: "UUID Club", cadence: "weekly", advancedReviews: false },
			}),
		);
		const data = await res.json();
		expect(res.status).toBe(200);
		expect(data.clubId).not.toBe(data.inviteCode);
		expect(data.clubId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
		expect(data.redirectUrl).toBe(`/club/${data.clubId}`);
	});

	it("returns 404 when joining a nonexistent invite code and returns UUID for valid club", async () => {
		const missingRes = await clubJoinPost(
			createMockEvent({
				path: "/api/club/join",
				user: outsiderUser,
				body: { code: "NOPE-0000" },
			}),
		);
		expect(missingRes.status).toBe(404);

		const joinRes = await clubJoinPost(
			createMockEvent({
				path: "/api/club/join",
				user: outsiderUploaderUser,
				body: { code: clubInviteCode },
			}),
		);
		const joinData = await joinRes.json();
		expect(joinRes.status).toBe(200);
		expect(joinData.clubId).toBe(clubId);
		expect(joinData.redirectUrl).toBe(`/club/${clubId}`);
	});
});

describe("Fail-Closed Cron Purge Security", () => {
	it("rejects GET and POST when CRON_SECRET is unset", async () => {
		const postRes = await cronPurgePost(
			createMockEvent({
				path: "/api/cron/purge",
				user: null,
				body: {},
				env: { AUTH_SECRET: "test-auth-secret-32-chars-long-audit-key" },
			}),
		);
		expect(postRes.status).toBe(401);

		const getRes = await cronPurgeGet(
			createMockEvent({
				path: "/api/cron/purge",
				user: null,
				env: { AUTH_SECRET: "test-auth-secret-32-chars-long-audit-key" },
			}),
		);
		expect(getRes.status).toBe(401);
	});

	it("ignores caller-supplied cycles array in POST body", async () => {
		const injectedCycle = {
			id: "injected-cycle",
			clubId: otherClubId,
			book: {
				id: "b1",
				title: "Injected",
				authors: ["Attacker"],
				pageCount: 100,
				requiresManualPages: false,
				coverUrl: null,
				sourceProvider: "google_books",
			},
			startDate: Date.now() - 86400000 * 10,
			endDate: Date.now() - 86400000 * 5,
			cadence: "weekly",
			status: "completed",
			pdfKey: otherClubPdfKey,
		};

		const res = await cronPurgePost(
			createMockEvent({
				path: "/api/cron/purge",
				user: null,
				headers: { authorization: "Bearer valid-cron-secret" },
				body: { cycles: [injectedCycle] },
				env: {
					AUTH_SECRET: "test-auth-secret-32-chars-long-audit-key",
					CRON_SECRET: "valid-cron-secret",
				},
			}),
		);
		const data = await res.json();
		expect(res.status).toBe(200);
		const injectedResult = (data.results ?? []).find(
			(r: { cycleId: string }) => r.cycleId === "injected-cycle",
		);
		expect(injectedResult).toBeUndefined();
	});
});

describe("Session Token, Password Crypto, Production Env & Clerk Lockdown", () => {
	const testSecret = "super-secret-hmac-sha256-verification-key-12345";

	it("supports non-Latin1 Unicode usernames in session tokens", async () => {
		const unicodeSession: UserSession = {
			...adminUser,
			username: "José García 📚",
		};
		const token = await createSessionToken(unicodeSession, testSecret);
		const verified = await verifySessionToken(token, testSecret);
		expect(verified).not.toBeNull();
		expect(verified?.username).toBe("José García 📚");
	});

	it("rejects tokens with malformed hex signature or future createdAt", async () => {
		const token = await createSessionToken(adminUser, testSecret);
		const [payload] = token.split(".");
		expect(await verifySessionToken(`${payload}.not-valid-hex`, testSecret)).toBeNull();

		const futureToken = await createSessionToken(
			{ ...adminUser, createdAt: Math.floor(Date.now() / 1000) + 3600 },
			testSecret,
		);
		expect(await verifySessionToken(futureToken, testSecret)).toBeNull();
	});

	it("enforces OWASP PBKDF2 iterations and password length cap", async () => {
		expect(PASSWORD_HASH_ITERATIONS).toBeGreaterThanOrEqual(600000);
		expect(PASSWORD_MAX_LENGTH).toBeLessThanOrEqual(256);

		const hash = await hashPassword("correct-horse-battery");
		expect(await verifyPassword("correct-horse-battery", hash)).toBe(true);
		expect(await verifyPassword("wrong-password", hash)).toBe(false);

		const hugePassword = "a".repeat(PASSWORD_MAX_LENGTH + 1);
		await expect(hashPassword(hugePassword)).rejects.toThrow();
		expect(await verifyPassword(hugePassword, hash)).toBe(false);
	});

	it("throws in validateEnv when AUTH_SECRET is missing in production", () => {
		expect(() => validateEnv({ NODE_ENV: "production" })).toThrow();
		expect(() => validateEnv({ NODE_ENV: "production", AUTH_SECRET: "too-short" })).toThrow();
	});

	it("disables local /api/auth login and register when AUTH_PROVIDER is clerk", async () => {
		const res = await authPost(
			createMockEvent({
				path: "/api/auth",
				user: null,
				body: { action: "login", email: "a@b.com", password: "password123" },
				env: {
					AUTH_SECRET: testSecret,
					AUTH_PROVIDER: "clerk",
					CLERK_SECRET_KEY: "sk_test_123",
				},
			}),
		);
		expect(res.status).toBe(403);
	});

	it("sets Secure flag on session cookies in production", async () => {
		const event = createMockEvent({
			path: "/api/auth",
			user: null,
			protocol: "https:",
			body: {
				action: "register",
				email: `prod-cookie-${Date.now()}@example.com`,
				username: "ProdReader",
				password: "valid-password-123",
			},
			env: {
				AUTH_SECRET: testSecret,
				AUTH_PROVIDER: "local",
				NODE_ENV: "production",
			},
		});
		const res = await authPost(event);
		expect(res.status).toBe(200);
		const calls = (
			event.cookies as unknown as {
				_calls: Array<{ name: string; opts: Record<string, unknown> }>;
			}
		)._calls;
		expect(calls.length).toBeGreaterThan(0);
		expect(calls[0].opts.secure).toBe(true);
	});

	it("emits CSP and hardening security headers from hooks.server", async () => {
		const event = createMockEvent({ path: "/", user: null });
		const mockResolve = vi.fn(async (_event: RequestEvent, _opts?: ResolveOptions) => {
			return new Response("OK");
		});
		const response = await handle({ event, resolve: mockResolve });
		expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
		expect(response.headers.get("x-content-type-options")).toBe("nosniff");
		expect(response.headers.get("x-frame-options")).toBe("DENY");
		expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
	});
});
