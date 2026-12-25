import { USER_TYPE_PDF_UPLOADER } from "#lib/constants/auth.ts";
import { PURGE_DELAY_MS } from "#lib/constants/cadence.ts";
import type { UserSession } from "#lib/server/auth.ts";
import { fetchGoogleBooks } from "#lib/server/books/google.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubMembers, readingCycles } from "#lib/server/db/schema.ts";
import { evaluateCyclePurgeStatus, purgeSingleCycle } from "#lib/server/purge.ts";
import {
	type R2Config,
	deletePdfObject,
	generateAwsV4PresignedUrl,
	generatePresignedDownload,
	generatePresignedUpload,
	validatePdfUploadMetadata,
} from "#lib/server/storage.ts";
import {
	seedTestClub,
	seedTestCycle,
	seedTestMember,
	seedTestUser,
} from "#lib/server/test-fixtures.ts";
import type { ReadingCycle } from "#lib/types/cycle.ts";
import { escapeCsvField } from "#lib/utils/export.ts";
import type { RequestEvent } from "@sveltejs/kit";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { GET as bookSearchGet } from "../../routes/api/books/search/+server";
import { DELETE as pdfDelete, PATCH as pdfPatch } from "../../routes/api/club/[id]/pdf/+server";
import { POST as pollVotePost } from "../../routes/api/club/[id]/selection/poll/vote/+server";

describe("Database Integrity Constraints", () => {
	it("enforces PRAGMA foreign_keys = ON and rejects orphaned club_members", async () => {
		const db = await getDb();
		await expect(
			db.insert(clubMembers).values({
				id: `orphan-mem-${Date.now()}`,
				clubId: "nonexistent-club-fk",
				userId: "nonexistent-user-fk",
				role: "member",
				currentPage: 0,
				joinedAt: Math.floor(Date.now() / 1000),
			}),
		).rejects.toThrow();
	});

	it("enforces composite unique constraint on club_members(club_id, user_id)", async () => {
		const user: UserSession = {
			id: `uniq-user-${Date.now()}`,
			email: `uniq-${Date.now()}@example.com`,
			username: "UniqueUser",
			userType: 2,
			isEmailVerified: true,
			avatarUrl: "https://gravatar.com/avatar/u",
			createdAt: Math.floor(Date.now() / 1000),
		};
		const clubId = `uniq-club-${Date.now()}`;
		await seedTestUser(user);
		await seedTestClub({ clubId, inviteCode: "UNIQ-1111", createdBy: user.id });

		const db = await getDb();
		await db.insert(clubMembers).values({
			id: `mem-a-${Date.now()}`,
			clubId,
			userId: user.id,
			role: "admin",
			currentPage: 0,
			joinedAt: Math.floor(Date.now() / 1000),
		});

		await expect(
			db.insert(clubMembers).values({
				id: `mem-b-${Date.now()}`,
				clubId,
				userId: user.id,
				role: "member",
				currentPage: 0,
				joinedAt: Math.floor(Date.now() / 1000),
			}),
		).rejects.toThrow();
	});
});

describe("Poll Voting & PDF Persistence Integrity", () => {
	it("rejects poll vote when no active poll exists", async () => {
		const user: UserSession = {
			id: `poll-user-${Date.now()}`,
			email: `poll-${Date.now()}@example.com`,
			username: "PollVoter",
			userType: 2,
			isEmailVerified: true,
			avatarUrl: "https://gravatar.com/avatar/p",
			createdAt: Math.floor(Date.now() / 1000),
		};
		const clubId = `poll-club-${Date.now()}`;
		await seedTestUser(user);
		await seedTestClub({ clubId, inviteCode: "POLL-2222", createdBy: user.id });
		await seedTestMember({ clubId, userId: user.id, role: "member" });

		const event = {
			params: { id: clubId },
			locals: { user },
			request: { json: async () => ({ candidateId: "cand-nonexistent" }) },
		} as unknown as RequestEvent;

		const res = await pollVotePost(event);
		expect(res.status).toBe(404);
	});

	it("persists pdfKey via PATCH and clears pdfKey in DB on DELETE", async () => {
		const uploader: UserSession = {
			id: `pdf-int-user-${Date.now()}`,
			email: `pdf-int-${Date.now()}@example.com`,
			username: "PdfUploader",
			userType: USER_TYPE_PDF_UPLOADER,
			isEmailVerified: true,
			avatarUrl: "https://gravatar.com/avatar/pdf",
			createdAt: Math.floor(Date.now() / 1000),
		};
		const clubId = `pdf-int-club-${Date.now()}`;
		const cycleId = `pdf-int-cycle-${Date.now()}`;
		const fileKey = `clubs/${clubId}/cycles/${cycleId}/confirmed.pdf`;

		await seedTestUser(uploader);
		await seedTestClub({ clubId, inviteCode: "PDFC-3333", createdBy: uploader.id });
		await seedTestMember({ clubId, userId: uploader.id, role: "admin" });
		await seedTestCycle({ id: cycleId, clubId, status: "active", pdfKey: null });

		const patchRes = await pdfPatch({
			params: { id: clubId },
			locals: { user: uploader, env: { AUTH_SECRET: "test-secret" } },
			request: { json: async () => ({ cycleId, fileKey }) },
		} as unknown as RequestEvent);
		expect(patchRes.status).toBe(200);

		const db = await getDb();
		const afterPatch = await db
			.select()
			.from(readingCycles)
			.where(eq(readingCycles.id, cycleId))
			.limit(1);
		expect(afterPatch[0]?.pdfKey).toBe(fileKey);

		const delRes = await pdfDelete({
			params: { id: clubId },
			locals: { user: uploader, env: { AUTH_SECRET: "test-secret" } },
			request: { json: async () => ({ fileKey }) },
		} as unknown as RequestEvent);
		expect(delRes.status).toBe(200);

		const afterDelete = await db
			.select()
			.from(readingCycles)
			.where(eq(readingCycles.id, cycleId))
			.limit(1);
		expect(afterDelete[0]?.pdfKey).toBeNull();
	});
});

describe("Storage SigV4, NaN Validation, Production Fail-Closed, and Purge Safety", () => {
	const r2Config: R2Config = {
		accountId: "acc-1",
		accessKeyId: "key-1",
		secretAccessKey: "secret-1",
		bucketName: "bucket-1",
	};

	it("rejects NaN and non-finite file sizes", () => {
		expect(validatePdfUploadMetadata("application/pdf", Number.NaN).valid).toBe(false);
		expect(validatePdfUploadMetadata("application/pdf", Number.POSITIVE_INFINITY).valid).toBe(
			false,
		);
	});

	it("signs content-type and content-length headers instead of query params on PUT", async () => {
		const signedUrl = await generateAwsV4PresignedUrl({
			method: "PUT",
			bucket: r2Config.bucketName,
			key: "clubs/c1/cycles/cy1/book.pdf",
			config: r2Config,
			contentType: "application/pdf",
			contentLength: 4096,
		});

		const parsed = new URL(signedUrl);
		expect(parsed.searchParams.get("Content-Type")).toBeNull();
		const signedHeaders = parsed.searchParams.get("X-Amz-SignedHeaders");
		expect(signedHeaders).toBe("content-length;content-type;host");
	});

	it("fails explicitly in production when R2 credentials are missing", async () => {
		const prodEnv = {
			AUTH_SECRET: "a".repeat(32),
			NODE_ENV: "production",
		};
		await expect(
			generatePresignedUpload(prodEnv, {
				clubId: "c1",
				cycleId: "cy1",
				contentType: "application/pdf",
				fileSize: 1024,
			}),
		).rejects.toThrow();
		await expect(generatePresignedDownload(prodEnv, "clubs/c1/cycles/cy1/a.pdf")).rejects.toThrow();
		expect(await deletePdfObject(prodEnv, "clubs/c1/cycles/cy1/a.pdf")).toBe(false);
	});

	it("treats expired active cycles as eligible for purge and never marks purged when delete fails", async () => {
		const now = 1_700_000_000_000;
		const expiredActiveCycle: ReadingCycle = {
			id: "cy-active-expired",
			clubId: "c1",
			book: {
				id: "b1",
				title: "Book",
				authors: ["Author"],
				pageCount: 200,
				requiresManualPages: false,
				coverUrl: null,
				sourceProvider: "google_books",
			},
			startDate: now - 14 * 86400000,
			endDate: now - PURGE_DELAY_MS - 3600000,
			cadence: "weekly",
			status: "active",
			pdfKey: "clubs/c1/cycles/cy-active-expired/doc.pdf",
		};

		const evalRes = evaluateCyclePurgeStatus(expiredActiveCycle, now);
		expect(evalRes.eligible).toBe(true);
		expect(evalRes.isAborted).toBe(false);

		const failingDelete = vi.fn().mockResolvedValue(false);
		const { result, updatedCycle } = await purgeSingleCycle(
			{ AUTH_SECRET: "test" },
			expiredActiveCycle,
			{ now, deleteFn: failingDelete },
		);

		expect(result.action).toBe("failed");
		expect(result.deletedFromStorage).toBe(false);
		expect(updatedCycle.status).not.toBe("purged");
		expect(updatedCycle.pdfKey).toBe(expiredActiveCycle.pdfKey);
	});
});

describe("CSV Formula Injection & Book Search Hardening", () => {
	it("neutralizes spreadsheet formula prefixes in CSV fields", () => {
		expect(escapeCsvField("=CMD|' /C calc'!A0")).toBe("\"'=CMD|' /C calc'!A0\"");
		expect(escapeCsvField("+1+1")).toBe('"\'+1+1"');
		expect(escapeCsvField("-2+3")).toBe('"\'-2+3"');
		expect(escapeCsvField("@SUM(1,2)")).toBe('"\'@SUM(1,2)"');
		expect(escapeCsvField("\t=1+1")).toBe('"\'\t=1+1"');
	});

	it("strips unsafe non-http(s) URL schemes from Google Books results", async () => {
		const mockFetch = vi.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				items: [
					{
						id: "xss-book",
						volumeInfo: {
							title: "Injected Book",
							authors: ["Author"],
							pageCount: 100,
							imageLinks: { thumbnail: "javascript:alert(1)" },
							infoLink: "javascript:alert(2)",
						},
						saleInfo: {
							buyLink: "data:text/html,<script>alert(3)</script>",
						},
					},
				],
			}),
		});

		const results = await fetchGoogleBooks(
			"injected",
			undefined,
			mockFetch as unknown as typeof fetch,
		);
		expect(results).toHaveLength(1);
		expect(results[0].coverUrl).toBeNull();
		expect(results[0].infoUrl).toBeUndefined();
		expect(results[0].buyUrl).toBeUndefined();
	});

	it("rejects excessively long book search queries", async () => {
		const longQuery = "a".repeat(250);
		const res = await bookSearchGet({
			url: new URL(`http://localhost/api/books/search?q=${longQuery}`),
			fetch: vi.fn(),
		} as unknown as RequestEvent);
		expect(res.status).toBe(400);
	});
});
