import type { RequestEvent } from "@sveltejs/kit";
import type { ResolveOptions } from "@sveltejs/kit/hooks";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COOKIE_NAME } from "./lib/constants/auth";
import { LOCALE_COOKIE_NAME } from "./lib/constants/i18n";
import { createSessionToken } from "./lib/server/auth";

const { mockEnv } = vi.hoisted(() => ({
	mockEnv: {
		AUTH_SECRET: "test-auth-secret-key-32-characters-minimum",
		AUTH_PROVIDER: "local",
		NODE_ENV: "test",
		VERCEL: undefined,
		CF_PAGES: undefined,
		CLERK_SECRET_KEY: undefined,
		CLERK_PUBLISHABLE_KEY: undefined,
		PUBLIC_CLERK_PUBLISHABLE_KEY: undefined,
		DATABASE_URL: "libsql://test.turso.io",
		DATABASE_AUTH_TOKEN: "test-token",
		R2_ACCOUNT_ID: "test-account",
		R2_ACCESS_KEY_ID: "test-key",
		R2_SECRET_ACCESS_KEY: "test-secret",
		R2_BUCKET_NAME: "test-bucket",
		R2_ENDPOINT: undefined,
		R2_PUBLIC_URL: undefined,
		CRON_SECRET: undefined,
		GOOGLE_BOOKS_API_KEY: undefined,
		GEMINI_API_KEY: undefined,
		GEMINI_MODEL: undefined,
	} as Record<string, string | undefined>,
}));

vi.mock("$app/env/private", () => mockEnv);

vi.mock("#lib/server/clerk.ts", () => ({
	resolveClerkUser: vi.fn(async () => null),
}));

import { handle } from "./hooks.server";

function createMockEvent(options: {
	pathname?: string;
	cookieLocale?: string;
	sessionCookie?: string;
	acceptLanguage?: string;
}): RequestEvent {
	const pathname = options.pathname ?? "/";
	const cookiesMap = new Map<string, string>();
	if (options.cookieLocale) {
		cookiesMap.set(LOCALE_COOKIE_NAME, options.cookieLocale);
	}
	if (options.sessionCookie) {
		cookiesMap.set(AUTH_COOKIE_NAME, options.sessionCookie);
	}

	const headers = new Headers();
	if (options.acceptLanguage) {
		headers.set("accept-language", options.acceptLanguage);
	}

	const request = new Request(`http://localhost${pathname}`, { headers });

	return {
		request,
		url: new URL(`http://localhost${pathname}`),
		cookies: {
			get: (name: string) => cookiesMap.get(name),
		},
		locals: {},
	} as unknown as RequestEvent;
}

describe("hooks.server handle pipeline", () => {
	beforeEach(() => {
		mockEnv.AUTH_PROVIDER = "local";
		mockEnv.CLERK_SECRET_KEY = undefined;
	});

	it("detects locale from cookie and attaches to event.locals", async () => {
		const event = createMockEvent({ cookieLocale: "es" });
		let transformedHtml = "";

		const mockResolve = vi.fn(async (_event: RequestEvent, opts?: ResolveOptions) => {
			if (opts?.transformPageChunk) {
				const result = await opts.transformPageChunk({
					html: '<!doctype html><html lang="%lang%"><head></head></html>',
					done: true,
				});
				transformedHtml = result ?? "";
			}
			return new Response("OK");
		});

		await handle({ event, resolve: mockResolve });

		expect(event.locals.locale).toBe("es");
		expect(transformedHtml).toBe('<!doctype html><html lang="es"><head></head></html>');
	});

	it("detects locale from Accept-Language header when cookie is absent", async () => {
		const event = createMockEvent({ acceptLanguage: "es-MX,es;q=0.9,en;q=0.8" });
		let transformedHtml = "";

		const mockResolve = vi.fn(async (_event: RequestEvent, opts?: ResolveOptions) => {
			if (opts?.transformPageChunk) {
				const result = await opts.transformPageChunk({
					html: '<!doctype html><html lang="%lang%"><head></head></html>',
					done: true,
				});
				transformedHtml = result ?? "";
			}
			return new Response("OK");
		});

		await handle({ event, resolve: mockResolve });

		expect(event.locals.locale).toBe("es");
		expect(transformedHtml).toBe('<!doctype html><html lang="es"><head></head></html>');
	});

	it("falls back to default locale en when no cookie or header is present", async () => {
		const event = createMockEvent({});
		let transformedHtml = "";

		const mockResolve = vi.fn(async (_event: RequestEvent, opts?: ResolveOptions) => {
			if (opts?.transformPageChunk) {
				const result = await opts.transformPageChunk({
					html: '<!doctype html><html lang="%lang%"><head></head></html>',
					done: true,
				});
				transformedHtml = result ?? "";
			}
			return new Response("OK");
		});

		await handle({ event, resolve: mockResolve });

		expect(event.locals.locale).toBe("en");
		expect(transformedHtml).toBe('<!doctype html><html lang="en"><head></head></html>');
	});

	it("does not fall back to local HMAC cookie when AUTH_PROVIDER is clerk", async () => {
		mockEnv.AUTH_PROVIDER = "clerk";
		mockEnv.CLERK_SECRET_KEY = "sk_test_123";

		const localToken = await createSessionToken(
			{
				id: "local-user-1",
				email: "local@example.com",
				username: "LocalUser",
				userType: 2,
				isEmailVerified: true,
				avatarUrl: "https://gravatar.com/avatar/local",
				createdAt: Math.floor(Date.now() / 1000),
			},
			mockEnv.AUTH_SECRET as string,
		);

		const event = createMockEvent({
			pathname: "/api/club/some-club/discussions",
			sessionCookie: localToken,
		});
		const mockResolve = vi.fn(async () => new Response("OK"));

		const response = await handle({ event, resolve: mockResolve });
		expect(response.status).toBe(401);
		expect(event.locals.user).toBeNull();
		expect(response.headers.get("x-content-type-options")).toBe("nosniff");
	});
});
