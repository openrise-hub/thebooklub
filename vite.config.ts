import { sveltekit } from "@sveltejs/kit/vite";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

async function resolveAdapter() {
	if (process.env.VERCEL === "1" || process.env.DEPLOY_TARGET === "vercel") {
		const { default: vercelAdapter } = await import("@sveltejs/adapter-vercel");
		return vercelAdapter({ runtime: "nodejs24.x" });
	}
	if (process.env.CF_PAGES === "1" || process.env.DEPLOY_TARGET === "cloudflare") {
		const { default: cloudflareAdapter } = await import("@sveltejs/adapter-cloudflare");
		return cloudflareAdapter();
	}
	const { default: autoAdapter } = await import("@sveltejs/adapter-auto");
	return autoAdapter();
}

export default defineConfig({
	plugins: [
		sveltekit({
			preprocess: vitePreprocess(),
			adapter: await resolveAdapter(),
		}),
	],
	test: {
		projects: [
			{
				extends: true,
				test: {
					name: "unit",
					environment: "node",
					include: ["src/**/*.{test,spec}.{js,ts}"],
					exclude: ["src/**/*.dom.{test,spec}.{js,ts}"],
				},
			},
			{
				extends: true,
				resolve: {
					conditions: ["browser"],
				},
				test: {
					name: "dom",
					environment: "happy-dom",
					include: ["src/**/*.dom.{test,spec}.{js,ts}"],
				},
			},
		],
	},
});
