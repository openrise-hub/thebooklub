import * as env from "$app/env/private";
import { AUTH_COOKIE_NAME } from "#lib/constants/auth.ts";
import {
	type UserSession,
	extractSessionToken,
	isProtectedRoute,
	verifySessionToken,
} from "#lib/server/auth.ts";
import { resolveClerkUser } from "#lib/server/clerk.ts";
import { getDb } from "#lib/server/db/index.ts";
import { users } from "#lib/server/db/schema.ts";
import { validateEnv } from "#lib/server/env.ts";
import { resolveLocaleFromRequest, transformHtmlLang } from "#lib/server/i18n.ts";
import { type RequestEvent, redirect } from "@sveltejs/kit";
import type { Handle } from "@sveltejs/kit/hooks";
import { eq } from "drizzle-orm";

const CONTENT_SECURITY_POLICY = [
	"default-src 'self'",
	"script-src 'self' 'unsafe-inline' https://*.clerk.accounts.dev https://*.clerk.com",
	"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
	"img-src 'self' data: blob: https://books.google.com https://covers.openlibrary.org https://www.gravatar.com https://gravatar.com https://img.clerk.com https://images.clerk.dev",
	"font-src 'self' data: https://fonts.gstatic.com",
	"connect-src 'self' https://*.r2.cloudflarestorage.com https://*.clerk.accounts.dev https://*.clerk.com https://clerk-telemetry.com",
	"worker-src 'self' blob:",
	"frame-ancestors 'none'",
	"object-src 'none'",
	"base-uri 'self'",
	"form-action 'self'",
].join("; ");

function applySecurityHeaders(response: Response, protocol: string): Response {
	const headers = new Headers(response.headers);
	headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
	headers.set("X-Content-Type-Options", "nosniff");
	headers.set("X-Frame-Options", "DENY");
	headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
	headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
	if (protocol === "https:") {
		headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
	}
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}

function handleAccessGuard(event: RequestEvent, user: UserSession | null): Response | null {
	const pathname = event.url.pathname;
	if (!isProtectedRoute(pathname)) return null;

	if (!user) {
		if (pathname.startsWith("/api/")) {
			return new Response(JSON.stringify({ error: "Unauthorized" }), {
				status: 401,
				headers: { "Content-Type": "application/json" },
			});
		}
		throw redirect(303, `/?redirect=${encodeURIComponent(pathname)}`);
	}

	if (!user.isEmailVerified) {
		if (pathname.startsWith("/api/")) {
			return new Response(JSON.stringify({ error: "Email verification required" }), {
				status: 403,
				headers: { "Content-Type": "application/json" },
			});
		}
		throw redirect(303, "/?unverified=true");
	}

	return null;
}

async function authenticateRequest(
	event: RequestEvent,
	serverEnv: ReturnType<typeof validateEnv>,
): Promise<UserSession | null> {
	if (serverEnv.AUTH_PROVIDER === "clerk") {
		return resolveClerkUser(event.request, serverEnv);
	}

	const token = extractSessionToken(event);
	if (!token) return null;

	const session = await verifySessionToken(token, serverEnv.AUTH_SECRET);
	if (!session) return null;

	const db = await getDb();
	const existing = await db.select().from(users).where(eq(users.id, session.id)).limit(1);
	if (existing.length === 0) {
		event.cookies.delete(AUTH_COOKIE_NAME, { path: "/" });
		return null;
	}

	const record = existing[0];
	return {
		id: record.id,
		email: record.email,
		username: record.username,
		userType: record.userType,
		isEmailVerified: Boolean(record.isEmailVerified),
		avatarUrl: record.avatarUrl,
		createdAt: session.createdAt,
	};
}

export const handle: Handle = async ({ event, resolve }) => {
	const serverEnv = validateEnv(env);
	const user = await authenticateRequest(event, serverEnv);
	const locale = resolveLocaleFromRequest(event);

	event.locals.user = user;
	event.locals.env = serverEnv;
	event.locals.locale = locale;

	const guardResponse = handleAccessGuard(event, user);
	if (guardResponse) {
		return applySecurityHeaders(guardResponse, event.url.protocol);
	}

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => transformHtmlLang(html, locale),
	});
	return applySecurityHeaders(response, event.url.protocol);
};
