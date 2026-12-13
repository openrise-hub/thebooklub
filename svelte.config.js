import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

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

const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: await resolveAdapter(),
	},
};

export default config;
