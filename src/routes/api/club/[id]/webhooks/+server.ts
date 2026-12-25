import { requireClubAdmin } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { clubWebhooks } from "#lib/server/db/schema.ts";
import { parseJsonObjectBody, readString } from "#lib/server/validation.ts";
import {
	WEBHOOK_PROVIDERS,
	type WebhookProvider,
	dispatchClubWebhooks,
	maskWebhookUrl,
	validateWebhookUrl,
} from "#lib/server/webhooks.ts";
import { type RequestHandler, json } from "@sveltejs/kit";
import { and, desc, eq } from "drizzle-orm";

const MAX_WEBHOOKS_PER_CLUB = 5;

export const GET: RequestHandler = async ({ params, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const db = await getDb();
	const access = await requireClubAdmin(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const hooks = await db
		.select()
		.from(clubWebhooks)
		.where(eq(clubWebhooks.clubId, clubId))
		.orderBy(desc(clubWebhooks.createdAt));

	return json({
		success: true,
		webhooks: hooks.map((h) => ({
			id: h.id,
			provider: h.provider,
			maskedUrl: maskWebhookUrl(h.url),
			enabled: h.enabled,
			createdAt: h.createdAt,
		})),
	});
};

export const POST: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) return json({ success: false, error: parsed.error }, { status: 400 });

	const db = await getDb();
	const access = await requireClubAdmin(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	if (readString(parsed.data.action) === "test") {
		const delivered = await dispatchClubWebhooks(db, clubId, {
			type: "test_ping",
			clubName: access.club.name,
			title: "Webhook Connection Test",
			message: `Connected to ${access.club.name} on The Book Club.`,
		});
		return json({ success: true, delivered });
	}

	const providerRaw = readString(parsed.data.provider)?.trim() ?? "generic";
	if (!WEBHOOK_PROVIDERS.includes(providerRaw as WebhookProvider)) {
		return json({ success: false, error: "Invalid webhook provider" }, { status: 400 });
	}

	const urlCheck = validateWebhookUrl(readString(parsed.data.url) ?? "");
	if (!urlCheck.valid || !urlCheck.url) {
		return json(
			{ success: false, error: urlCheck.error || "Invalid webhook URL" },
			{ status: 400 },
		);
	}

	const existing = await db
		.select({ id: clubWebhooks.id })
		.from(clubWebhooks)
		.where(eq(clubWebhooks.clubId, clubId));

	if (existing.length >= MAX_WEBHOOKS_PER_CLUB) {
		return json(
			{ success: false, error: `Maximum ${MAX_WEBHOOKS_PER_CLUB} webhooks per club` },
			{ status: 400 },
		);
	}

	const record = {
		id: `wh-${crypto.randomUUID()}`,
		clubId,
		provider: providerRaw,
		url: urlCheck.url,
		enabled: true,
		createdBy: user.id,
		createdAt: Date.now(),
	};

	await db.insert(clubWebhooks).values(record);

	return json(
		{
			success: true,
			webhook: {
				id: record.id,
				provider: record.provider,
				maskedUrl: maskWebhookUrl(record.url),
				enabled: record.enabled,
				createdAt: record.createdAt,
			},
		},
		{ status: 201 },
	);
};

export const DELETE: RequestHandler = async ({ params, request, locals }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return json({ success: false, error: "Missing club ID" }, { status: 400 });
	if (!user) return json({ success: false, error: "Unauthorized" }, { status: 401 });

	const parsed = await parseJsonObjectBody(request);
	if (!parsed.ok) return json({ success: false, error: parsed.error }, { status: 400 });

	const db = await getDb();
	const access = await requireClubAdmin(db, clubId, user.id);
	if (!access.ok) return json({ success: false, error: access.error }, { status: access.status });

	const webhookId = readString(parsed.data.webhookId)?.trim();
	if (!webhookId) return json({ success: false, error: "Missing webhookId" }, { status: 400 });

	await db
		.delete(clubWebhooks)
		.where(and(eq(clubWebhooks.id, webhookId), eq(clubWebhooks.clubId, clubId)));

	return json({ success: true, deletedId: webhookId });
};
