<script lang="ts">
import { type ProgressInputMode, convertProgressToPage } from "$lib/club/checkpoints";
import { calculateProgressPercent } from "$lib/club/progress";
import { useI18n } from "$lib/i18n";
import { untrack } from "svelte";
import Button from "./Button.svelte";
import Modal from "./Modal.svelte";

interface Props {
	isOpen: boolean;
	bookTitle: string;
	currentPage: number;
	totalPages: number;
	onclose: () => void;
	onsave: (nextPage: number) => Promise<void> | void;
}

const { isOpen, bookTitle, currentPage, totalPages, onclose, onsave }: Props = $props();
const { t } = useI18n();

let mode = $state<ProgressInputMode>("page");
let pageInput = $state(untrack(() => currentPage));
let percentInput = $state(untrack(() => calculateProgressPercent(currentPage, totalPages)));
let chapterInput = $state(1);
let totalChaptersInput = $state(20);
let isSaving = $state(false);

$effect(() => {
	if (isOpen) {
		pageInput = currentPage;
		percentInput = calculateProgressPercent(currentPage, totalPages);
	}
});

const resolvedPage = $derived.by(() => {
	if (mode === "percent") {
		return convertProgressToPage("percent", percentInput, totalPages);
	}
	if (mode === "chapter") {
		return convertProgressToPage("chapter", chapterInput, totalPages, totalChaptersInput);
	}
	return convertProgressToPage("page", pageInput, totalPages);
});

const resolvedPercent = $derived(calculateProgressPercent(resolvedPage, totalPages));

async function handleSave() {
	if (isSaving) return;
	isSaving = true;
	try {
		await onsave(resolvedPage);
		onclose();
	} finally {
		isSaving = false;
	}
}
</script>

<Modal {isOpen} title={t("progress_sync_title")} {onclose}>
	<div class="sync-body">
		<p class="sync-subtitle">{bookTitle} ({totalPages} pages)</p>

		<div class="mode-tabs" role="group" aria-label={t("progress_sync_mode_aria")}>
			<button
				type="button"
				class="mode-btn"
				class:active={mode === "page"}
				aria-pressed={mode === "page"}
				onclick={() => (mode = "page")}
			>
				{t("progress_mode_page")}
			</button>
			<button
				type="button"
				class="mode-btn"
				class:active={mode === "percent"}
				aria-pressed={mode === "percent"}
				onclick={() => (mode = "percent")}
			>
				{t("progress_mode_audio")}
			</button>
			<button
				type="button"
				class="mode-btn"
				class:active={mode === "chapter"}
				aria-pressed={mode === "chapter"}
				onclick={() => (mode = "chapter")}
			>
				{t("progress_mode_chapter")}
			</button>
		</div>

		{#if mode === "page"}
			<label class="field-block">
				<span class="field-label">{t("progress_current_page_label")}</span>
				<input
					type="number"
					min="0"
					max={totalPages}
					bind:value={pageInput}
					class="sync-input"
				/>
			</label>
		{:else if mode === "percent"}
			<label class="field-block">
				<span class="field-label">{t("progress_percent_label")}: {percentInput}%</span>
				<input
					type="range"
					min="0"
					max="100"
					step="1"
					bind:value={percentInput}
					class="sync-slider"
				/>
			</label>
		{:else}
			<div class="chapter-grid">
				<label class="field-block">
					<span class="field-label">{t("progress_chapter_current")}</span>
					<input
						type="number"
						min="0"
						max={totalChaptersInput}
						bind:value={chapterInput}
						class="sync-input"
					/>
				</label>
				<label class="field-block">
					<span class="field-label">{t("progress_chapter_total")}</span>
					<input
						type="number"
						min="1"
						max="200"
						bind:value={totalChaptersInput}
						class="sync-input"
					/>
				</label>
			</div>
		{/if}

		<div class="preview-card">
			<span class="preview-label">{t("progress_mapped_preview")}</span>
			<strong class="preview-value">
				Page {resolvedPage} / {totalPages} ({resolvedPercent}%)
			</strong>
		</div>
	</div>

	{#snippet footer()}
		<div class="modal-footer-actions">
			<Button variant="neutral" size="sm" onclick={onclose}>{t("common_cancel")}</Button>
			<Button variant="green" size="sm" disabled={isSaving} onclick={handleSave}>
				{isSaving ? t("common_loading") : t("common_save")}
			</Button>
		</div>
	{/snippet}
</Modal>

<style>
	.sync-body {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.sync-subtitle {
		margin: 0;
		font-weight: 700;
		color: var(--text-muted);
		font-size: 0.9rem;
	}

	.mode-tabs {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
	}

	.mode-btn {
		min-height: 44px;
		padding: 8px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.8rem;
		cursor: pointer;
	}

	.mode-btn.active {
		background-color: var(--brand-primary);
		color: #ffffff;
		border-color: var(--brand-shadow);
	}

	.field-block {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.field-label {
		font-size: 0.8rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.sync-input {
		min-height: 44px;
		padding: 8px 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 1rem;
	}

	.sync-slider {
		width: 100%;
		accent-color: var(--brand-primary);
		min-height: 36px;
	}

	.chapter-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}

	.preview-card {
		padding: 12px 14px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.preview-label {
		font-size: 0.8rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.preview-value {
		font-size: 0.95rem;
		color: var(--brand-primary);
	}

	.modal-footer-actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
		width: 100%;
	}
</style>
