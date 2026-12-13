<script lang="ts">
import {
	DEFAULT_LOCALE,
	LOCALE_LABELS,
	SUPPORTED_LOCALES,
	type SupportedLocale,
} from "$lib/constants/i18n";
import { getLocale, setLocale } from "$lib/i18n";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/svelte/segmented-control";
import { onMount } from "svelte";

interface Props {
	class?: string;
}

const { class: customClass = "" }: Props = $props();

let currentLocale = $state<SupportedLocale>(DEFAULT_LOCALE);

onMount(() => {
	currentLocale = getLocale();
});

function handleLocaleChange(next: string | null) {
	if (!next || !SUPPORTED_LOCALES.includes(next as SupportedLocale)) return;
	const locale = next as SupportedLocale;
	if (currentLocale === locale) return;
	currentLocale = locale;
	setLocale(locale);
}
</script>

<SegmentedControl
	value={currentLocale}
	onValueChange={handleLocaleChange}
	aria-label="Language selector"
	class={`booklub-language-switch ${customClass}`.trim()}
>
	{#each SUPPORTED_LOCALES as locale (locale)}
		<SegmentedControlItem
			value={locale}
			class="booklub-locale-btn"
			aria-label={`Switch to ${LOCALE_LABELS[locale]}`}
		>
			<span class="locale-code">{locale.toUpperCase()}</span>
		</SegmentedControlItem>
	{/each}
</SegmentedControl>

<style>
	:global(.booklub-language-switch) {
		display: inline-flex;
		align-items: center;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: 12px;
		box-shadow: 0 4px 0 var(--border-color);
		padding: 2px;
		gap: 2px;
		user-select: none;
	}

	:global(.booklub-locale-btn) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		padding: 6px 12px;
		background: transparent;
		border: 2px solid transparent;
		border-radius: 8px;
		font-family: inherit;
		font-size: 0.875rem;
		font-weight: 700;
		color: var(--text-muted);
		cursor: pointer;
		transition: transform 120ms var(--ease-out), background-color 140ms var(--ease-out),
			color 140ms var(--ease-out);
	}

	@media (hover: hover) and (pointer: fine) {
		:global(.booklub-locale-btn:not([data-checked]):hover) {
			background-color: var(--bg-surface-elevated);
			color: var(--text-primary);
		}
	}

	:global(.booklub-locale-btn[data-checked]) {
		background-color: var(--brand-primary);
		color: var(--brand-text);
		border-color: var(--border-color);
		font-weight: 800;
	}

	:global(.booklub-locale-btn:active) {
		transform: scale(0.96);
	}

	.locale-code {
		letter-spacing: 0.05em;
	}
</style>
