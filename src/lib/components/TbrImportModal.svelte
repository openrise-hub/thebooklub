<script lang="ts">
import { type ImportedTbrBook, parseTbrCsv } from "$lib/club/tbr-import";
import { useI18n } from "$lib/i18n";
import Button from "./Button.svelte";
import Modal from "./Modal.svelte";

interface Props {
	isOpen: boolean;
	maxSelectable: number;
	onclose: () => void;
	onimport: (books: ImportedTbrBook[]) => void;
}

const { isOpen, maxSelectable, onclose, onimport }: Props = $props();
const { t } = useI18n();

let rawCsv = $state("");
let onlyToRead = $state(true);
let selectedIndices = $state<number[]>([]);
let fileError = $state<string | null>(null);

const parsed = $derived(parseTbrCsv(rawCsv, { onlyToRead }));

$effect(() => {
	const count = Math.min(parsed.books.length, Math.max(0, maxSelectable));
	selectedIndices = Array.from({ length: count }, (_, idx) => idx);
});

async function handleFileUpload(event: Event) {
	const input = event.currentTarget as HTMLInputElement;
	const file = input.files?.[0];
	if (!file) return;
	fileError = null;
	if (file.size > 2 * 1024 * 1024) {
		fileError = "CSV file exceeds 2 MB limit.";
		return;
	}
	try {
		rawCsv = await file.text();
	} catch {
		fileError = "Unable to read CSV file.";
	}
}

function toggleBook(index: number) {
	if (selectedIndices.includes(index)) {
		selectedIndices = selectedIndices.filter((i) => i !== index);
		return;
	}
	if (selectedIndices.length >= maxSelectable) return;
	selectedIndices = [...selectedIndices, index];
}

function handleConfirmImport() {
	const chosen = selectedIndices
		.map((idx) => parsed.books[idx])
		.filter((b): b is ImportedTbrBook => Boolean(b));
	if (chosen.length === 0) return;
	onimport(chosen);
	rawCsv = "";
	onclose();
}
</script>

<Modal {isOpen} title={t("tbr_import_title")} {onclose}>
	<div class="tbr-modal-body">
		<p class="tbr-desc">{t("tbr_import_desc")}</p>

		<div class="tbr-controls">
			<label class="upload-box">
				<span class="upload-label">{t("tbr_upload_csv")}</span>
				<input type="file" accept=".csv,text/csv" onchange={handleFileUpload} class="file-input" />
			</label>

			<label class="filter-toggle">
				<input type="checkbox" bind:checked={onlyToRead} />
				<span>{t("tbr_only_to_read")}</span>
			</label>
		</div>

		<label class="paste-group">
			<span class="paste-label">{t("tbr_paste_csv")}</span>
			<textarea
				bind:value={rawCsv}
				rows="4"
				class="csv-textarea"
				placeholder="Title,Author,Number of Pages,Exclusive Shelf&#10;Dune,Frank Herbert,412,to-read"
			></textarea>
		</label>

		{#if fileError}
			<div class="error-banner" role="alert">{fileError}</div>
		{/if}

		{#if parsed.books.length > 0}
			<div class="preview-header">
				<strong>{t("tbr_detected_format")}: {parsed.sourceFormat.toUpperCase()}</strong>
				<span>{selectedIndices.length} / {maxSelectable} {t("tbr_selected_count")}</span>
			</div>

			<div class="preview-list">
				{#each parsed.books as book, idx (`${book.title}-${idx}`)}
					{@const checked = selectedIndices.includes(idx)}
					<label class="preview-item" class:checked>
						<input
							type="checkbox"
							{checked}
							disabled={!checked && selectedIndices.length >= maxSelectable}
							onchange={() => toggleBook(idx)}
						/>
						<div class="preview-info">
							<strong class="preview-title">{book.title}</strong>
							<span class="preview-meta">{book.author} ({book.totalPages}p)</span>
						</div>
					</label>
				{/each}
			</div>
		{/if}
	</div>

	{#snippet footer()}
		<div class="modal-footer-actions">
			<Button variant="neutral" size="sm" onclick={onclose}>{t("common_cancel")}</Button>
			<Button
				variant="purple"
				size="sm"
				disabled={selectedIndices.length === 0}
				onclick={handleConfirmImport}
			>
				{t("tbr_import_button", { count: selectedIndices.length })}
			</Button>
		</div>
	{/snippet}
</Modal>

<style>
	.tbr-modal-body {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.tbr-desc {
		margin: 0;
		font-size: 0.9rem;
		color: var(--text-muted);
	}

	.tbr-controls {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.upload-box {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 12px;
		background-color: var(--bg-surface-elevated);
		border: 2px dashed var(--border-color);
		border-radius: var(--radius-sm);
	}

	.upload-label,
	.paste-label {
		font-size: 0.8rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.filter-toggle {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 0.85rem;
		font-weight: 700;
		cursor: pointer;
	}

	.paste-group {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.csv-textarea {
		width: 100%;
		padding: 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-family: monospace;
		font-size: 0.82rem;
		resize: vertical;
	}

	.preview-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 0.82rem;
		font-weight: 800;
		color: var(--brand-primary);
	}

	.preview-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
		max-height: 220px;
		overflow-y: auto;
	}

	.preview-item {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		cursor: pointer;
		min-height: 44px;
	}

	.preview-item.checked {
		border-color: var(--brand-primary);
	}

	.preview-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.preview-title {
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.preview-meta {
		font-size: 0.78rem;
		color: var(--text-muted);
	}

	.error-banner {
		padding: 8px 12px;
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-weight: 700;
		font-size: 0.85rem;
	}

	.modal-footer-actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
		width: 100%;
	}
</style>
