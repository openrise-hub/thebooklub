<script lang="ts">
import { ROUTES } from "#lib/constants/routes.ts";
import { DEFAULT_ZOOM, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "#lib/constants/storage.ts";
import { STORAGE_KEYS } from "#lib/constants/ui.ts";
import { useI18n } from "#lib/i18n/index.ts";
import { enqueueOfflineAction, getCachedBook, saveCachedBook } from "#lib/offline/reader-cache.ts";
import { Dialog, DialogBackdrop, DialogContent } from "@ui-sdk/svelte/dialog";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { onDestroy, onMount, untrack } from "svelte";
import Button from "./Button.svelte";
import PdfToolbar from "./PdfToolbar.svelte";
import ReaderHighlightsDrawer from "./ReaderHighlightsDrawer.svelte";

interface PdfPageProxy {
	getViewport: (options: { scale: number }) => {
		width: number;
		height: number;
	};
	render: (options: {
		canvasContext: CanvasRenderingContext2D;
		viewport: { width: number; height: number };
	}) => RenderTask;
}

interface PdfDocumentProxy {
	numPages: number;
	getPage: (pageNumber: number) => Promise<PdfPageProxy>;
	destroy?: () => Promise<void> | void;
}

interface PdfLoadingTask {
	promise: Promise<PdfDocumentProxy>;
	destroy?: () => Promise<void> | void;
}

interface RenderTask {
	promise: Promise<void>;
	cancel: () => void;
}

interface Props {
	isOpen: boolean;
	clubId: string;
	bookTitle: string;
	bookAuthor?: string;
	pdfUrl: string;
	cacheKey?: string;
	currentUserId?: string | null;
	initialPage?: number;
	totalPages?: number;
	onclose?: () => void;
	onpagechange?: (page: number, totalPages: number) => void;
}

const {
	isOpen = false,
	clubId,
	bookTitle,
	bookAuthor = "",
	pdfUrl,
	cacheKey = "",
	currentUserId = null,
	initialPage = 1,
	totalPages = 1,
	onclose,
	onpagechange,
}: Props = $props();
const { t } = useI18n();

let currentPage = $state(1);
let numPages = $state(1);
let zoomLevel = $state(DEFAULT_ZOOM);
let isFitToWidth = $state(false);
let isFullscreen = $state(false);
let isLoading = $state(true);
let errorMessage = $state<string | null>(null);
let pageInputValue = $state("1");
let showHighlights = $state(false);
let isSavedOffline = $state(false);
let canSaveOffline = $state(false);
let cachedPdfBytes: ArrayBuffer | null = null;

let viewerContainer = $state<HTMLDivElement | null>(null);
let canvasElement = $state<HTMLCanvasElement | null>(null);
let pdfDoc: PdfDocumentProxy | null = null;
let activeLoadingTask: PdfLoadingTask | null = null;
let renderTask: RenderTask | null = null;
let activeAbortController: AbortController | null = null;

function clampPage(page: number, max: number): number {
	if (Number.isNaN(page) || page < 1) return 1;
	if (page > max) return max;
	return Math.floor(page);
}

function clampZoom(zoom: number): number {
	return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number(zoom.toFixed(2))));
}

function savePageToStorage(page: number) {
	if (typeof window === "undefined") return;
	try {
		localStorage.setItem(STORAGE_KEYS.READER_PAGE(clubId), String(page));
	} catch {
		return;
	}
}

function getStoredPage(fallbackPage: number): number {
	if (typeof window === "undefined") return fallbackPage;
	try {
		const stored = localStorage.getItem(STORAGE_KEYS.READER_PAGE(clubId));
		if (stored) {
			const parsed = Number.parseInt(stored, 10);
			if (!Number.isNaN(parsed) && parsed >= 1) return parsed;
		}
	} catch {
		return fallbackPage;
	}
	return fallbackPage;
}

function cleanupPdfResources() {
	if (activeAbortController) {
		activeAbortController.abort();
		activeAbortController = null;
	}
	if (renderTask) {
		renderTask.cancel();
		renderTask = null;
	}
	if (activeLoadingTask) {
		activeLoadingTask.destroy?.();
		activeLoadingTask = null;
	}
	if (pdfDoc) {
		pdfDoc.destroy?.();
		pdfDoc = null;
	}
}

async function resolveBinaryPdfUrl(sourceUrl: string, signal: AbortSignal): Promise<string> {
	if (!sourceUrl.startsWith("/api/")) {
		return sourceUrl;
	}
	const res = await fetch(sourceUrl, { signal });
	const data = (await res.json()) as { success?: boolean; downloadUrl?: string; error?: string };
	if (!res.ok || !data.success || !data.downloadUrl) {
		throw new Error(data.error || "Unable to fetch PDF download URL");
	}
	return data.downloadUrl;
}

async function resolvePdfSource(
	sourceUrl: string,
	signal: AbortSignal,
): Promise<{ url?: string; data?: Uint8Array }> {
	if (cacheKey) {
		const cached = await getCachedBook(cacheKey);
		if (cached) {
			isSavedOffline = true;
			canSaveOffline = true;
			cachedPdfBytes = cached.data;
			return { data: new Uint8Array(cached.data.slice(0)) };
		}
	}
	const binaryUrl = await resolveBinaryPdfUrl(sourceUrl, signal);
	if (cacheKey && !binaryUrl.startsWith("https://mock-r2.local/")) {
		try {
			const res = await fetch(binaryUrl, { signal });
			if (res.ok) {
				const buf = await res.arrayBuffer();
				cachedPdfBytes = buf;
				canSaveOffline = true;
				return { data: new Uint8Array(buf.slice(0)) };
			}
		} catch {
			return { url: binaryUrl };
		}
	}
	return { url: binaryUrl };
}

async function handleSaveOffline() {
	if (!cacheKey || !cachedPdfBytes) return;
	const saved = await saveCachedBook(cacheKey, cachedPdfBytes, "application/pdf");
	if (saved) isSavedOffline = true;
}

async function loadPdfDocument(startPage: number) {
	if (!pdfUrl || typeof window === "undefined") return;

	cleanupPdfResources();
	isLoading = true;
	errorMessage = null;

	const controller = new AbortController();
	activeAbortController = controller;

	try {
		const source = await resolvePdfSource(pdfUrl, controller.signal);
		if (controller.signal.aborted) return;

		const pdfjsLib = await import("pdfjs-dist");
		pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

		const loadingTask = pdfjsLib.getDocument(source) as unknown as PdfLoadingTask;
		activeLoadingTask = loadingTask;

		const doc = await loadingTask.promise;
		if (controller.signal.aborted) {
			doc.destroy?.();
			return;
		}

		pdfDoc = doc;
		numPages = doc.numPages;

		const storedPage = getStoredPage(startPage);
		currentPage = clampPage(storedPage, numPages);
		pageInputValue = String(currentPage);

		await renderCurrentPage();
	} catch (err) {
		if (err instanceof DOMException && err.name === "AbortError") {
			return;
		}
		errorMessage = err instanceof Error ? err.message : "Failed to load PDF document";
		isLoading = false;
	}
}

async function renderCurrentPage() {
	if (!pdfDoc || !canvasElement || typeof window === "undefined") {
		isLoading = false;
		return;
	}

	isLoading = true;

	try {
		if (renderTask) {
			renderTask.cancel();
			renderTask = null;
		}

		const page = await pdfDoc.getPage(currentPage);
		const canvas = canvasElement;
		const context = canvas.getContext("2d");

		if (!context) {
			throw new Error("Failed to get 2D canvas rendering context");
		}

		let scale = zoomLevel;
		if (isFitToWidth && viewerContainer) {
			const containerWidth = viewerContainer.clientWidth - 48;
			const unscaledViewport = page.getViewport({ scale: 1.0 });
			scale = Math.max(ZOOM_MIN, containerWidth / unscaledViewport.width);
		}

		const pixelRatio = window.devicePixelRatio || 1;
		const viewport = page.getViewport({ scale: scale * pixelRatio });

		canvas.width = viewport.width;
		canvas.height = viewport.height;
		canvas.style.width = `${viewport.width / pixelRatio}px`;
		canvas.style.height = `${viewport.height / pixelRatio}px`;

		const task = page.render({
			canvasContext: context,
			viewport,
		});
		renderTask = task;
		await task.promise;

		isLoading = false;
		pageInputValue = String(currentPage);
		savePageToStorage(currentPage);
		onpagechange?.(currentPage, numPages);
		if (typeof navigator !== "undefined" && !navigator.onLine) {
			enqueueOfflineAction(ROUTES.API_CLUB_PROGRESS(clubId), "POST", {
				currentPage,
				totalPages: numPages,
			}).catch(() => {});
		}
	} catch (err: unknown) {
		const errorObj = err as { name?: string };
		if (errorObj?.name !== "RenderingCancelledException") {
			errorMessage = "Failed to render document page. Please retry.";
			isLoading = false;
		}
	}
}

function goToPage(targetPage: number) {
	const clamped = clampPage(targetPage, numPages);
	if (clamped === currentPage) {
		pageInputValue = String(currentPage);
		return;
	}
	currentPage = clamped;
	pageInputValue = String(clamped);
	renderCurrentPage();
}

function handlePrevPage() {
	if (currentPage > 1) {
		goToPage(currentPage - 1);
	}
}

function handleNextPage() {
	if (currentPage < numPages) {
		goToPage(currentPage + 1);
	}
}

function handlePageInputSubmit(event: Event) {
	event.preventDefault();
	const parsed = Number.parseInt(pageInputValue, 10);
	if (!Number.isNaN(parsed)) {
		goToPage(parsed);
	} else {
		pageInputValue = String(currentPage);
	}
}

function handleZoomIn() {
	isFitToWidth = false;
	zoomLevel = clampZoom(zoomLevel + ZOOM_STEP);
	renderCurrentPage();
}

function handleZoomOut() {
	isFitToWidth = false;
	zoomLevel = clampZoom(zoomLevel - ZOOM_STEP);
	renderCurrentPage();
}

function handleToggleFitToWidth() {
	isFitToWidth = !isFitToWidth;
	renderCurrentPage();
}

function handleToggleFullscreen() {
	if (typeof document === "undefined") return;

	if (!document.fullscreenElement) {
		viewerContainer?.requestFullscreen?.().catch(() => {});
		isFullscreen = true;
	} else {
		document.exitFullscreen?.().catch(() => {});
		isFullscreen = false;
	}
}

function handleFullscreenChange() {
	if (typeof document !== "undefined") {
		isFullscreen = Boolean(document.fullscreenElement);
	}
}

function handleKeydown(event: KeyboardEvent) {
	if (!isOpen) return;

	if (event.key === "Escape") {
		if (isFullscreen && typeof document !== "undefined") {
			document.exitFullscreen?.().catch(() => {});
		} else {
			onclose?.();
		}
		return;
	}

	if (document.activeElement?.tagName === "INPUT") return;

	if (event.key === "ArrowLeft" || event.key === "PageUp") {
		handlePrevPage();
	} else if (event.key === "ArrowRight" || event.key === "PageDown") {
		handleNextPage();
	}
}

function handleRetryFromBeginning() {
	currentPage = 1;
	pageInputValue = "1";
	loadPdfDocument(1);
}

$effect(() => {
	const open = isOpen;
	const targetUrl = pdfUrl;
	if (open && targetUrl) {
		const startPage = untrack(() => initialPage);
		const startTotal = untrack(() => totalPages);
		currentPage = startPage;
		numPages = startTotal;
		pageInputValue = String(startPage);
		loadPdfDocument(startPage);
		return () => {
			cleanupPdfResources();
		};
	}
	cleanupPdfResources();
});

onMount(() => {
	if (typeof document !== "undefined") {
		document.addEventListener("fullscreenchange", handleFullscreenChange);
	}
});

onDestroy(() => {
	if (typeof document !== "undefined") {
		document.removeEventListener("fullscreenchange", handleFullscreenChange);
	}
	cleanupPdfResources();
});
</script>

<svelte:window onkeydown={handleKeydown} />

<Dialog
	open={isOpen}
	onOpenChange={(next) => {
		if (!next) onclose?.();
	}}
>
	<DialogBackdrop class="booklub-pdf-backdrop" />
	<DialogContent class="booklub-pdf-dialog" aria-label={`PDF Reader: ${bookTitle}`}>
		<div class="pdf-viewer-overlay" bind:this={viewerContainer}>
			<PdfToolbar
				{bookTitle}
				{bookAuthor}
				{currentPage}
				{numPages}
				bind:pageInputValue
				{zoomLevel}
				{isFitToWidth}
				{isFullscreen}
				{isLoading}
				{showHighlights}
				{isSavedOffline}
				{canSaveOffline}
				{onclose}
				onprevpage={handlePrevPage}
				onnextpage={handleNextPage}
				onpagesubmit={handlePageInputSubmit}
				onzoomin={handleZoomIn}
				onzoomout={handleZoomOut}
				ontogglefit={handleToggleFitToWidth}
				ontogglefullscreen={handleToggleFullscreen}
				ontogglehighlights={() => (showHighlights = !showHighlights)}
				onsaveoffline={cacheKey ? handleSaveOffline : undefined}
			/>

			<div class="reader-workspace">
				<div class="reader-canvas-container">
					{#if errorMessage}
						<div class="reader-error-card">
							<div class="error-icon" aria-hidden="true">
								<svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>
							</div>
							<h3 class="error-title">Document Error</h3>
							<p class="error-description">{errorMessage}</p>
							<div class="error-actions">
								<Button variant="purple" size="md" onclick={handleRetryFromBeginning}>
									Reload Document from Page 1
								</Button>
								{#if onclose}
									<Button variant="neutral" size="md" onclick={onclose}>
										{t("common_close")}
									</Button>
								{/if}
							</div>
						</div>
					{:else}
						<div class="canvas-scroll-viewport">
							<div class="canvas-wrapper" class:loading={isLoading}>
								<canvas bind:this={canvasElement} class="pdf-canvas"></canvas>
								{#if isLoading}
									<div class="canvas-loading-spinner" aria-label="Rendering page...">
										<div class="chunky-spinner"></div>
										<span class="loading-text">Loading Page {currentPage}...</span>
									</div>
								{/if}
							</div>
						</div>
					{/if}
				</div>

				{#if showHighlights}
					<ReaderHighlightsDrawer
						{clubId}
						{currentPage}
						{currentUserId}
					/>
				{/if}
			</div>
		</div>
	</DialogContent>
</Dialog>

<style>
	:global(.booklub-pdf-backdrop) {
		position: fixed;
		inset: 0;
		background-color: var(--bg-surface-elevated);
	}

	:global(.booklub-pdf-dialog) {
		position: fixed;
		inset: 0;
		width: 100vw;
		height: 100vh;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: none;
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		overscroll-behavior: contain;
	}

	.pdf-viewer-overlay {
		width: 100%;
		height: 100%;
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.reader-workspace {
		flex: 1;
		min-height: 0;
		display: flex;
		overflow: hidden;
	}

	.reader-canvas-container {
		flex: 1;
		overflow: hidden;
		display: flex;
		align-items: center;
		justify-content: center;
		position: relative;
		background-color: var(--bg-surface-elevated);
	}

	@media (max-width: 900px) {
		.reader-workspace {
			flex-direction: column;
		}
	}

	.canvas-scroll-viewport {
		width: 100%;
		height: 100%;
		overflow: auto;
		display: flex;
		justify-content: center;
		padding: 24px;
	}

	.canvas-wrapper {
		position: relative;
		border: var(--border-chunky);
		border-radius: var(--radius-sm);
		box-shadow: 0 8px 0 var(--border-color);
		background-color: #ffffff;
		margin: auto;
		display: inline-block;
	}

	.pdf-canvas {
		display: block;
	}

	.canvas-loading-spinner {
		position: absolute;
		inset: 0;
		background-color: rgba(0, 0, 0, 0.4);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
		z-index: 10;
	}

	.chunky-spinner {
		width: 36px;
		height: 36px;
		border: 4px solid #ffffff;
		border-top-color: var(--brand-primary);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	.loading-text {
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.9rem;
		color: #ffffff;
		text-shadow: 0 2px 0 rgba(0, 0, 0, 0.8);
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	.reader-error-card {
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		box-shadow: 0 6px 0 var(--border-color);
		padding: 32px 24px;
		max-width: 480px;
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 12px;
	}

	.error-icon {
		color: var(--color-red-base);
	}

	.error-title {
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 1.25rem;
		color: var(--text-primary);
		margin: 0;
	}

	.error-description {
		font-family: var(--font-sans);
		font-size: 0.9rem;
		color: var(--text-muted);
		margin: 0;
		line-height: 1.5;
	}

	.error-actions {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-top: 8px;
		flex-wrap: wrap;
		justify-content: center;
	}
</style>
