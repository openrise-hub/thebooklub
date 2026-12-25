import { MIN_AUTH_SECRET_LENGTH } from "#lib/constants/auth.ts";

export interface ServerEnv {
	AUTH_SECRET: string;
	AUTH_PROVIDER?: "clerk" | "local";
	NODE_ENV?: string;
	CLERK_SECRET_KEY?: string;
	CLERK_PUBLISHABLE_KEY?: string;
	DATABASE_URL?: string;
	DATABASE_AUTH_TOKEN?: string;
	R2_ACCOUNT_ID?: string;
	R2_ACCESS_KEY_ID?: string;
	R2_SECRET_ACCESS_KEY?: string;
	R2_BUCKET_NAME?: string;
	R2_ENDPOINT?: string;
	R2_PUBLIC_URL?: string;
	CRON_SECRET?: string;
	GOOGLE_BOOKS_API_KEY?: string;
	GEMINI_API_KEY?: string;
	GEMINI_MODEL?: string;
}

const DEV_FALLBACK_AUTH_SECRET = "dev-auth-secret-min-32-chars-bookclub-session";

export function isProductionEnv(env: Record<string, string | undefined>): boolean {
	return env.NODE_ENV === "production" || env.VERCEL === "1" || env.CF_PAGES === "1";
}

export function validateEnv(env: Record<string, string | undefined>): ServerEnv {
	const isProduction = isProductionEnv(env);
	const rawProvider = env.AUTH_PROVIDER;
	const authProvider: ServerEnv["AUTH_PROVIDER"] = rawProvider === "clerk" ? "clerk" : "local";

	const providedSecret = env.AUTH_SECRET?.trim() ?? "";

	if (isProduction) {
		if (authProvider === "clerk" && !env.CLERK_SECRET_KEY?.trim()) {
			throw new Error("CLERK_SECRET_KEY is required when AUTH_PROVIDER is clerk in production");
		}
		if (authProvider !== "clerk" && providedSecret.length < MIN_AUTH_SECRET_LENGTH) {
			throw new Error(
				`AUTH_SECRET must be at least ${MIN_AUTH_SECRET_LENGTH} characters in production`,
			);
		}
	}

	const authSecret = providedSecret || (isProduction ? "" : DEV_FALLBACK_AUTH_SECRET);

	return {
		AUTH_SECRET: authSecret,
		AUTH_PROVIDER: authProvider,
		NODE_ENV: env.NODE_ENV,
		CLERK_SECRET_KEY: env.CLERK_SECRET_KEY,
		CLERK_PUBLISHABLE_KEY: env.CLERK_PUBLISHABLE_KEY || env.PUBLIC_CLERK_PUBLISHABLE_KEY,
		DATABASE_URL: env.DATABASE_URL,
		DATABASE_AUTH_TOKEN: env.DATABASE_AUTH_TOKEN,
		R2_ACCOUNT_ID: env.R2_ACCOUNT_ID,
		R2_ACCESS_KEY_ID: env.R2_ACCESS_KEY_ID,
		R2_SECRET_ACCESS_KEY: env.R2_SECRET_ACCESS_KEY,
		R2_BUCKET_NAME: env.R2_BUCKET_NAME,
		R2_ENDPOINT: env.R2_ENDPOINT,
		R2_PUBLIC_URL: env.R2_PUBLIC_URL,
		CRON_SECRET: env.CRON_SECRET,
		GOOGLE_BOOKS_API_KEY: env.GOOGLE_BOOKS_API_KEY,
		GEMINI_API_KEY: env.GEMINI_API_KEY,
		GEMINI_MODEL: env.GEMINI_MODEL,
	};
}
