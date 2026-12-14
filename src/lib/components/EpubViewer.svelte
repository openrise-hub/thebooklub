<script lang="ts">
import { useI18n } from "$lib/i18n";
import { enqueueOfflineAction, getCachedBook, saveCachedBook } from "$lib/offline/reader-cache";
import { type EpubChapter, parseEpubArchive } from "$lib/reader/epub";
import { ROUTES } from "$lib/constants/routes";
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/svelte/dialog";
import Button from "./Button.svelte";
import ReaderHighlightsDrawer from "./ReaderHighlightsDrawer.svelte";

interface Props {
	isOpen: boolean;
	clubId: string;
	bookTitle: string;
	bookAuthor?: string;
	epubUrl: string;
	cacheKey: string;
	currentUserId?: string | null;
	initialPage?: number;
	totalPages?: number;
	initialChapters?: EpubChapter[];
	onclose?: () => void;
	onpagechange?: (page: number, totalPages: number) => void;
}

const {
	isOpen = false,
	clubId,
	bookTitle,
	bookAuthor = "",
	epubUrl,
	cacheKey,
	currentUserId = null,
	initialPage = 1,
	totalPages = 100,
	initialChapters,
	onclose,
	onpagechange,
}: Props = $props();

const { t } = useI18n();

let chapters = $state<EpubChapter[]>([]);
let chapterIndex = $state(0);
let fontSize = $state(18);
let lineHeight = $state(1.7);
let dyslexiaSpacing = $state(false);
let paperTone = $state<"theme" | "warm" | "night">("theme");
let showHighlights = $state(false);
let selectedQuote = $state("");
let isLoading = $state(false);
let isSavedOffline = $state(false);
let errorMessage = $state<string | null>(null);
let cachedBuffer = $state<ArrayBuffer | null>(null);

const activeChapter = $derived(chapters[chapterIndex] ?? null);
const estimatedPage = $derived.by(() => {
	if (chapters.length === 0) return Math.max(1, initialPage);
	const ratio = (chapterIndex + 1) / chapters.length;
	return Math.max(1, Math.min(totalPages, Math.round(ratio * totalPages)));
});

async function resolveBinaryUrl(sourceUrl: string): Promise<string> {
	if (!sourceUrl.startsWith("/api/")) return sourceUrl;
	const res = await fetch(sourceUrl);
	const data = (await res.json()) as { success?: boolean; downloadUrl?: string; error?: string };
	if (!res.ok || !data.success || !data.downloadUrl) {
		throw new Error(data.error || "Unable to fetch EPUB download URL");
	}
	return data.downloadUrl;
}

async function fetchEpubBytes(): Promise<Uint8Array> {
	const cached = await getCachedBook(cacheKey);
	if (cached) {
		isSavedOffline = true;
		cachedBuffer = cached.data;
		return new Uint8Array(cached.data);
	}
	const binaryUrl = await resolveBinaryUrl(epubUrl);
	const response = await fetch(binaryUrl);
	if (!response.ok) {
		throw new Error("Failed to download EPUB book");
	}
	const buffer = await response.arrayBuffer();
	cachedBuffer = buffer;
	return new Uint8Array(buffer);
}

async function loadEpub() {
	if (initialChapters && initialChapters.length > 0) {
		chapters = initialChapters;
		chapterIndex = 0;
		isLoading = false;
		return;
	}
	if (!epubUrl || typeof window === "undefined") return;

	isLoading = true;
	errorMessage = null;
	try {
		const bytes = await fetchEpubBytes();
		const parsed = parseEpubArchive(bytes);
		if (parsed.chapters.length === 0) {
			throw new Error("No readable chapters found in this EPUB");
		}
		chapters = parsed.chapters;
		const startingRatio = totalPages > 0 ? Math.max(0, Math.min(1, initialPage / totalPages)) : 0;
		chapterIndex = Math.min(
			parsed.chapters.length - 1,
			Math.max(0, Math.floor(startingRatio * parsed.chapters.length)),
		);
	} catch (err) {
		errorMessage = err instanceof Error ? err.message : "Failed to load EPUB book";
	} finally {
		isLoading = false;
	}
}

$effect(() => {
	if (isOpen) {
		loadEpub();
	}
});

function syncProgress(nextIndex: number) {
	chapterIndex = nextIndex;
	const nextPage = Math.max(
		1,
		Math.min(totalPages, Math.round(((nextIndex + 1) / Math.max(1, chapters.length)) * totalPages)),
	);
	onpagechange?.(nextPage, totalPages);
	if (typeof navigator !== "undefined" && !navigator.onLine) {
		enqueueOfflineAction(ROUTES.API_CLUB_PROGRESS(clubId), "POST", {
			currentPage: nextPage,
			totalPages,
		}).catch(() => {});
	}
}

function handlePrevChapter() {
	if (chapterIndex > 0) syncProgress(chapterIndex - 1);
}

function handleNextChapter() {
	if (chapterIndex < chapters.length - 1) syncProgress(chapterIndex + 1);
}

async function handleSaveOffline() {
	if (!cachedBuffer) return;
	const ok = await saveCachedBook(cacheKey, cachedBuffer, "application/epub+zip");
	if (ok) isSavedOffline = true;
}

function handleSelectParagraph(paragraph: string) {
	selectedQuote = paragraph.slice(0, 500);
	showHighlights = true;
}
</script>

<Dialog
	open={isOpen}
	onOpenChange={(next) => {
		if (!next) onclose?.();
	}}
>
	<DialogBackdrop class="booklub-epub-backdrop" />
	<DialogContent class="booklub-epub-dialog" aria-label={`EPUB Reader: ${bookTitle}`}>
		<div class="epub-shell">
			<header class="epub-toolbar">
				<div class="toolbar-group">
					<Button variant="neutral" size="sm" onclick={onclose} ariaLabel={t("common_close")}>
						{t("common_close")}
					</Button>
					<div class="title-stack">
						<DialogTitle class="epub-title">{bookTitle}</DialogTitle>
						{#if bookAuthor}
							<span class="epub-author">{bookAuthor}</span>
						{/if}
					</div>
				</div>

				<div class="toolbar-group controls-row">
					<label class="font-control">
						<span class="control-label">{t("epub_font_size")}</span>
						<input
							type="range"
							min="14"
							max="26"
							step="1"
							bind:value={fontSize}
							aria-label={t("epub_font_size")}
						/>
						<span class="control-val">{fontSize}px</span>
					</label>

					<button
						type="button"
						class="pill-toggle"
						class:active={dyslexiaSpacing}
						aria-pressed={dyslexiaSpacing}
						onclick={() => (dyslexiaSpacing = !dyslexiaSpacing)}
					>
						{t("epub_dyslexia_mode")}
					</button>

					<div class="tone-group" role="group" aria-label={t("epub_paper_tone")}>
						<button
							type="button"
							class="pill-toggle"
							class:active={paperTone === "theme"}
							onclick={() => (paperTone = "theme")}
						>
							{t("epub_tone_theme")}
						</button>
						<button
							type="button"
							class="pill-toggle"
							class:active={paperTone === "warm"}
							onclick={() => (paperTone = "warm")}
						>
							{t("epub_tone_warm")}
						</button>
						<button
							type="button"
							class="pill-toggle"
							class:active={paperTone === "night"}
							onclick={() => (paperTone = "night")}
						>
							{t("epub_tone_night")}
						</button>
					</div>

					<Button
						variant={isSavedOffline ? "green" : "neutral"}
						size="sm"
						disabled={!cachedBuffer || isSavedOffline}
						onclick={handleSaveOffline}
					>
						{isSavedOffline ? t("reader_saved_offline") : t("reader_save_offline")}
					</Button>

					<Button
						variant={showHighlights ? "purple" : "neutral"}
						size="sm"
						onclick={() => (showHighlights = !showHighlights)}
					>
						{t("highlights_title")}
					</Button>
				</div>
			</header>

			<div class="epub-workspace">
				<div class={`epub-viewport tone-${paperTone}`}>
					{#if isLoading}
						<p class="reader-status">{t("epub_loading")}</p>
					{:else if errorMessage}
						<div class="error-box" role="alert">
							<p>{errorMessage}</p>
							<Button variant="purple" size="sm" onclick={loadEpub}>{t("epub_retry")}</Button>
						</div>
					{:else if activeChapter}
						<article
							class="chapter-article"
							class:dyslexia={dyslexiaSpacing}
							style={`font-size: ${fontSize}px; line-height: ${dyslexiaSpacing ? 2 : lineHeight};`}
						>
							<div class="chapter-header">
								<h2 class="chapter-heading">{activeChapter.title}</h2>
								<span class="chapter-counter">
									{chapterIndex + 1} / {chapters.length} (p. {estimatedPage})
								</span>
							</div>

							<p class="quote-hint">{t("epub_click_to_highlight")}</p>

							{#each activeChapter.paragraphs as paragraph, index (`${activeChapter.id}-${index}`)}
								<button
									type="button"
									class="paragraph-btn"
									onclick={() => handleSelectParagraph(paragraph)}
								>
									{paragraph}
								</button>
							{/each}

							<nav class="chapter-nav" aria-label="Chapter navigation">
								<Button
									variant="neutral"
									size="md"
									disabled={chapterIndex <= 0}
									onclick={handlePrevChapter}
								>
									&larr; {t("epub_prev_chapter")}
								</Button>
								<select
									class="chapter-select"
									aria-label={t("epub_jump_chapter")}
									value={chapterIndex}
									onchange={(e) => syncProgress(Number((e.currentTarget as HTMLSelectElement).value))}
								>
									{#each chapters as chapter, idx (chapter.id)}
										<option value={idx}>{idx + 1}. {chapter.title}</option>
									{/each}
								</select>
								<Button
									variant="purple"
									size="md"
									disabled={chapterIndex >= chapters.length - 1}
									onclick={handleNextChapter}
								>
									{t("epub_next_chapter")} &rarr;
								</Button>
							</nav>
						</article>
					{/if}
				</div>

				{#if showHighlights}
					<ReaderHighlightsDrawer
						{clubId}
						currentPage={estimatedPage}
						{currentUserId}
						prefillQuote={selectedQuote}
						onclearprefill={() => (selectedQuote = "")}
					/>
				{/if}
			</div>
		</div>
	</DialogContent>
</Dialog>

<style>
	:global(.booklub-epub-backdrop) {
		position: fixed;
		inset: 0;
		background-color: var(--bg-primary);
	}

	:global(.booklub-epub-dialog) {
		position: fixed;
		inset: 0;
		width: 100vw;
		height: 100vh;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: none;
		background-color: var(--bg-primary);
		color: var(--text-primary);
	}

	.epub-shell {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.epub-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		padding: 10px 16px;
		background-color: var(--bg-surface);
		border-bottom: var(--border-chunky);
	}

	.toolbar-group {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.title-stack {
		display: flex;
		flex-direction: column;
	}

	:global(.epub-title) {
		margin: 0;
		font-size: 0.95rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-primary);
	}

	.epub-author {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--text-muted);
	}

	.font-control {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.78rem;
		font-weight: 800;
	}

	.control-label {
		color: var(--text-muted);
		text-transform: uppercase;
	}

	.control-val {
		min-width: 36px;
	}

	.tone-group {
		display: inline-flex;
		gap: 4px;
	}

	.pill-toggle {
		min-height: 34px;
		padding: 4px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-size: 0.78rem;
		font-weight: 800;
		cursor: pointer;
	}

	.pill-toggle.active {
		background-color: var(--brand-primary);
		color: var(--brand-text);
	}

	.epub-workspace {
		flex: 1;
		display: flex;
		min-height: 0;
		overflow: hidden;
	}

	.epub-viewport {
		flex: 1;
		overflow-y: auto;
		padding: 28px 20px 64px;
		background-color: var(--bg-primary);
		color: var(--text-primary);
	}

	.epub-viewport.tone-warm {
		background-color: #f6eedc;
		color: #2b2118;
	}

	.epub-viewport.tone-night {
		background-color: #121520;
		color: #e6ebf5;
	}

	.chapter-article {
		max-width: 68ch;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.chapter-article.dyslexia {
		letter-spacing: 0.06em;
		word-spacing: 0.16em;
	}

	.chapter-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
		border-bottom: 2px solid currentColor;
		padding-bottom: 10px;
	}

	.chapter-heading {
		margin: 0;
		font-size: 1.45em;
		font-weight: 800;
	}

	.chapter-counter {
		font-size: 0.8rem;
		font-weight: 800;
		opacity: 0.75;
		white-space: nowrap;
	}

	.quote-hint {
		margin: 0;
		font-size: 0.8rem;
		font-weight: 700;
		opacity: 0.7;
	}

	.paragraph-btn {
		text-align: left;
		background: transparent;
		border: 2px solid transparent;
		border-radius: var(--radius-sm);
		padding: 6px 8px;
		margin: 0 -8px;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	.paragraph-btn:hover,
	.paragraph-btn:focus-visible {
		border-color: var(--brand-primary);
		background-color: rgba(111, 66, 193, 0.08);
	}

	.chapter-nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		margin-top: 24px;
		padding-top: 16px;
		border-top: 2px solid currentColor;
	}

	.chapter-select {
		min-height: 44px;
		padding: 6px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-weight: 800;
		max-width: 240px;
	}

	.reader-status,
	.error-box {
		text-align: center;
		padding: 48px 16px;
		font-weight: 800;
	}

	@media (max-width: 900px) {
		.epub-workspace {
			flex-direction: column;
		}
	}
</style>
