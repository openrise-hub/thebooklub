<script lang="ts">
import { ROUTES } from "$lib/constants/routes";
import { useI18n } from "$lib/i18n";
import type { ClubMemberRole } from "$lib/server/auth";
import { toast } from "@ui-sdk/svelte/toast";
import { onMount } from "svelte";
import Button from "./Button.svelte";
import SpoilerText from "./SpoilerText.svelte";

interface WikiEntry {
	id: string;
	userId: string;
	username: string;
	category: "character" | "place" | "term" | "quote";
	title: string;
	content: string;
	pageReference: number;
	createdAt: number;
}

interface Props {
	clubId: string;
	currentUserId: string | null;
	userRole: ClubMemberRole;
	currentReadingPage: number;
	totalPages: number;
}

const { clubId, currentUserId, userRole, currentReadingPage, totalPages }: Props = $props();
const { t } = useI18n();

let entries = $state<WikiEntry[]>([]);
let isLoading = $state(true);
let activeCategory = $state<"all" | WikiEntry["category"]>("all");
let category = $state<WikiEntry["category"]>("character");
let title = $state("");
let content = $state("");
let pageReference = $state(0);
let isSubmitting = $state(false);
let errorMessage = $state<string | null>(null);

const isStaff = $derived(userRole === "admin" || userRole === "moderator");
const filteredEntries = $derived(
	activeCategory === "all" ? entries : entries.filter((e) => e.category === activeCategory),
);

async function loadWiki() {
	isLoading = true;
	try {
		const res = await fetch(ROUTES.API_CLUB_WIKI(clubId));
		const data = await res.json();
		if (res.ok && data.success) {
			entries = data.entries ?? [];
		}
	} finally {
		isLoading = false;
	}
}

async function handleCreateEntry(event: SubmitEvent) {
	event.preventDefault();
	if (isSubmitting || !title.trim() || !content.trim()) return;
	isSubmitting = true;
	errorMessage = null;

	try {
		const res = await fetch(ROUTES.API_CLUB_WIKI(clubId), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				category,
				title: title.trim(),
				content: content.trim(),
				pageReference,
			}),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			errorMessage = data.error || t("common_error");
			return;
		}
		entries = [data.entry, ...entries];
		title = "";
		content = "";
		pageReference = currentReadingPage;
		toast.success(t("wiki_entry_added"));
	} catch {
		errorMessage = t("common_error");
	} finally {
		isSubmitting = false;
	}
}

async function handleDeleteEntry(entryId: string) {
	const res = await fetch(ROUTES.API_CLUB_WIKI(clubId), {
		method: "DELETE",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ entryId }),
	});
	const data = await res.json();
	if (res.ok && data.success) {
		entries = entries.filter((e) => e.id !== entryId);
		toast.success(t("wiki_entry_deleted"));
	}
}

onMount(() => {
	pageReference = currentReadingPage;
	loadWiki();
});
</script>

<div class="wiki-panel">
	<div class="wiki-header">
		<div>
			<h3 class="wiki-heading">{t("wiki_title")}</h3>
			<p class="wiki-subtitle">{t("wiki_subtitle")}</p>
		</div>

		<div class="category-chips" role="group" aria-label={t("wiki_filter_aria")}>
			{#each ["all", "character", "place", "term", "quote"] as cat (cat)}
				<button
					type="button"
					class="chip-btn"
					class:active={activeCategory === cat}
					aria-pressed={activeCategory === cat}
					onclick={() => (activeCategory = cat as typeof activeCategory)}
				>
					{cat}
				</button>
			{/each}
		</div>
	</div>

	<form onsubmit={handleCreateEntry} class="wiki-composer">
		<div class="composer-row">
			<label class="field-group">
				<span class="field-label">{t("wiki_category_label")}</span>
				<select bind:value={category} class="field-input">
					<option value="character">Character</option>
					<option value="place">Place</option>
					<option value="term">Glossary Term</option>
					<option value="quote">Favorite Quote</option>
				</select>
			</label>
			<label class="field-group">
				<span class="field-label">{t("wiki_title_label")}</span>
				<input
					type="text"
					bind:value={title}
					maxlength="100"
					placeholder="e.g. Paul Atreides"
					class="field-input"
					required
				/>
			</label>
			<label class="field-group">
				<span class="field-label">{t("discussions_page_reference")}</span>
				<input
					type="number"
					min="0"
					max={totalPages}
					bind:value={pageReference}
					class="field-input"
				/>
			</label>
		</div>

		<label class="field-group">
			<span class="field-label">{t("wiki_content_label")}</span>
			<textarea
				bind:value={content}
				rows="2"
				maxlength="1000"
				placeholder={t("wiki_content_placeholder")}
				class="field-input"
				required
			></textarea>
		</label>

		{#if errorMessage}
			<div class="status-error" role="alert">{errorMessage}</div>
		{/if}

		<div>
			<Button type="submit" variant="purple" size="sm" disabled={isSubmitting}>
				{isSubmitting ? t("common_loading") : t("wiki_add_button")}
			</Button>
		</div>
	</form>

	{#if isLoading}
		<p class="empty-copy">{t("common_loading")}</p>
	{:else if filteredEntries.length === 0}
		<div class="empty-box">
			<p class="empty-copy">{t("wiki_empty_copy")}</p>
		</div>
	{:else}
		<div class="wiki-grid">
			{#each filteredEntries as entry (entry.id)}
				<article class="wiki-card">
					<div class="wiki-card-top">
						<div class="wiki-tags">
							<span class="cat-badge cat-{entry.category}">{entry.category}</span>
							<span class="page-badge">
								{entry.pageReference === 0 ? "Book-wide" : `Page ${entry.pageReference}`}
							</span>
						</div>
						{#if currentUserId === entry.userId || isStaff}
							<button
								type="button"
								class="delete-btn"
								onclick={() => handleDeleteEntry(entry.id)}
								aria-label="Delete {entry.title}"
							>
								&times;
							</button>
						{/if}
					</div>

					<h4 class="entry-title">{entry.title}</h4>

					<SpoilerText
						content={entry.content}
						pageReference={entry.pageReference}
						currentUserPage={currentReadingPage}
					/>

					<span class="entry-author">Pinned by {entry.username}</span>
				</article>
			{/each}
		</div>
	{/if}
</div>

<style>
	.wiki-panel {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.wiki-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 12px;
		flex-wrap: wrap;
	}

	.wiki-heading {
		margin: 0;
		font-size: 1.25rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.wiki-subtitle {
		margin: 4px 0 0;
		font-size: 0.9rem;
		color: var(--text-muted);
	}

	.category-chips {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
	}

	.chip-btn {
		min-height: 40px;
		padding: 6px 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-weight: 800;
		font-size: 0.78rem;
		text-transform: uppercase;
		cursor: pointer;
	}

	.chip-btn.active {
		background-color: var(--brand-primary);
		color: #ffffff;
	}

	.wiki-composer {
		padding: 16px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-md);
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.composer-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
		gap: 10px;
	}

	.field-group {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.field-label {
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.field-input {
		padding: 8px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-weight: 700;
	}

	.wiki-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 14px;
	}

	.wiki-card {
		padding: 14px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-md);
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.wiki-card-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
	}

	.wiki-tags {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
	}

	.cat-badge,
	.page-badge {
		font-size: 0.7rem;
		font-weight: 800;
		text-transform: uppercase;
		padding: 2px 7px;
		border-radius: 4px;
		border: 1.5px solid var(--border-color);
	}

	.cat-character {
		background-color: var(--brand-primary);
		color: #ffffff;
	}

	.cat-place {
		background-color: var(--color-blue-base);
		color: var(--color-blue-text);
	}

	.cat-term {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
	}

	.cat-quote {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
	}

	.page-badge {
		background-color: var(--bg-surface);
		color: var(--text-muted);
	}

	.delete-btn {
		min-width: 34px;
		min-height: 34px;
		border: 1.5px solid var(--border-color);
		border-radius: 4px;
		background-color: var(--bg-surface);
		color: var(--color-red-base);
		font-weight: 800;
		cursor: pointer;
	}

	.entry-title {
		margin: 0;
		font-size: 1rem;
		font-weight: 800;
		color: var(--text-primary);
	}

	.entry-author {
		font-size: 0.75rem;
		color: var(--text-muted);
		font-weight: 700;
	}

	.empty-box {
		padding: 24px;
		text-align: center;
		border: 2px dashed var(--border-color);
		border-radius: var(--radius-md);
	}

	.empty-copy {
		margin: 0;
		color: var(--text-muted);
		font-weight: 700;
	}

	.status-error {
		padding: 8px 12px;
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-weight: 700;
		font-size: 0.85rem;
	}
</style>
