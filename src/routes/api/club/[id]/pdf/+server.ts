import { USER_TYPE_PDF_UPLOADER } from "$lib/constants/auth";
import { isClubScopedPdfKey, requireClubMember } from "$lib/server/club-auth";
import { getDb } from "$lib/server/db/index";
import { readingCycles } from "$lib/server/db/schema";
import {
	generatePresignedDownload,
	generatePresignedUpload,
	validatePdfUploadMetadata,
} from "$lib/server/storage";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

export interface PdfUploadRequestBody {
	cycleId: string;
	contentType: string;
	fileSize: number;
	fileName?: string;
}

interface UploadValidationError {
	error: string;
	status: number;
}

async function validateUploadTarget(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	body: PdfUploadRequestBody,
	userType: number,
): Promise<UploadValidationError | null> {
	if (userType !== USER_TYPE_PDF_UPLOADER) {
		return {
			error: "Only authorized uploaders (user type 5) can upload PDFs",
			status: 403,
		};
	}

	if (!body.cycleId || typeof body.cycleId !== "string") {
		return { error: "Cycle ID is required", status: 400 };
	}

	const cycles = await db
		.select()
		.from(readingCycles)
		.where(and(eq(readingCycles.id, body.cycleId), eq(readingCycles.clubId, clubId)))
		.limit(1);

	if (cycles.length === 0) {
		return { error: "Reading cycle not found", status: 404 };
	}

	const cycle = cycles[0];
	if (cycle.status !== "active") {
		return {
			error: "Cannot upload PDF: reading cycle is completed or purged",
			status: 400,
		};
	}

	if (cycle.pdfKey) {
		return {
			error: "An active PDF document is already attached to this reading cycle",
			status: 400,
		};
	}

	const validation = validatePdfUploadMetadata(body.contentType, body.fileSize);
	if (!validation.valid) {
		return { error: validation.error || "Invalid PDF metadata", status: 400 };
	}

	return null;
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json(
			{ success: false, error: "Authentication required to upload club files" },
			{ status: 401 },
		);
	}

	let body: PdfUploadRequestBody;
	try {
		body = await request.json();
	} catch {
		return json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	const validationError = await validateUploadTarget(db, clubId, body, user.userType);
	if (validationError) {
		return json(
			{ success: false, error: validationError.error },
			{ status: validationError.status },
		);
	}

	try {
		const result = await generatePresignedUpload(locals.env, {
			clubId,
			cycleId: body.cycleId,
			contentType: body.contentType,
			fileSize: body.fileSize,
			fileName: body.fileName,
		});

		return json({
			success: true,
			uploadUrl: result.uploadUrl,
			fileKey: result.fileKey,
			expiresIn: result.expiresIn,
			bucketName: result.bucketName,
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : "Failed to generate presigned upload URL";
		return json({ success: false, error: message }, { status: 500 });
	}
};

export const GET: RequestHandler = async ({ params, url, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	const fileKey = url.searchParams.get("fileKey");

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json(
			{ success: false, error: "Authentication required to read club files" },
			{ status: 401 },
		);
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	if (!fileKey) {
		return json({ success: false, error: "File key is required" }, { status: 400 });
	}

	if (!isClubScopedPdfKey(clubId, fileKey)) {
		return json({ success: false, error: "Access denied for requested file" }, { status: 403 });
	}

	const matchingCycle = await db
		.select({ id: readingCycles.id })
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.pdfKey, fileKey)))
		.limit(1);

	if (matchingCycle.length === 0) {
		return json({ success: false, error: "Access denied for requested file" }, { status: 403 });
	}

	try {
		const result = await generatePresignedDownload(locals.env, fileKey);
		return json({
			success: true,
			downloadUrl: result.downloadUrl,
			expiresIn: result.expiresIn,
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : "Failed to generate download URL";
		return json({ success: false, error: message }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json(
			{ success: false, error: "Authentication required to delete club files" },
			{ status: 401 },
		);
	}

	let body: { fileKey?: string } = {};
	try {
		body = await request.json();
	} catch {
		body = {};
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	if (access.role !== "admin" && user.userType !== USER_TYPE_PDF_UPLOADER) {
		return json(
			{ success: false, error: "Only club administrators or authorized uploaders can delete PDFs" },
			{ status: 403 },
		);
	}

	if (!body.fileKey || !isClubScopedPdfKey(clubId, body.fileKey)) {
		return json({ success: false, error: "Valid club file key is required" }, { status: 403 });
	}

	const matchingCycle = await db
		.select({ id: readingCycles.id })
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.pdfKey, body.fileKey)))
		.limit(1);

	if (matchingCycle.length === 0) {
		return json({ success: false, error: "File not found in this club" }, { status: 404 });
	}

	return json({
		success: true,
		message: "PDF removed successfully",
	});
};
