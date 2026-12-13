import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import es from "../../../messages/es.json";

function readFile(relPath: string): string {
	return fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
}

describe("SSR-Safe i18n & Localization Coverage", () => {
	it("removes unused @inlang/paraglide-js, project.inlang, and $schema keys", () => {
		const pkg = JSON.parse(readFile("package.json"));
		expect(pkg.dependencies?.["@inlang/paraglide-js"]).toBeUndefined();
		expect(pkg.devDependencies?.["@inlang/paraglide-js"]).toBeUndefined();
		expect(fs.existsSync(path.resolve(process.cwd(), "project.inlang"))).toBe(false);
		expect("$schema" in en).toBe(false);
		expect("$schema" in es).toBe(false);
	});

	it("uses Svelte context instead of a module-level $state singleton", () => {
		const stateFile = readFile("src/lib/i18n/state.svelte.ts");
		expect(stateFile).not.toContain("export const localeState");
		expect(stateFile).toContain("setContext");
		expect(stateFile).toContain("getContext");

		const layoutFile = readFile("src/routes/+layout.svelte");
		expect(layoutFile).toContain("createLocaleContext");
		expect(layoutFile).not.toContain("localeState.init");
	});

	it("keeps LanguageSwitch reactive without snapshotting locale in onMount", () => {
		const switcher = readFile("src/lib/components/LanguageSwitch.svelte");
		expect(switcher).toContain("useI18n");
		expect(switcher).not.toContain("onMount");
	});

	it("fixes 8-character invite code copy in both catalogs", () => {
		expect(en.landing_join_box_desc).toContain("8-character");
		expect(en.landing_join_box_desc).not.toContain("4-8");
		expect(es.landing_join_box_desc).toContain("8 caracteres");
		expect(es.landing_join_box_desc).not.toContain("4 a 8");
	});

	it("wires useI18n across all localized pages and interactive components", () => {
		for (const rel of [
			"src/routes/+page.svelte",
			"src/routes/club/new/+page.svelte",
			"src/routes/club/[id]/+page.svelte",
			"src/routes/club/[id]/history/+page.svelte",
			"src/routes/club/[id]/select/+page.svelte",
			"src/lib/components/ClubSettingsPanel.svelte",
			"src/lib/components/RaceTrack.svelte",
			"src/lib/components/ReviewModal.svelte",
			"src/lib/components/Roulette.svelte",
			"src/lib/components/SelectionPoll.svelte",
			"src/lib/components/QRCodeModal.svelte",
			"src/lib/components/ExportModal.svelte",
			"src/lib/components/NominationTray.svelte",
			"src/lib/components/AuthModal.svelte",
			"src/lib/components/DiscussionFeed.svelte",
			"src/lib/components/BookSearchModal.svelte",
			"src/lib/components/PDFViewer.svelte",
			"src/lib/components/ReviewBreakdown.svelte",
			"src/lib/components/SpoilerText.svelte",
			"src/lib/components/ThemeSwitch.svelte",
			"src/lib/components/LanguageSwitch.svelte",
		]) {
			expect(readFile(rel), `${rel} should use useI18n()`).toContain("useI18n");
		}
	});
});
