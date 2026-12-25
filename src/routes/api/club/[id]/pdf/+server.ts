import { USER_TYPE_PDF_UPLOADER } from "#lib/constants/auth.ts";
import { isClubScopedPdfKey, requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { readingCycles } from "#lib/server/db/schema.ts";
import {
	deletePdfObject,
	generatePresignedDownload,
	generatePresignedUpload,
	validatePdfUploadMetadata,
} from "#lib/server/storage.ts";
import { parseJsonObjectBody, readFiniteNumber, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";

interface UploadValidationError {
	error: string;
	status: number;
}

async function validateUploadTarget(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	cycleId: string | undefined,
	contentType: string,
	fileSize: number,
	userType: number,
): Promise<UploadValidationError | null> {
	if (userType !== USER_TYPE_PDF_UPLOADER) {
		return {
			error: "Only authorized uploaders (user type 5) can upload PDFs",
			status: 403,
		};
	}

	if (!cycleId) {
		return { error: "Cycle ID is required", status: 400 };
	}

	const cycles = await db
		.select()
		.from(readingCycles)
		.where(and(eq(readingCycles.id, cycleId), eq(readingCycles.clubId, clubId)))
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

	const validation = validatePdfUploadMetadata(contentType, fileSize);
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

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) {
		return json({ success: false, error: parsed.error }, { status: 400 });
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	const cycleId = readString(parsed.data.cycleId)?.trim();
	const contentType = readString(parsed.data.contentType) ?? "";
	const fileSize = readFiniteNumber(parsed.data.fileSize) ?? Number.NaN;
	const fileName = readString(parsed.data.fileName);

	const validationError = await validateUploadTarget(
		db,
		clubId,
		cycleId,
		contentType,
		fileSize,
		user.userType,
	);
	if (validationError) {
		return json(
			{ success: false, error: validationError.error },
			{ status: validationError.status },
		);
	}

	try {
		const result = await generatePresignedUpload(locals.env, {
			clubId,
			cycleId: cycleId as string,
			contentType,
			fileSize,
			fileName,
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

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;

	if (!clubId) {
		return json({ success: false, error: "Club ID is required" }, { status: 400 });
	}

	if (!user) {
		return json({ success: false, error: "Authentication required" }, { status: 401 });
	}

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) {
		return json({ success: false, error: parsed.error }, { status: 400 });
	}

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) {
		return json({ success: false, error: access.error }, { status: access.status });
	}

	if (user.userType !== USER_TYPE_PDF_UPLOADER) {
		return json(
			{ success: false, error: "Only authorized uploaders (user type 5) can confirm PDF uploads" },
			{ status: 403 },
		);
	}

	const cycleId = readString(parsed.data.cycleId)?.trim();
	const fileKey = readString(parsed.data.fileKey)?.trim();
	if (!cycleId || !fileKey || !isClubScopedPdfKey(clubId, fileKey)) {
		return json(
			{ success: false, error: "Valid cycleId and club fileKey are required" },
			{ status: 400 },
		);
	}

	const sanitizedCycle = cycleId.replace(/[^a-zA-Z0-9_-]/g, "");
	const sanitizedClub = clubId.replace(/[^a-zA-Z0-9_-]/g, "");
	if (!fileKey.startsWith(`clubs/${sanitizedClub}/cycles/${sanitizedCycle}/`)) {
		return json(
			{ success: false, error: "File key does not match target reading cycle" },
			{ status: 403 },
		);
	}

	const cycles = await db
		.select()
		.from(readingCycles)
		.where(and(eq(readingCycles.id, cycleId), eq(readingCycles.clubId, clubId)))
		.limit(1);

	if (cycles.length === 0) {
		return json({ success: false, error: "Reading cycle not found" }, { status: 404 });
	}

	if (cycles[0].status !== "active") {
		return json(
			{ success: false, error: "Cannot attach PDF to completed or purged reading cycle" },
			{ status: 400 },
		);
	}

	if (cycles[0].pdfKey) {
		return json(
			{ success: false, error: "An active PDF document is already attached to this reading cycle" },
			{ status: 400 },
		);
	}

	await db
		.update(readingCycles)
		.set({ pdfKey: fileKey })
		.where(and(eq(readingCycles.id, cycleId), eq(readingCycles.clubId, clubId)));

	return json({
		success: true,
		cycleId,
		pdfKey: fileKey,
	});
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

	const parsed = await parseJsonObjectBody(request);
	const fileKey = parsed.ok ? readString(parsed.data.fileKey)?.trim() : undefined;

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

	if (!fileKey || !isClubScopedPdfKey(clubId, fileKey)) {
		return json({ success: false, error: "Valid club file key is required" }, { status: 403 });
	}

	const matchingCycle = await db
		.select({ id: readingCycles.id })
		.from(readingCycles)
		.where(and(eq(readingCycles.clubId, clubId), eq(readingCycles.pdfKey, fileKey)))
		.limit(1);

	if (matchingCycle.length === 0) {
		return json({ success: false, error: "File not found in this club" }, { status: 404 });
	}

	const deleted = await deletePdfObject(locals.env, fileKey);
	if (!deleted) {
		return json(
			{ success: false, error: "Failed to delete PDF from object storage" },
			{ status: 502 },
		);
	}

	await db
		.update(readingCycles)
		.set({ pdfKey: null })
		.where(and(eq(readingCycles.id, matchingCycle[0].id), eq(readingCycles.clubId, clubId)));

	return json({
		success: true,
		message: "PDF removed successfully",
	});
};
