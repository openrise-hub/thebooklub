import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function readSrc(relPath: string): string {
	return fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
}

function collectSourceFiles(dirPath: string): string[] {
	const results: string[] = [];
	for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
		const fullPath = path.join(dirPath, entry.name);
		if (entry.isDirectory()) {
			results.push(...collectSourceFiles(fullPath));
		} else if (/\.(svelte|ts|css)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
			results.push(fullPath);
		}
	}
	return results;
}

describe("UI Tokens, Primitives, and Accessibility Polish", () => {
	it("defines every referenced CSS custom property in app.css", () => {
		const appCss = readSrc("src/app.css");
		expect(appCss).toContain('@import "@ui-sdk/core/layer.css"');
		expect(appCss).toContain("color-scheme: dark");

		const definedVars = new Set<string>();
		for (const match of appCss.matchAll(/(--[a-z0-9-]+)\s*:/gi)) {
			definedVars.add(match[1]);
		}

		const localAllowedVars = new Set([
			"--btn-depth-color",
			"--btn-shadow",
			"--transform-origin",
			"--anchor-width",
			"--available-height",
			"--active-tab-left",
			"--active-tab-top",
			"--active-tab-width",
			"--active-tab-height",
			"--segmented-control-indicator-left",
			"--segmented-control-indicator-top",
			"--segmented-control-indicator-width",
			"--segmented-control-indicator-height",
			"--toast-duration",
		]);

		const missing: string[] = [];
		for (const file of collectSourceFiles(path.resolve(process.cwd(), "src"))) {
			const content = fs.readFileSync(file, "utf8");
			for (const match of content.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
				const token = match[1];
				if (!definedVars.has(token) && !localAllowedVars.has(token)) {
					missing.push(`${path.relative(process.cwd(), file)}: ${token}`);
				}
			}
		}

		expect(missing).toEqual([]);
	});

	it("includes csp-nonce meta tag in app.html for constructed stylesheets", () => {
		const appHtml = readSrc("src/app.html");
		expect(appHtml).toContain('property="csp-nonce"');
	});

	it("migrates interactive primitives to @ui-sdk/svelte", () => {
		expect(readSrc("src/lib/components/Modal.svelte")).toContain("@ui-sdk/svelte/dialog");
		expect(readSrc("src/lib/components/PDFViewer.svelte")).toContain("@ui-sdk/svelte/dialog");
		expect(readSrc("src/lib/components/AuthModal.svelte")).toContain("@ui-sdk/svelte/tabs");
		expect(readSrc("src/routes/club/[id]/+page.svelte")).toContain("@ui-sdk/svelte/tabs");
		expect(readSrc("src/lib/components/ReviewModal.svelte")).toContain("@ui-sdk/svelte/radio");
		expect(readSrc("src/routes/club/[id]/select/+page.svelte")).toContain("@ui-sdk/svelte/radio");
		expect(readSrc("src/lib/components/RaceTrack.svelte")).toContain("@ui-sdk/svelte/tooltip");
		expect(readSrc("src/lib/components/ThemeSwitch.svelte")).toContain(
			"@ui-sdk/svelte/segmented-control",
		);
		expect(readSrc("src/lib/components/LanguageSwitch.svelte")).toContain(
			"@ui-sdk/svelte/segmented-control",
		);
		expect(readSrc("src/routes/+layout.svelte")).toContain("@ui-sdk/svelte/toast");
	});

	it("eliminates nested buttons inside links and stripped focus outlines", () => {
		const historyPage = readSrc("src/routes/club/[id]/history/+page.svelte");
		const dashboardPage = readSrc("src/routes/club/[id]/+page.svelte");
		expect(historyPage).not.toMatch(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*?<Button/);
		expect(dashboardPage).not.toMatch(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*?<Button/);

		for (const file of [
			"src/lib/components/Button.svelte",
			"src/lib/components/Input.svelte",
			"src/lib/components/RaceTrack.svelte",
			"src/lib/components/NominationTray.svelte",
			"src/lib/components/DiscussionFeed.svelte",
			"src/lib/components/ReviewModal.svelte",
		]) {
			expect(readSrc(file)).not.toMatch(/outline:\s*none/);
		}
	});

	it("fixes ARIA semantics, live-region spam, contrast, and 44px touch targets", () => {
		const raceTrack = readSrc("src/lib/components/RaceTrack.svelte");
		expect(raceTrack).toContain("aria-valuenow");

		const breakdown = readSrc("src/lib/components/ReviewBreakdown.svelte");
		expect(breakdown).toContain("aria-valuemin={0}");

		const poll = readSrc("src/lib/components/SelectionPoll.svelte");
		expect(poll).not.toContain('class:is-closed={countdown.isExpired} aria-live="polite"');

		const searchModal = readSrc("src/lib/components/BookSearchModal.svelte");
		expect(searchModal).not.toContain('role="listbox"');

		const tray = readSrc("src/lib/components/NominationTray.svelte");
		expect(tray).toMatch(/\.reorder-btn[\s\S]*?min-width:\s*44px/);
		expect(tray).toMatch(/\.reorder-btn[\s\S]*?min-height:\s*44px/);
	});
});
