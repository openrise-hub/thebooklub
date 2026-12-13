import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [sveltekit()],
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
