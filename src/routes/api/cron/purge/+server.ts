import { getDb } from "#lib/server/db/index.ts";
import { readingCycles } from "#lib/server/db/schema.ts";
import type { ServerEnv } from "#lib/server/env.ts";
import { validateEnv } from "#lib/server/env.ts";
import { safeParseStringArray } from "#lib/server/json.ts";
import { runPurgeProtocol } from "#lib/server/purge.ts";
import { constantTimeEqualStrings } from "#lib/server/timing-safe.ts";
import type { ReadingCycle } from "#lib/types/cycle.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { eq, isNotNull } from "drizzle-orm";

function isAuthorizedCron(request: Request, cronSecret?: string): boolean {
	if (!cronSecret || cronSecret.trim().length === 0) {
		return false;
	}

	const customHeader = request.headers.get("x-cron-secret");
	if (customHeader && constantTimeEqualStrings(customHeader, cronSecret)) {
		return true;
	}

	const authHeader = request.headers.get("authorization");
	if (authHeader) {
		const parts = authHeader.split(" ");
		if (
			parts.length === 2 &&
			parts[0].toLowerCase() === "bearer" &&
			constantTimeEqualStrings(parts[1], cronSecret)
		) {
			return true;
		}
	}

	return false;
}

async function executeCronPurge(env: ServerEnv) {
	const db = await getDb();
	const dbCycles = await db.select().from(readingCycles).where(isNotNull(readingCycles.pdfKey));

	const targetCycles: ReadingCycle[] = dbCycles.map((c) => ({
		id: c.id,
		clubId: c.clubId,
		book: {
			id: c.bookId,
			title: c.bookTitle,
			authors: safeParseStringArray(c.bookAuthors),
			description: c.bookDescription ?? undefined,
			pageCount: c.bookPageCount,
			requiresManualPages: false,
			coverUrl: c.bookCoverUrl ?? null,
			infoUrl: c.bookInfoUrl ?? undefined,
			buyUrl: c.bookBuyUrl ?? undefined,
			sourceProvider: (c.bookSourceProvider as "google_books" | "open_library") ?? "google_books",
		},
		startDate: c.startDate,
		endDate: c.endDate,
		cadence: c.cadence as "weekly" | "monthly" | "custom",
		status: c.status as "active" | "completed" | "purged",
		pdfKey: c.pdfKey,
	}));

	const report = await runPurgeProtocol(env, targetCycles);

	for (let i = 0; i < report.results.length; i++) {
		const res = report.results[i];
		const updated = report.updatedCycles[i];
		if (res.action === "purged" && res.deletedFromStorage) {
			await db
				.update(readingCycles)
				.set({ status: "purged", pdfKey: null })
				.where(eq(readingCycles.id, res.cycleId));
		} else if (updated && updated.status !== targetCycles[i].status) {
			await db
				.update(readingCycles)
				.set({ status: updated.status })
				.where(eq(readingCycles.id, res.cycleId));
		}
	}

	return report;
}

async function handleCronPurge(request: Request, localsEnv?: ServerEnv): Promise<Response> {
	const env = localsEnv ?? validateEnv({});

	if (!isAuthorizedCron(request, env.CRON_SECRET)) {
		return json({ success: false, error: "Unauthorized cron request" }, { status: 401 });
	}

	const report = await executeCronPurge(env);
	return json({
		success: true,
		...report,
	});
}

export const POST: RequestHandler = async ({ request, locals }) => {
	return handleCronPurge(request, locals.env);
};

export const GET: RequestHandler = async ({ request, locals }) => {
	return handleCronPurge(request, locals.env);
};
