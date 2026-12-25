<script lang="ts">
import { useI18n } from "#lib/i18n/index.ts";
import Button from "./Button.svelte";

export interface ShelfBookItem {
	id: string;
	title: string;
	authors: string[];
	pageCount: number;
	coverUrl: string | null;
	averageRating: number;
	totalReviews: number;
	endDate: number;
}

interface Props {
	books: ShelfBookItem[];
	onselectreviews?: (id: string) => void;
	onselectdiscussions?: (id: string) => void;
}

const { books, onselectreviews, onselectdiscussions }: Props = $props();
const { t } = useI18n();

let selectedId = $state<string | null>(null);

const selectedBook = $derived(books.find((b) => b.id === selectedId) ?? books[0] ?? null);

function getSpineWidth(pages: number): number {
	const safe = Math.max(120, Math.min(850, pages || 280));
	return Math.round(44 + ((safe - 120) / 730) * 34);
}

function getSpineHeight(pages: number): number {
	const safe = Math.max(120, Math.min(850, pages || 280));
	return Math.round(188 + ((safe - 120) / 730) * 44);
}

function getSpineTone(rating: number): string {
	if (rating >= 4.5) return "tone-gold";
	if (rating >= 3.8) return "tone-purple";
	if (rating >= 3.0) return "tone-blue";
	if (rating > 0) return "tone-coral";
	return "tone-green";
}
</script>

<div class="bookshelf-wrapper">
	{#if books.length === 0}
		<p class="empty-shelf">{t("bookshelf_empty")}</p>
	{:else}
		<div class="shelf-stage" role="list" aria-label={t("bookshelf_aria")}>
			<div class="spines-row">
				{#each books as book (book.id)}
					{@const isSelected = selectedBook?.id === book.id}
					<button
						type="button"
						class={`book-spine ${getSpineTone(book.averageRating)}`}
						class:selected={isSelected}
						style={`width: ${getSpineWidth(book.pageCount)}px; height: ${getSpineHeight(book.pageCount)}px;`}
						aria-pressed={isSelected}
						aria-label={`${book.title} - ${book.averageRating.toFixed(1)} stars`}
						onclick={() => (selectedId = book.id)}
					>
						<span class="spine-rating">{book.averageRating > 0 ? book.averageRating.toFixed(1) : "-"}</span>
						<span class="spine-title">{book.title}</span>
						<span class="spine-pages">{book.pageCount}p</span>
					</button>
				{/each}
			</div>
			<div class="shelf-plank" aria-hidden="true"></div>
		</div>

		{#if selectedBook}
			<article class="selected-book-card">
				<div class="selected-cover">
					{#if selectedBook.coverUrl}
						<img src={selectedBook.coverUrl} alt={selectedBook.title} class="cover-img" />
					{:else}
						<div class="cover-fallback" aria-hidden="true">
							{selectedBook.title.slice(0, 1)}
						</div>
					{/if}
				</div>
				<div class="selected-meta">
					<h3 class="selected-title">{selectedBook.title}</h3>
					<p class="selected-authors">{selectedBook.authors.join(", ")}</p>
					<div class="meta-pills">
						<span class="meta-pill star">★ {selectedBook.averageRating.toFixed(1)} / 5</span>
						<span class="meta-pill">{t("bookshelf_pages_count", { count: selectedBook.pageCount })}</span>
						<span class="meta-pill">{t("bookshelf_reviews_count", { count: selectedBook.totalReviews })}</span>
					</div>
					{#if onselectreviews || onselectdiscussions}
						<div class="selected-actions">
							{#if onselectreviews}
								<Button
									variant="yellow"
									size="sm"
									onclick={() => onselectreviews(selectedBook.id)}
								>
									{t("bookshelf_open_reviews")}
								</Button>
							{/if}
							{#if onselectdiscussions}
								<Button
									variant="neutral"
									size="sm"
									onclick={() => onselectdiscussions(selectedBook.id)}
								>
									{t("bookshelf_open_discussions")}
								</Button>
							{/if}
						</div>
					{/if}
				</div>
			</article>
		{/if}
	{/if}
</div>

<style>
	.bookshelf-wrapper {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.empty-shelf {
		text-align: center;
		color: var(--text-muted);
		font-weight: 700;
		padding: 24px;
	}

	.shelf-stage {
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		padding: 24px 18px 0;
		overflow-x: auto;
	}

	.spines-row {
		display: flex;
		align-items: flex-end;
		gap: 8px;
		min-height: 242px;
		padding: 8px 6px 0;
	}

	.book-spine {
		flex-shrink: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		padding: 10px 4px;
		border: var(--border-chunky);
		border-bottom: none;
		border-radius: 6px 6px 0 0;
		cursor: pointer;
		font-family: var(--font-sans);
		transition: transform 140ms ease;
	}

	.book-spine:hover {
		filter: brightness(1.06);
	}

	.book-spine.selected {
		transform: translateY(-10px);
	}

	.tone-gold {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
	}
	.tone-purple {
		background-color: var(--brand-primary);
		color: #ffffff;
	}
	.tone-blue {
		background-color: var(--color-blue-base);
		color: var(--color-blue-text);
	}
	.tone-green {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
	}
	.tone-coral {
		background-color: var(--color-red-base);
		color: var(--color-red-text);
	}

	.spine-rating {
		font-size: 0.72rem;
		font-weight: 800;
	}

	.spine-title {
		writing-mode: vertical-rl;
		transform: rotate(180deg);
		font-size: 0.8rem;
		font-weight: 800;
		max-height: 135px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.spine-pages {
		font-size: 0.65rem;
		font-weight: 800;
		opacity: 0.85;
	}

	.shelf-plank {
		height: 18px;
		margin: 0 -18px;
		background-color: #8b5a2b;
		border-top: var(--border-chunky);
		box-shadow: inset 0 -4px 0 rgba(0, 0, 0, 0.25);
	}

	.selected-book-card {
		display: flex;
		gap: 18px;
		align-items: center;
		padding: 16px;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		box-shadow: 0 4px 0 var(--border-color);
		flex-wrap: wrap;
	}

	.selected-cover {
		width: 78px;
		height: 114px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		overflow: hidden;
		flex-shrink: 0;
		background-color: var(--bg-surface-elevated);
	}

	.cover-img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.cover-fallback {
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 2rem;
		font-weight: 800;
		color: var(--brand-primary);
	}

	.selected-meta {
		display: flex;
		flex-direction: column;
		gap: 6px;
		flex: 1;
		min-width: 200px;
	}

	.selected-title {
		margin: 0;
		font-size: 1.2rem;
		font-weight: 800;
	}

	.selected-authors {
		margin: 0;
		color: var(--text-muted);
		font-weight: 700;
		font-size: 0.9rem;
	}

	.meta-pills,
	.selected-actions {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		margin-top: 4px;
	}

	.meta-pill {
		padding: 3px 10px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
		background-color: var(--bg-surface-elevated);
		font-size: 0.78rem;
		font-weight: 800;
	}

	.meta-pill.star {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
	}
</style>
