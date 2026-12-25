import { USER_TYPE_DEFAULT, USER_TYPE_PDF_UPLOADER } from "#lib/constants/auth.ts";
import { MAX_PDF_SIZE_BYTES } from "#lib/constants/storage.ts";
import type { UserSession } from "#lib/server/auth.ts";
import {
	seedTestClub,
	seedTestCycle,
	seedTestMember,
	seedTestUser,
} from "#lib/server/test-fixtures.ts";
import type { RequestEvent } from "@sveltejs/kit";
import { beforeAll, describe, expect, it } from "vitest";
import { DELETE, GET, POST } from "./+server";

function createMockPdfEvent(options: {
	clubId: string;
	user: UserSession | null;
	body?: Record<string, unknown>;
	searchParams?: Record<string, string>;
}): RequestEvent {
	const { clubId, user, body, searchParams } = options;
	const url = new URL(`http://localhost/api/club/${clubId}/pdf`);
	if (searchParams) {
		for (const [key, value] of Object.entries(searchParams)) {
			url.searchParams.set(key, value);
		}
	}

	return {
		params: { id: clubId },
		locals: {
			user,
			env: {
				AUTH_SECRET: "test-secret",
			},
		},
		url,
		request: {
			json: async () => body ?? {},
		},
	} as unknown as RequestEvent;
}

const pdfClubId = "pdf-club-4821";
const existingPdfKey = `clubs/${pdfClubId}/cycles/cycle-with-pdf/existing.pdf`;

const authorizedUploader: UserSession = {
	id: "pdf-user-admin",
	email: "pdf-admin@example.com",
	username: "club_admin",
	userType: USER_TYPE_PDF_UPLOADER,
	isEmailVerified: true,
	avatarUrl: "https://gravatar.com/avatar/admin",
	createdAt: 1000,
};

const regularMember: UserSession = {
	id: "pdf-user-member",
	email: "pdf-member@example.com",
	username: "club_member",
	userType: USER_TYPE_DEFAULT,
	isEmailVerified: true,
	avatarUrl: "https://gravatar.com/avatar/member",
	createdAt: 2000,
};

beforeAll(async () => {
	await seedTestUser(authorizedUploader);
	await seedTestUser(regularMember);
	await seedTestClub({
		clubId: pdfClubId,
		inviteCode: "PDFS-4821",
		createdBy: authorizedUploader.id,
	});
	await seedTestMember({ clubId: pdfClubId, userId: authorizedUploader.id, role: "admin" });
	await seedTestMember({ clubId: pdfClubId, userId: regularMember.id, role: "member" });
	await seedTestCycle({
		id: "cycle-active-1",
		clubId: pdfClubId,
		status: "active",
		pdfKey: null,
	});
	await seedTestCycle({
		id: "cycle-completed-1",
		clubId: pdfClubId,
		status: "completed",
		pdfKey: null,
	});
	await seedTestCycle({
		id: "cycle-with-pdf",
		clubId: pdfClubId,
		status: "active",
		pdfKey: existingPdfKey,
	});
});

describe("PDF Upload Endpoint Guards (POST /api/club/[id]/pdf)", () => {
	it("rejects unauthenticated upload requests with 401", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: null,
			body: {
				cycleId: "cycle-active-1",
				contentType: "application/pdf",
				fileSize: 1024 * 1024,
			},
		});

		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(401);
		expect(data.success).toBe(false);
		expect(data.error).toContain("Authentication required");
	});

	it("rejects non-uploader users (user type != 5) with 403 Forbidden", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: regularMember,
			body: {
				cycleId: "cycle-active-1",
				contentType: "application/pdf",
				fileSize: 1024 * 1024,
			},
		});

		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(403);
		expect(data.success).toBe(false);
		expect(data.error).toContain("Only authorized uploaders");
	});

	it("rejects upload when cycle is already completed", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: authorizedUploader,
			body: {
				cycleId: "cycle-completed-1",
				contentType: "application/pdf",
				fileSize: 1024 * 1024,
			},
		});

		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toContain("completed or purged");
	});

	it("rejects upload when an active PDF already exists on the cycle", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: authorizedUploader,
			body: {
				cycleId: "cycle-with-pdf",
				contentType: "application/pdf",
				fileSize: 1024 * 1024,
			},
		});

		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toContain("already attached");
	});

	it("rejects upload with non-PDF MIME type", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: authorizedUploader,
			body: {
				cycleId: "cycle-active-1",
				contentType: "application/zip",
				fileSize: 1024 * 1024,
			},
		});

		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toContain("Only PDF documents");
	});

	it("rejects upload exceeding 25 MB size limit", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: authorizedUploader,
			body: {
				cycleId: "cycle-active-1",
				contentType: "application/pdf",
				fileSize: MAX_PDF_SIZE_BYTES + 1024,
			},
		});

		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(400);
		expect(data.success).toBe(false);
		expect(data.error).toContain("exceeds the maximum allowed limit");
	});

	it("returns presigned upload URL and storage key on valid admin request", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: authorizedUploader,
			body: {
				cycleId: "cycle-active-1",
				contentType: "application/pdf",
				fileSize: 15 * 1024 * 1024,
			},
		});

		const response = await POST(event);
		const data = await response.json();

		expect(response.status).toBe(200);
		expect(data.success).toBe(true);
		expect(data.uploadUrl).toBeDefined();
		expect(data.fileKey).toMatch(/^clubs\/pdf-club-4821\/cycles\/cycle-active-1\/[a-f0-9-]+\.pdf$/);
		expect(data.expiresIn).toBe(900);
	});
});

describe("PDF Download Endpoint (GET /api/club/[id]/pdf)", () => {
	it("rejects unauthenticated download requests", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: null,
			searchParams: { fileKey: existingPdfKey },
		});

		const response = await GET(event);
		expect(response.status).toBe(401);
	});

	it("returns 400 when fileKey is missing", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: regularMember,
		});

		const response = await GET(event);
		expect(response.status).toBe(400);
	});

	it("returns presigned download URL on valid member request", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: regularMember,
			searchParams: { fileKey: existingPdfKey },
		});

		const response = await GET(event);
		const data = await response.json();

		expect(response.status).toBe(200);
		expect(data.success).toBe(true);
		expect(data.downloadUrl).toBeDefined();
	});
});

describe("PDF Deletion Endpoint (DELETE /api/club/[id]/pdf)", () => {
	it("rejects unauthenticated deletion", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: null,
		});

		const response = await DELETE(event);
		expect(response.status).toBe(401);
	});

	it("rejects non-admin member deletion with 403", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: regularMember,
			body: { fileKey: existingPdfKey },
		});

		const response = await DELETE(event);
		expect(response.status).toBe(403);
	});

	it("allows admin to remove PDF", async () => {
		const event = createMockPdfEvent({
			clubId: pdfClubId,
			user: authorizedUploader,
			body: { fileKey: existingPdfKey },
		});

		const response = await DELETE(event);
		const data = await response.json();

		expect(response.status).toBe(200);
		expect(data.success).toBe(true);
	});
});
