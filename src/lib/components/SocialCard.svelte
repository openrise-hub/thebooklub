<script lang="ts">
import {
	DEFAULT_SOCIAL_CARD_FORMAT,
	SOCIAL_CARD_MAX_QUOTE_LENGTH,
	type SocialCardFormat,
} from "#lib/constants/social.ts";
import { useI18n } from "#lib/i18n/index.ts";
import { exportSocialCard } from "#lib/utils/social.ts";
import Button from "./Button.svelte";
import SocialCardArtboard from "./SocialCardArtboard.svelte";

interface Props {
	clubName: string;
	bookTitle: string;
	bookAuthor: string;
	coverUrl?: string;
	rating?: number;
	quote?: string;
	format?: SocialCardFormat;
	showControls?: boolean;
	cardTheme?: "purple" | "blue" | "green" | "yellow" | "red";
	onexported?: () => void;
}

let {
	clubName,
	bookTitle,
	bookAuthor,
	coverUrl = "",
	rating = 5,
	quote = "",
	format = $bindable(DEFAULT_SOCIAL_CARD_FORMAT),
	showControls = true,
	cardTheme = "purple",
	onexported,
}: Props = $props();
const { t } = useI18n();

let isExporting = $state(false);
let exportError = $state<string | null>(null);
let imageLoadFailed = $state(false);
let cardRef = $state<HTMLElement | null>(null);

const displayQuote = $derived(quote ? quote.slice(0, SOCIAL_CARD_MAX_QUOTE_LENGTH).trim() : "");

const clampedRating = $derived(
	typeof rating === "number" && !Number.isNaN(rating) ? Math.min(5, Math.max(0, rating)) : 0,
);

const stars = $derived.by(() => {
	const result: Array<"full" | "half" | "empty"> = [];
	for (let i = 1; i <= 5; i++) {
		if (clampedRating >= i) {
			result.push("full");
		} else if (clampedRating >= i - 0.5) {
			result.push("half");
		} else {
			result.push("empty");
		}
	}
	return result;
});

async function handleDownload() {
	if (!cardRef || isExporting) return;
	isExporting = true;
	exportError = null;

	try {
		await exportSocialCard(cardRef, clubName, bookTitle, format);
		onexported?.();
	} catch (err) {
		exportError = err instanceof Error ? err.message : "Failed to export social card";
	} finally {
		isExporting = false;
	}
}
</script>

<div class="social-card-container">
	{#if showControls}
		<div class="controls-toolbar" aria-label={t("social_controls_aria")}>
			<div class="format-toggle-group" role="group" aria-label={t("social_format_aria")}>
				<button
					type="button"
					class="format-btn"
					class:active={format === "post"}
					onclick={() => (format = "post")}
					aria-pressed={format === "post"}
				>
					<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5">
						<rect x="3" y="3" width="18" height="18" rx="3"/>
					</svg>
					<span>{t("social_post_format")}</span>
				</button>
				<button
					type="button"
					class="format-btn"
					class:active={format === "story"}
					onclick={() => (format = "story")}
					aria-pressed={format === "story"}
				>
					<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5">
						<rect x="5" y="2" width="14" height="20" rx="3"/>
					</svg>
					<span>{t("social_story_format")}</span>
				</button>
			</div>

			<Button
				variant="yellow"
				size="sm"
				disabled={isExporting}
				onclick={handleDownload}
				ariaLabel={t("social_download_aria")}
			>
				{#if isExporting}
					<span class="btn-content">
						<svg class="spinner" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3">
							<circle cx="12" cy="12" r="10" stroke-dasharray="32" stroke-linecap="round"/>
						</svg>
						<span>{t("social_generating")}</span>
					</span>
				{:else}
					<span class="btn-content">
						<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5">
							<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
						</svg>
						<span>{t("social_download_png")}</span>
					</span>
				{/if}
			</Button>
		</div>

		{#if exportError}
			<div class="error-banner" role="alert">
				{exportError}
			</div>
		{/if}
	{/if}

	<SocialCardArtboard
		{clubName}
		{bookTitle}
		{bookAuthor}
		{coverUrl}
		{imageLoadFailed}
		{clampedRating}
		{stars}
		{displayQuote}
		{format}
		{cardTheme}
		bind:cardRef
		onimageerror={() => (imageLoadFailed = true)}
	/>
</div>

<style>
	.social-card-container {
		display: flex;
		flex-direction: column;
		gap: 16px;
		width: 100%;
		max-width: 540px;
		margin: 0 auto;
	}

	.controls-toolbar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px;
		padding: 12px 16px;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		box-shadow: 0 4px 0 var(--border-color);
	}

	.format-toggle-group {
		display: inline-flex;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		padding: 3px;
		gap: 4px;
	}

	.format-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 12px;
		border: none;
		border-radius: 6px;
		background: transparent;
		color: var(--text-muted);
		font-family: var(--font-sans);
		font-size: 0.82rem;
		font-weight: 700;
		cursor: pointer;
		transition: background-color 0.1s ease, color 0.1s ease;
	}

	.format-btn.active {
		background-color: var(--brand-primary);
		color: #ffffff;
		box-shadow: 0 2px 0 var(--border-color);
	}

	.btn-content {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.spinner {
		animation: spin 1s linear infinite;
	}

	@keyframes spin {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}

	.error-banner {
		padding: 10px 14px;
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		border: var(--border-chunky);
		border-radius: var(--radius-sm);
		font-size: 0.85rem;
		font-weight: 700;
	}
</style>
