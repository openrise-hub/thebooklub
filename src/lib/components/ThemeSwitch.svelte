<script lang="ts">
import { DEFAULT_THEME, STORAGE_KEYS, THEMES, type Theme } from "#lib/constants/ui.ts";
import { type MessageKey, useI18n } from "#lib/i18n/index.ts";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/svelte/segmented-control";
import { onMount } from "svelte";

const { t } = useI18n();
let currentTheme = $state<Theme>(DEFAULT_THEME);

const THEME_META_COLORS: Record<Theme, string> = {
	classic: "#381272",
	midnight: "#0c061d",
	bookshelf: "#3b1a0e",
};

function syncThemeColorMeta(theme: Theme) {
	const meta = document.querySelector('meta[name="theme-color"]');
	if (meta) {
		meta.setAttribute("content", THEME_META_COLORS[theme]);
	}
}

onMount(() => {
	try {
		const stored = localStorage.getItem(STORAGE_KEYS.THEME) as Theme | null;
		if (stored && THEMES.includes(stored)) {
			currentTheme = stored;
		} else {
			const domTheme = document.documentElement.getAttribute("data-theme") as Theme | null;
			if (domTheme && THEMES.includes(domTheme)) {
				currentTheme = domTheme;
			}
		}
	} catch {
		currentTheme = DEFAULT_THEME;
	}
	syncThemeColorMeta(currentTheme);
});

function handleThemeChange(next: string | null) {
	if (!next || !THEMES.includes(next as Theme)) return;
	const theme = next as Theme;
	currentTheme = theme;
	try {
		document.documentElement.setAttribute("data-theme", theme);
		localStorage.setItem(STORAGE_KEYS.THEME, theme);
		syncThemeColorMeta(theme);
	} catch {
		return;
	}
}

const themeKeys: Record<Theme, MessageKey> = {
	classic: "theme_classic",
	midnight: "theme_midnight",
	bookshelf: "theme_bookshelf",
};
</script>

<SegmentedControl
	value={currentTheme}
	onValueChange={handleThemeChange}
	aria-label={t("theme_switch_aria")}
	class="booklub-theme-switch"
>
	{#each THEMES as theme (theme)}
		<SegmentedControlItem value={theme} class="booklub-theme-option">
			{t(themeKeys[theme])}
		</SegmentedControlItem>
	{/each}
</SegmentedControl>

<style>
	:global(.booklub-theme-switch) {
		display: inline-flex;
		align-items: center;
		max-width: 100%;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: 12px;
		box-shadow: 0 4px 0 var(--border-color);
		padding: 2px;
		gap: 2px;
		user-select: none;
	}

	:global(.booklub-theme-option) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		padding: 6px 10px;
		background: transparent;
		border: 2px solid transparent;
		border-radius: 8px;
		font-family: var(--font-sans);
		font-size: 0.78rem;
		font-weight: 800;
		letter-spacing: 0.03em;
		color: var(--text-muted);
		cursor: pointer;
		transition: background-color 140ms var(--ease-out), color 140ms var(--ease-out),
			transform 120ms var(--ease-out);
	}

	@media (max-width: 480px) {
		:global(.booklub-theme-option) {
			padding: 6px 7px;
			font-size: 0.7rem;
			letter-spacing: 0.01em;
		}
	}

	:global(.booklub-theme-option[data-checked]) {
		background-color: var(--brand-primary);
		color: var(--brand-text);
		border-color: var(--border-color);
	}

	@media (hover: hover) and (pointer: fine) {
		:global(.booklub-theme-option:not([data-checked]):hover) {
			background-color: var(--bg-surface-elevated);
			color: var(--text-primary);
		}
	}

	:global(.booklub-theme-option:active) {
		transform: scale(0.96);
	}
</style>
