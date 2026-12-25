<script lang="ts">
import { ROUTES } from "#lib/constants/routes.ts";
import { useI18n } from "#lib/i18n/index.ts";
import { enqueueOfflineAction } from "#lib/offline/reader-cache.ts";
import Avatar from "./Avatar.svelte";
import Button from "./Button.svelte";

export interface ReaderHighlightItem {
	id: string;
	userId: string;
	username: string;
	avatarUrl: string | null;
	pageNumber: number;
	quote: string;
	note: string | null;
	color: string;
	reactions: Record<string, string[]>;
	createdAt: number;
}

interface Props {
	clubId: string;
	currentPage: number;
	currentUserId?: string | null;
	prefillQuote?: string;
	onclearprefill?: () => void;
}

const {
	clubId,
	currentPage,
	currentUserId = null,
	prefillQuote = "",
	onclearprefill,
}: Props = $props();

const { t } = useI18n();
const EMOJIS = ["🔥", "💡", "🤯", "❤️"] as const;
const COLORS = ["yellow", "purple", "blue", "green"] as const;

let highlights = $state<ReaderHighlightItem[]>([]);
let lockedFutureCount = $state(0);
let filterScope = $state<"page" | "all">("page");
let quoteInput = $state("");
let noteInput = $state("");
let selectedColor = $state<(typeof COLORS)[number]>("yellow");
let isLoading = $state(false);
let isSubmitting = $state(false);
let feedback = $state<string | null>(null);
let errorMessage = $state<string | null>(null);

$effect(() => {
	if (prefillQuote) {
		quoteInput = prefillQuote.slice(0, 500);
	}
});

async function fetchHighlights(page: number, scope: "page" | "all") {
	if (!clubId) return;
	isLoading = true;
	errorMessage = null;
	try {
		const query = scope === "page" ? `?page=${page}` : "";
		const res = await fetch(`${ROUTES.API_CLUB_HIGHLIGHTS(clubId)}${query}`);
		const data = await res.json();
		if (!res.ok || !data.success) {
			errorMessage = data.error || t("highlights_load_error");
			return;
		}
		highlights = data.highlights ?? [];
		lockedFutureCount = data.lockedFutureCount ?? 0;
	} catch {
		errorMessage = t("highlights_offline_notice");
	} finally {
		isLoading = false;
	}
}

$effect(() => {
	const page = currentPage;
	const scope = filterScope;
	fetchHighlights(page, scope);
});

async function handleSubmit(event: SubmitEvent) {
	event.preventDefault();
	const trimmedQuote = quoteInput.trim();
	if (!trimmedQuote || isSubmitting) return;

	isSubmitting = true;
	feedback = null;
	errorMessage = null;

	const payload = {
		pageNumber: currentPage,
		quote: trimmedQuote,
		note: noteInput.trim(),
		color: selectedColor,
	};

	try {
		const res = await fetch(ROUTES.API_CLUB_HIGHLIGHTS(clubId), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(payload),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			errorMessage = data.error || t("highlights_save_error");
			return;
		}
		highlights = [data.highlight, ...highlights];
		quoteInput = "";
		noteInput = "";
		onclearprefill?.();
		feedback = t("highlights_saved");
	} catch {
		await enqueueOfflineAction(ROUTES.API_CLUB_HIGHLIGHTS(clubId), "POST", payload);
		quoteInput = "";
		noteInput = "";
		onclearprefill?.();
		feedback = t("highlights_queued_offline");
	} finally {
		isSubmitting = false;
	}
}

async function handleToggleReaction(highlightId: string, emoji: string) {
	try {
		const res = await fetch(ROUTES.API_CLUB_HIGHLIGHTS(clubId), {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ highlightId, emoji }),
		});
		const data = await res.json();
		if (res.ok && data.success) {
			highlights = highlights.map((item) =>
				item.id === highlightId ? { ...item, reactions: data.reactions } : item,
			);
		}
	} catch {
		await enqueueOfflineAction(ROUTES.API_CLUB_HIGHLIGHTS(clubId), "PATCH", {
			highlightId,
			emoji,
		});
	}
}

async function handleDelete(highlightId: string) {
	try {
		const res = await fetch(ROUTES.API_CLUB_HIGHLIGHTS(clubId), {
			method: "DELETE",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ highlightId }),
		});
		if (res.ok) {
			highlights = highlights.filter((item) => item.id !== highlightId);
		}
	} catch {
		errorMessage = t("highlights_delete_error");
	}
}
</script>

<aside class="highlights-drawer" aria-label={t("highlights_title")}>
	<div class="drawer-header">
		<div class="drawer-title-group">
			<h3 class="drawer-title">{t("highlights_title")}</h3>
			<span class="page-pill">p. {currentPage}</span>
		</div>
		<div class="scope-switch" role="group" aria-label={t("highlights_filter_aria")}>
			<button
				type="button"
				class="scope-btn"
				class:active={filterScope === "page"}
				onclick={() => (filterScope = "page")}
			>
				{t("highlights_this_page")}
			</button>
			<button
				type="button"
				class="scope-btn"
				class:active={filterScope === "all"}
				onclick={() => (filterScope = "all")}
			>
				{t("highlights_all_unlocked")}
			</button>
		</div>
	</div>

	{#if lockedFutureCount > 0}
		<div class="spoiler-shield-banner" role="status">
			{t("highlights_locked_count", { count: lockedFutureCount })}
		</div>
	{/if}

	<form class="highlight-composer" onsubmit={handleSubmit}>
		<label class="field-block">
			<span class="field-label">{t("highlights_quote_label")}</span>
			<textarea
				class="field-textarea"
				rows="2"
				maxlength="500"
				placeholder={t("highlights_quote_placeholder")}
				bind:value={quoteInput}
				required
			></textarea>
		</label>

		<label class="field-block">
			<span class="field-label">{t("highlights_note_label")}</span>
			<input
				type="text"
				class="field-input"
				maxlength="500"
				placeholder={t("highlights_note_placeholder")}
				bind:value={noteInput}
			/>
		</label>

		<div class="composer-footer">
			<div class="color-swatches" role="radiogroup" aria-label={t("highlights_color_aria")}>
				{#each COLORS as color (color)}
					<button
						type="button"
						class={`color-swatch swatch-${color}`}
						class:selected={selectedColor === color}
						aria-label={color}
						aria-checked={selectedColor === color}
						role="radio"
						onclick={() => (selectedColor = color)}
					></button>
				{/each}
			</div>
			<Button type="submit" variant="purple" size="sm" disabled={isSubmitting || !quoteInput.trim()}>
				{isSubmitting ? t("highlights_saving") : t("highlights_add_btn")}
			</Button>
		</div>
	</form>

	{#if errorMessage}
		<div class="status-msg error" role="alert">{errorMessage}</div>
	{/if}
	{#if feedback}
		<div class="status-msg ok" role="status">{feedback}</div>
	{/if}

	<div class="highlights-list">
		{#if isLoading}
			<div class="skeleton-stack" aria-busy="true" aria-label={t("highlights_loading")}>
				{#each [1, 2] as item (item)}
					<div class="highlight-card skeleton-card">
						<div class="card-meta">
							<span class="skeleton-block skel-avatar"></span>
							<span class="skeleton-block skel-name"></span>
						</div>
						<span class="skeleton-block skel-line"></span>
						<span class="skeleton-block skel-line short"></span>
					</div>
				{/each}
			</div>
		{:else if highlights.length === 0}
			<p class="empty-copy">{t("highlights_empty")}</p>
		{:else}
			{#each highlights as item (item.id)}
				<article class="highlight-card">
					<div class="card-meta">
						<div class="author-row">
							<Avatar src={item.avatarUrl ?? undefined} username={item.username} alt={item.username} size="sm" />
							<span class="author-name">{item.username}</span>
						</div>
						<div class="meta-right">
							<span class="mini-page">p. {item.pageNumber}</span>
							{#if currentUserId && item.userId === currentUserId}
								<button
									type="button"
									class="delete-btn"
									aria-label={t("highlights_delete_aria")}
									onclick={() => handleDelete(item.id)}
								>
									×
								</button>
							{/if}
						</div>
					</div>
					<blockquote class="highlight-quote">"{item.quote}"</blockquote>
					{#if item.note}
						<p class="highlight-note">{item.note}</p>
					{/if}
					<div class="reactions-bar">
						{#each EMOJIS as emoji (emoji)}
							{@const users = item.reactions[emoji] ?? []}
							{@const reacted = currentUserId ? users.includes(currentUserId) : false}
							<button
								type="button"
								class="reaction-chip"
								class:reacted
								aria-pressed={reacted}
								onclick={() => handleToggleReaction(item.id, emoji)}
							>
								<span>{emoji}</span>
								{#if users.length > 0}
									<span class="reaction-count">{users.length}</span>
								{/if}
							</button>
						{/each}
					</div>
				</article>
			{/each}
		{/if}
	</div>
</aside>

<style>
	.highlights-drawer {
		width: 340px;
		max-width: 100%;
		height: 100%;
		background-color: var(--bg-surface);
		border-left: var(--border-chunky);
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 14px;
		overflow-y: auto;
		flex-shrink: 0;
	}

	.drawer-header {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.drawer-title-group {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.drawer-title {
		margin: 0;
		font-size: 0.95rem;
		font-weight: 800;
		color: var(--text-primary);
	}

	.page-pill {
		font-size: 0.75rem;
		font-weight: 800;
		padding: 2px 8px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
	}

	.scope-switch {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 6px;
	}

	.scope-btn {
		min-height: 36px;
		padding: 6px 8px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-muted);
		font-family: var(--font-sans);
		font-size: 0.78rem;
		font-weight: 800;
		cursor: pointer;
	}

	.scope-btn.active {
		background-color: var(--brand-primary);
		color: var(--brand-text);
	}

	.spoiler-shield-banner {
		padding: 8px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text-muted);
	}

	.highlight-composer {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-md);
		background-color: var(--bg-surface-elevated);
	}

	.field-block {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.field-label {
		font-size: 0.72rem;
		font-weight: 800;
		color: var(--text-muted);
	}

	.field-textarea,
	.field-input {
		width: 100%;
		padding: 8px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-size: 0.85rem;
	}

	.composer-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.color-swatches {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.color-swatch {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		border: 2px solid var(--border-color);
		cursor: pointer;
	}

	.color-swatch.selected {
		outline: 3px solid var(--brand-primary);
		outline-offset: 2px;
	}

	.swatch-yellow {
		background-color: var(--color-yellow-base);
	}
	.swatch-purple {
		background-color: var(--brand-primary);
	}
	.swatch-blue {
		background-color: var(--color-blue-base);
	}
	.swatch-green {
		background-color: var(--color-green-base);
	}

	.status-msg {
		padding: 8px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-size: 0.8rem;
		font-weight: 700;
	}

	.status-msg.error {
		background-color: var(--color-red-base);
		color: var(--color-red-text);
	}

	.status-msg.ok {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
	}

	.highlights-list {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.empty-copy {
		font-size: 0.85rem;
		color: var(--text-muted);
		text-align: center;
		margin: 12px 0;
	}

	.highlight-card {
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		padding: 10px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.skeleton-stack {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.skel-avatar {
		width: 24px;
		height: 24px;
		border-radius: 50%;
	}

	.skel-name {
		width: 96px;
		height: 12px;
	}

	.skel-line {
		width: 100%;
		height: 12px;
	}

	.skel-line.short {
		width: 72%;
	}

	.card-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.author-row,
	.meta-right {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.author-name {
		font-size: 0.8rem;
		font-weight: 800;
		color: var(--text-primary);
	}

	.mini-page {
		font-size: 0.72rem;
		font-weight: 800;
		color: var(--text-muted);
	}

	.delete-btn {
		border: none;
		background: transparent;
		color: var(--text-muted);
		font-size: 1.1rem;
		font-weight: 800;
		cursor: pointer;
		padding: 2px 6px;
	}

	.highlight-quote {
		margin: 0;
		padding-left: 10px;
		border-left: 3px solid var(--brand-primary);
		font-size: 0.86rem;
		font-weight: 700;
		font-style: italic;
		color: var(--text-primary);
		line-height: 1.4;
	}

	.highlight-note {
		margin: 0;
		font-size: 0.82rem;
		color: var(--text-muted);
		line-height: 1.35;
	}

	.reactions-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 2px;
	}

	.reaction-chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 3px 8px;
		border: 1.5px solid var(--border-color);
		border-radius: 999px;
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-size: 0.78rem;
		font-weight: 800;
		cursor: pointer;
	}

	.reaction-chip.reacted {
		background-color: var(--brand-primary);
		color: var(--brand-text);
	}

	.reaction-count {
		font-size: 0.72rem;
	}

	@media (max-width: 900px) {
		.highlights-drawer {
			width: 100%;
			height: 45vh;
			border-left: none;
			border-top: var(--border-chunky);
		}
	}
</style>
