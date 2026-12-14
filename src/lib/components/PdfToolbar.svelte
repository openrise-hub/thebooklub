<script lang="ts">
import { ZOOM_MAX, ZOOM_MIN } from "$lib/constants/storage";
import { useI18n } from "$lib/i18n";
import { DialogTitle } from "@ui-sdk/svelte/dialog";
import Button from "./Button.svelte";

interface Props {
	bookTitle: string;
	bookAuthor: string;
	currentPage: number;
	numPages: number;
	pageInputValue: string;
	zoomLevel: number;
	isFitToWidth: boolean;
	isFullscreen: boolean;
	isLoading: boolean;
	showHighlights?: boolean;
	isSavedOffline?: boolean;
	canSaveOffline?: boolean;
	onclose?: () => void;
	onprevpage: () => void;
	onnextpage: () => void;
	onpagesubmit: (event: Event) => void;
	onzoomin: () => void;
	onzoomout: () => void;
	ontogglefit: () => void;
	ontogglefullscreen: () => void;
	ontogglehighlights?: () => void;
	onsaveoffline?: () => void;
}

let {
	bookTitle,
	bookAuthor,
	currentPage,
	numPages,
	pageInputValue = $bindable("1"),
	zoomLevel,
	isFitToWidth,
	isFullscreen,
	isLoading,
	showHighlights = false,
	isSavedOffline = false,
	canSaveOffline = false,
	onclose,
	onprevpage,
	onnextpage,
	onpagesubmit,
	onzoomin,
	onzoomout,
	ontogglefit,
	ontogglefullscreen,
	ontogglehighlights,
	onsaveoffline,
}: Props = $props();
const { t } = useI18n();
</script>

<header class="reader-toolbar">
	<div class="toolbar-section toolbar-left">
		<Button variant="neutral" size="sm" onclick={onclose} ariaLabel="Close reader">
			<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
			<span class="btn-text">{t("common_close")}</span>
		</Button>

		<div class="book-info">
			<DialogTitle class="book-title-heading">{bookTitle}</DialogTitle>
			{#if bookAuthor}
				<span class="book-author-sub">{bookAuthor}</span>
			{/if}
		</div>
	</div>

	<div class="toolbar-section toolbar-center">
		<Button
			variant="neutral"
			size="sm"
			disabled={currentPage <= 1 || isLoading}
			onclick={onprevpage}
			ariaLabel="Previous page"
		>
			<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M16 10 H4" />
				<path d="M8.5 5.5 L4 10 L8.5 14.5" />
			</svg>
			<span>Prev</span>
		</Button>

		<form onsubmit={onpagesubmit} class="page-jumper-form">
			<label for="page-jumper-input" class="jumper-label">Page</label>
			<input
				id="page-jumper-input"
				type="number"
				min="1"
				max={numPages}
				class="jumper-input"
				bind:value={pageInputValue}
				onblur={onpagesubmit}
				aria-label="Current page number"
			/>
			<span class="jumper-total">of {numPages}</span>
		</form>

		<Button
			variant="neutral"
			size="sm"
			disabled={currentPage >= numPages || isLoading}
			onclick={onnextpage}
			ariaLabel="Next page"
		>
			<span>Next</span>
			<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M4 10 H16" />
				<path d="M11.5 5.5 L16 10 L11.5 14.5" />
			</svg>
		</Button>
	</div>

	<div class="toolbar-section toolbar-right">
		<div class="zoom-controls">
			<Button
				variant="neutral"
				size="sm"
				disabled={zoomLevel <= ZOOM_MIN || isLoading}
				onclick={onzoomout}
				ariaLabel="Zoom out"
			>
				-
			</Button>
			<span class="zoom-badge">{Math.round(zoomLevel * 100)}%</span>
			<Button
				variant="neutral"
				size="sm"
				disabled={zoomLevel >= ZOOM_MAX || isLoading}
				onclick={onzoomin}
				ariaLabel="Zoom in"
			>
				+
			</Button>
		</div>

		<Button
			variant={isFitToWidth ? "purple" : "neutral"}
			size="sm"
			onclick={ontogglefit}
			ariaLabel={t("pdf_fit_width")}
		>
			{t("pdf_fit_width")}
		</Button>

		{#if onsaveoffline}
			<Button
				variant={isSavedOffline ? "green" : "neutral"}
				size="sm"
				disabled={!canSaveOffline || isSavedOffline}
				onclick={onsaveoffline}
			>
				{isSavedOffline ? t("reader_saved_offline") : t("reader_save_offline")}
			</Button>
		{/if}

		{#if ontogglehighlights}
			<Button
				variant={showHighlights ? "purple" : "neutral"}
				size="sm"
				onclick={ontogglehighlights}
			>
				{t("highlights_title")}
			</Button>
		{/if}

		<Button
			variant="neutral"
			size="sm"
			onclick={ontogglefullscreen}
			ariaLabel={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
		>
			<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
				{#if isFullscreen}
					<path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-14v3h3v2h-5V5h2z"/>
				{:else}
					<path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>
				{/if}
			</svg>
		</Button>
	</div>
</header>

<style>
	.reader-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 16px;
		background-color: var(--bg-surface);
		border-bottom: var(--border-chunky);
		gap: 12px;
		flex-wrap: wrap;
		z-index: 20;
	}

	.toolbar-section {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.toolbar-left {
		min-width: 0;
		flex: 1 1 240px;
	}

	.btn-text {
		font-family: var(--font-sans);
		font-weight: 800;
	}

	.book-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	:global(.book-title-heading) {
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.95rem;
		margin: 0;
		text-transform: uppercase;
		letter-spacing: -0.01em;
		color: var(--text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.book-author-sub {
		font-family: var(--font-sans);
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--text-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.toolbar-center {
		justify-content: center;
		flex: 1 1 auto;
	}

	.page-jumper-form {
		display: flex;
		align-items: center;
		gap: 6px;
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.85rem;
	}

	.jumper-label {
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.jumper-input {
		width: 54px;
		padding: 4px 6px;
		text-align: center;
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.9rem;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		color: var(--text-primary);
		box-shadow: 0 2px 0 var(--border-color);
	}

	.jumper-input:focus-visible {
		outline: 3px solid var(--brand-primary);
		outline-offset: 2px;
	}

	.jumper-total {
		color: var(--text-muted);
	}

	.toolbar-right {
		justify-content: flex-end;
		flex: 1 1 auto;
	}

	.zoom-controls {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	.zoom-badge {
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.8rem;
		min-width: 44px;
		text-align: center;
		color: var(--text-primary);
	}

	@media (max-width: 768px) {
		.reader-toolbar {
			flex-direction: column;
			align-items: stretch;
			gap: 8px;
			padding: 8px 12px;
		}

		.toolbar-left,
		.toolbar-center,
		.toolbar-right {
			justify-content: space-between;
			width: 100%;
		}
	}
</style>
