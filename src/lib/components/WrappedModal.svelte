<script lang="ts">
import type { WrappedSlide } from "$lib/club/wrapped";
import { useI18n } from "$lib/i18n";
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/svelte/dialog";
import { toPng } from "html-to-image";
import Button from "./Button.svelte";

interface Props {
	isOpen: boolean;
	clubName: string;
	slides: WrappedSlide[];
	onclose: () => void;
}

const { isOpen, clubName, slides, onclose }: Props = $props();
const { t } = useI18n();

let slideIndex = $state(0);
let isExporting = $state(false);
let slideElement = $state<HTMLElement | null>(null);

const activeSlide = $derived(slides[slideIndex] ?? slides[0] ?? null);

function handlePrev() {
	if (slideIndex > 0) slideIndex -= 1;
}

function handleNext() {
	if (slideIndex < slides.length - 1) slideIndex += 1;
}

async function handleDownloadSlide() {
	if (!slideElement || !activeSlide || isExporting) return;
	isExporting = true;
	try {
		const dataUrl = await toPng(slideElement, { pixelRatio: 2, cacheBust: true });
		const link = document.createElement("a");
		const safeClub = clubName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
		link.download = `${safeClub}-wrapped-${activeSlide.id}.png`;
		link.href = dataUrl;
		link.click();
	} finally {
		isExporting = false;
	}
}
</script>

<Dialog
	open={isOpen}
	onOpenChange={(next) => {
		if (!next) onclose();
	}}
>
	<DialogBackdrop class="booklub-wrapped-backdrop" />
	<DialogContent class="booklub-wrapped-dialog" aria-label={`${clubName} Wrapped`}>
		<div class="wrapped-shell">
			<header class="wrapped-header">
				<DialogTitle class="wrapped-title">{clubName} - {t("wrapped_title")}</DialogTitle>
				<Button variant="neutral" size="sm" onclick={onclose}>{t("common_close")}</Button>
			</header>

			<div class="progress-dots" aria-label="Slide progress">
				{#each slides as slide, idx (slide.id)}
					<button
						type="button"
						class="dot-bar"
						class:active={idx === slideIndex}
						aria-label={`Slide ${idx + 1}`}
						onclick={() => (slideIndex = idx)}
					></button>
				{/each}
			</div>

			{#if activeSlide}
				<div bind:this={slideElement} class={`wrapped-stage theme-${activeSlide.theme}`}>
					<span class="slide-kicker">{activeSlide.kicker}</span>
					<div class="slide-metric">{activeSlide.metric}</div>
					<h3 class="slide-headline">{activeSlide.headline}</h3>
					<p class="slide-subtext">{activeSlide.subtext}</p>
					<span class="slide-brand">TheBookLub</span>
				</div>
			{/if}

			<footer class="wrapped-controls">
				<Button variant="neutral" size="sm" disabled={slideIndex <= 0} onclick={handlePrev}>
					&larr; {t("wrapped_prev")}
				</Button>
				<Button
					variant="yellow"
					size="sm"
					disabled={isExporting || !activeSlide}
					onclick={handleDownloadSlide}
				>
					{isExporting ? t("wrapped_exporting") : t("wrapped_download_png")}
				</Button>
				<Button
					variant="purple"
					size="sm"
					disabled={slideIndex >= slides.length - 1}
					onclick={handleNext}
				>
					{t("wrapped_next")} &rarr;
				</Button>
			</footer>
		</div>
	</DialogContent>
</Dialog>

<style>
	:global(.booklub-wrapped-backdrop) {
		position: fixed;
		inset: 0;
		background: rgba(15, 10, 28, 0.72);
	}

	:global(.booklub-wrapped-dialog) {
		position: fixed;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		width: min(520px, calc(100vw - 24px));
		max-height: calc(100vh - 32px);
		overflow-y: auto;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-lg);
		box-shadow: 0 10px 0 var(--border-color);
		padding: 18px;
	}

	.wrapped-shell {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.wrapped-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	:global(.wrapped-title) {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 900;
		text-transform: uppercase;
	}

	.progress-dots {
		display: grid;
		grid-auto-flow: column;
		gap: 6px;
	}

	.dot-bar {
		height: 8px;
		border: 1.5px solid var(--border-color);
		border-radius: 999px;
		background-color: var(--bg-surface-elevated);
		cursor: pointer;
		padding: 0;
	}

	.dot-bar.active {
		background-color: var(--brand-primary);
	}

	.wrapped-stage {
		min-height: 340px;
		padding: 28px 22px;
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		gap: 12px;
	}

	.theme-purple {
		background-color: var(--brand-primary);
		color: #ffffff;
	}
	.theme-yellow {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
	}
	.theme-blue {
		background-color: var(--color-blue-base);
		color: var(--color-blue-text);
	}
	.theme-green {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
	}
	.theme-red {
		background-color: var(--color-red-base);
		color: var(--color-red-text);
	}

	.slide-kicker {
		font-size: 0.8rem;
		font-weight: 900;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		opacity: 0.9;
	}

	.slide-metric {
		font-size: 2.25rem;
		font-weight: 900;
		line-height: 1.1;
	}

	.slide-headline {
		margin: 0;
		font-size: 1.35rem;
		font-weight: 900;
	}

	.slide-subtext {
		margin: 0;
		max-width: 36ch;
		font-size: 0.95rem;
		font-weight: 700;
		line-height: 1.45;
	}

	.slide-brand {
		margin-top: 8px;
		font-size: 0.72rem;
		font-weight: 900;
		text-transform: uppercase;
		letter-spacing: 0.12em;
		opacity: 0.8;
	}

	.wrapped-controls {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		flex-wrap: wrap;
	}
</style>
