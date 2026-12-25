import type { getDb } from "#lib/server/db/index.ts";
import { clubWebhooks } from "#lib/server/db/schema.ts";
import { and, eq } from "drizzle-orm";

export const WEBHOOK_PROVIDERS = ["discord", "slack", "telegram", "generic"] as const;
export type WebhookProvider = (typeof WEBHOOK_PROVIDERS)[number];

export interface ClubWebhookEvent {
	type: "cycle_started" | "selection_launched" | "checkpoint_added" | "test_ping";
	clubName: string;
	title: string;
	message: string;
}

const PRIVATE_IPV4_PREFIXES = ["10.", "127.", "169.254.", "192.168.", "0."];

function isPrivateIpv4(host: string): boolean {
	if (PRIVATE_IPV4_PREFIXES.some((prefix) => host.startsWith(prefix))) {
		return true;
	}
	const match = /^172\.(\d{1,3})\./.exec(host);
	if (match) {
		const secondOctet = Number.parseInt(match[1], 10);
		if (secondOctet >= 16 && secondOctet <= 31) return true;
	}
	return false;
}

function isBlockedHostname(hostname: string): boolean {
	const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
	if (!host || host === "localhost" || host === "::1" || host === "0.0.0.0") {
		return true;
	}
	if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
		return true;
	}
	if (
		host.startsWith("fc") ||
		host.startsWith("fd") ||
		host.startsWith("fe80:") ||
		host.includes("::ffff:")
	) {
		return true;
	}
	return isPrivateIpv4(host);
}

export function validateWebhookUrl(rawUrl: string): {
	valid: boolean;
	url?: string;
	error?: string;
} {
	const trimmed = rawUrl.trim();
	if (!trimmed || trimmed.length > 500) {
		return { valid: false, error: "Webhook URL must be between 1 and 500 characters" };
	}

	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		return { valid: false, error: "Invalid webhook URL format" };
	}

	if (parsed.protocol !== "https:") {
		return { valid: false, error: "Webhook URL must use HTTPS" };
	}

	if (parsed.username || parsed.password) {
		return { valid: false, error: "Webhook URL must not embed credentials" };
	}

	if (isBlockedHostname(parsed.hostname)) {
		return { valid: false, error: "Webhook URL cannot target local or private network hosts" };
	}

	return { valid: true, url: parsed.toString() };
}

export function maskWebhookUrl(rawUrl: string): string {
	try {
		const parsed = new URL(rawUrl);
		const tail = parsed.pathname.length > 10 ? `...${parsed.pathname.slice(-6)}` : parsed.pathname;
		return `${parsed.origin}${tail}`;
	} catch {
		return "https://***";
	}
}

export function formatWebhookPayload(
	provider: WebhookProvider,
	event: ClubWebhookEvent,
): Record<string, unknown> {
	const headline = `[${event.clubName}] ${event.title}`;

	if (provider === "discord") {
		return {
			content: headline,
			embeds: [
				{
					title: event.title,
					description: event.message,
					color: 0x46178f,
				},
			],
		};
	}

	if (provider === "slack") {
		return {
			text: `${headline}: ${event.message}`,
		};
	}

	if (provider === "telegram") {
		return {
			text: `${headline}\n${event.message}`,
		};
	}

	return {
		event: event.type,
		clubName: event.clubName,
		title: event.title,
		message: event.message,
		timestamp: new Date().toISOString(),
	};
}

export async function dispatchClubWebhooks(
	db: Awaited<ReturnType<typeof getDb>>,
	clubId: string,
	event: ClubWebhookEvent,
	customFetch: typeof fetch = fetch,
): Promise<number> {
	const hooks = await db
		.select()
		.from(clubWebhooks)
		.where(and(eq(clubWebhooks.clubId, clubId), eq(clubWebhooks.enabled, true)));

	let delivered = 0;
	for (const hook of hooks) {
		const check = validateWebhookUrl(hook.url);
		if (!check.valid || !check.url) continue;

		const provider = WEBHOOK_PROVIDERS.includes(hook.provider as WebhookProvider)
			? (hook.provider as WebhookProvider)
			: "generic";
		try {
			const res = await customFetch(check.url, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(formatWebhookPayload(provider, event)),
				signal: AbortSignal.timeout(4000),
			});
			if (res.ok) delivered++;
		} catch {}
	}
	return delivered;
}
