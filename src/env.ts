import { defineEnvVars } from "@sveltejs/kit/env";

const optionalEnv = {
	schema: (value: string | undefined): string | undefined => value,
};

export const variables = defineEnvVars({
	AUTH_SECRET: optionalEnv,
	AUTH_PROVIDER: optionalEnv,
	NODE_ENV: optionalEnv,
	VERCEL: optionalEnv,
	CF_PAGES: optionalEnv,
	CLERK_SECRET_KEY: optionalEnv,
	CLERK_PUBLISHABLE_KEY: optionalEnv,
	PUBLIC_CLERK_PUBLISHABLE_KEY: optionalEnv,
	DATABASE_URL: optionalEnv,
	DATABASE_AUTH_TOKEN: optionalEnv,
	R2_ACCOUNT_ID: optionalEnv,
	R2_ACCESS_KEY_ID: optionalEnv,
	R2_SECRET_ACCESS_KEY: optionalEnv,
	R2_BUCKET_NAME: optionalEnv,
	R2_ENDPOINT: optionalEnv,
	R2_PUBLIC_URL: optionalEnv,
	CRON_SECRET: optionalEnv,
	GOOGLE_BOOKS_API_KEY: optionalEnv,
	GEMINI_API_KEY: optionalEnv,
	GEMINI_MODEL: optionalEnv,
});
