import { requireClubAdmin } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubs } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readBoolean, readString } from "#lib/server/validation.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, eq, ne } from "drizzle-orm";

function sanitizeShowcaseSlug(input: string): string {
	return input
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9-]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 48);
}

function resolveShowcaseSlug(
	rawSlug: string | undefined,
	nextEnabled: boolean,
	club: { id: string; name: string; publicSlug: string | null },
): { ok: true; slug: string | null } | { ok: false; error: string } {
	let nextSlug = club.publicSlug;

	if (rawSlug !== undefined) {
		const cleaned = sanitizeShowcaseSlug(rawSlug);
		if (nextEnabled && cleaned.length < 3) {
			return {
				ok: false,
				error: "Public showcase slug must be at least 3 letters or numbers",
			};
		}
		nextSlug = cleaned || null;
	}

	if (nextEnabled && !nextSlug) {
		nextSlug = sanitizeShowcaseSlug(club.name) || `club-${club.id.slice(0, 8)}`;
	}

	return { ok: true, slug: nextSlug };
}

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) return json({ success: false, error: parsed.error }, { status: 400 });

	const db = await getDb();
	const access = await requireClubAdmin(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const nextEnabled = readBoolean(parsed.data.isPublicShowcase) ?? access.club.isPublicShowcase;
	const slugResult = resolveShowcaseSlug(
		readString(parsed.data.publicSlug),
		nextEnabled,
		access.club,
	);
	if (!slugResult.ok) return json({ success: false, error: slugResult.error }, { status: 400 });

	if (slugResult.slug) {
		const collision = await db
			.select({ id: clubs.id })
			.from(clubs)
			.where(and(eq(clubs.publicSlug, slugResult.slug), ne(clubs.id, access.club.id)))
			.limit(1);
		if (collision.length > 0) {
			return json(
				{ success: false, error: "That public showcase slug is already taken" },
				{ status: 409 },
			);
		}
	}

	await db
		.update(clubs)
		.set({ isPublicShowcase: nextEnabled, publicSlug: slugResult.slug })
		.where(eq(clubs.id, access.club.id));

	return json({
		success: true,
		isPublicShowcase: nextEnabled,
		publicSlug: slugResult.slug,
	});
};
