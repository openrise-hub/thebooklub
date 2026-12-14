<script lang="ts">
import Button from "$lib/components/Button.svelte";
import Card from "$lib/components/Card.svelte";
import ClubPageHeader from "$lib/components/ClubPageHeader.svelte";
import HistoryArchiveModals from "$lib/components/HistoryArchiveModals.svelte";
import { STAR_MAX_RATING } from "$lib/constants/ratings";
import { ROUTES } from "$lib/constants/routes";
import { useI18n } from "$lib/i18n";
import type { ArchivedReadingCycle } from "$lib/types/cycle";
import type { PageData } from "./$types";

const { data }: { data: PageData } = $props();
const i18n = useI18n();
const t = i18n.t;

let selectedCycleForReviews = $state<ArchivedReadingCycle | null>(null);
let selectedCycleForDiscussions = $state<ArchivedReadingCycle | null>(null);
let viewMode = $state<"shelf" | "list">("shelf");
let isWrappedOpen = $state(false);

const shelfBooks = $derived(
	data.pastCycles.map((cycle) => ({
		id: cycle.id,
		title: cycle.book.title,
		authors: cycle.book.authors,
		pageCount: cycle.book.pageCount ?? 0,
		coverUrl: cycle.book.coverUrl,
		averageRating: cycle.averageRating ?? 0,
		totalReviews: cycle.totalReviews ?? cycle.reviews?.length ?? 0,
		endDate: cycle.endDate,
	})),
);

function openCycleReviewsById(cycleId: string) {
	selectedCycleForReviews = data.pastCycles.find((c) => c.id === cycleId) ?? null;
}

function openCycleDiscussionsById(cycleId: string) {
	selectedCycleForDiscussions = data.pastCycles.find((c) => c.id === cycleId) ?? null;
}

const totalBooksRead = $derived(data.pastCycles.length);

const averageClubScore = $derived.by(() => {
	if (data.pastCycles.length === 0) return 0;
	const sum = data.pastCycles.reduce((acc, cycle) => acc + (cycle.averageRating ?? 0), 0);
	return Number((sum / data.pastCycles.length).toFixed(1));
});

const totalArchivedReviews = $derived.by(() => {
	return data.pastCycles.reduce((acc, cycle) => acc + (cycle.totalReviews ?? 0), 0);
});

function formatDate(timestamp: number): string {
	const date = new Date(timestamp);
	return date.toLocaleDateString(i18n.locale === "es" ? "es-ES" : "en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone: "UTC",
	});
}

function formatDateRange(startDate: number, endDate: number): string {
	return `${formatDate(startDate)} - ${formatDate(endDate)}`;
}
</script>

<svelte:head>
	<title>{data.club.name} - {t("history_title")}</title>
</svelte:head>

<div class="history-page">
	<ClubPageHeader clubName={data.club.name} stackedTitle={false}>
		{#snippet leading()}
			<a href={ROUTES.CLUB_DASHBOARD(data.club.id)} class="chunky-link-btn neutral-link sm-link">
				&larr; {t("history_back_to_club")}
			</a>
		{/snippet}

		{#snippet badges()}
			<span class="badge history-badge">{t("history_title")}</span>
		{/snippet}
	</ClubPageHeader>

	<main id="main-content" class="history-main" tabindex="-1">
		<div class="history-content">
			<div class="page-intro">
				<div class="intro-text-group">
					<h2 class="page-title">{t("history_past_cycles_heading")}</h2>
					<p class="page-subtitle">
						{t("history_page_subtitle")}
					</p>
				</div>

				{#if data.pastCycles.length > 0}
					<div class="stats-ribbon">
						<div class="stat-card">
							<span class="stat-value">{totalBooksRead}</span>
							<span class="stat-label">{t("history_books_read")}</span>
						</div>
						<div class="stat-card">
							<span class="stat-value star-stat">
								<svg class="star-icon-svg" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
								{averageClubScore}
							</span>
							<span class="stat-label">{t("history_avg_rating")}</span>
						</div>
						<div class="stat-card">
							<span class="stat-value">{totalArchivedReviews}</span>
							<span class="stat-label">{t("history_reviews_label")}</span>
						</div>
					</div>
				{/if}
			</div>

			{#if data.pastCycles.length === 0}
				<Card padding="lg" class="empty-state-card">
					<div class="empty-state-content">
						<div class="empty-icon-box" aria-hidden="true">
							<svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>
						</div>
						<h3 class="empty-title">{t("history_empty_heading")}</h3>
						<p class="empty-description">
							{t("history_empty_desc")}
						</p>
						<a href={ROUTES.CLUB_DASHBOARD(data.club.id)} class="chunky-link-btn purple-link">
							{t("history_go_dashboard")}
						</a>
					</div>
				</Card>
			{:else}
				<div class="history-toolbar">
					<div class="view-toggle" role="group" aria-label={t("bookshelf_view_aria")}>
						<Button
							variant={viewMode === "shelf" ? "purple" : "neutral"}
							size="sm"
							onclick={() => (viewMode = "shelf")}
						>
							{t("bookshelf_view_shelf")}
						</Button>
						<Button
							variant={viewMode === "list" ? "purple" : "neutral"}
							size="sm"
							onclick={() => (viewMode = "list")}
						>
							{t("bookshelf_view_list")}
						</Button>
					</div>

					<Button variant="yellow" size="sm" onclick={() => (isWrappedOpen = true)}>
						{t("wrapped_open_btn")}
					</Button>
				</div>

				{#if viewMode === "shelf"}
					{#await import("$lib/components/VisualBookshelf.svelte") then { default: VisualBookshelf }}
						<VisualBookshelf
							books={shelfBooks}
							onselectreviews={openCycleReviewsById}
							onselectdiscussions={openCycleDiscussionsById}
						/>
					{/await}
				{:else}
				<div class="cycles-list">
					{#each data.pastCycles as cycle (cycle.id)}
						<Card padding="lg" class="cycle-archive-card">
							<div class="cycle-layout">
								<div class="cover-container">
									{#if cycle.book.coverUrl}
										<img
											src={cycle.book.coverUrl}
											alt={cycle.book.title}
											class="cover-image"
										/>
									{:else}
										<div class="cover-placeholder" aria-hidden="true">
											<svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>
										</div>
									{/if}
								</div>

								<div class="cycle-details">
									<div class="cycle-badges">
										<span class="badge cadence-tag">
											{t("history_cycle_label", { cadence: cycle.cadence === "weekly" ? t("cadence_weekly") : cycle.cadence === "monthly" ? t("cadence_monthly") : t("cadence_custom") })}
										</span>
										<span class="badge status-tag" class:purged={cycle.status === "purged"}>
											{cycle.status === "purged" ? t("history_pdf_purged") : t("cadence_status_completed")}
										</span>
										<span class="badge date-tag">
											{formatDateRange(cycle.startDate, cycle.endDate)}
										</span>
									</div>

									<h3 class="book-title">{cycle.book.title}</h3>
									<p class="book-authors">{t("hero_by_authors", { authors: cycle.book.authors.join(", ") })}</p>

									{#if cycle.book.description}
										<p class="book-description">{cycle.book.description}</p>
									{/if}

									<div class="score-summary-bar">
										<div class="score-pill">
											<svg class="star-icon-svg" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
											<span class="score-number">
												{cycle.averageRating?.toFixed(1) ?? "N/A"}
											</span>
											<span class="score-max">/ {STAR_MAX_RATING.toFixed(1)}</span>
										</div>

										<span class="review-count-text">
											{t("history_member_reviews_count", { count: cycle.totalReviews ?? (cycle.reviews?.length ?? 0) })}
										</span>
									</div>

									<div class="cycle-actions">
										<Button
											variant="yellow"
											size="md"
											onclick={() => (selectedCycleForReviews = cycle)}
										>
											{t("history_read_reviews", { count: cycle.reviews?.length ?? cycle.totalReviews ?? 0 })}
										</Button>

										<Button
											variant="neutral"
											size="md"
											onclick={() => (selectedCycleForDiscussions = cycle)}
										>
											{t("history_view_discussion_archive", { count: cycle.discussions?.length ?? 0 })}
										</Button>

										{#if cycle.book.buyUrl}
											<a
												href={cycle.book.buyUrl}
												target="_blank"
												rel="noopener noreferrer"
												class="chunky-link-btn neutral-link"
											>
												{t("history_book_info")} &rarr;
											</a>
										{/if}
									</div>
								</div>
							</div>
						</Card>
					{/each}
				</div>
				{/if}

				{#await import("$lib/components/TasteDnaPanel.svelte") then { default: TasteDnaPanel }}
					<TasteDnaPanel dna={data.tasteDna} />
				{/await}
			{/if}
		</div>
	</main>
</div>

{#if isWrappedOpen}
	{#await import("$lib/components/WrappedModal.svelte") then { default: WrappedModal }}
		<WrappedModal
			isOpen={isWrappedOpen}
			clubName={data.club.name}
			slides={data.wrappedSlides}
			onclose={() => (isWrappedOpen = false)}
		/>
	{/await}
{/if}

<HistoryArchiveModals
	reviewsCycle={selectedCycleForReviews}
	discussionsCycle={selectedCycleForDiscussions}
	{formatDate}
	onclosereviews={() => (selectedCycleForReviews = null)}
	onclosediscussions={() => (selectedCycleForDiscussions = null)}
/>

<style>
	.history-page {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		background: transparent;
		color: var(--text-primary);
	}

	.chunky-link-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 10px 18px;
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.95rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		text-decoration: none;
		transition: transform 140ms var(--ease-out), box-shadow 140ms var(--ease-out);
	}

	.chunky-link-btn.sm-link {
		padding: 8px 14px;
		font-size: 0.85rem;
		border-radius: var(--radius-sm);
	}

	.chunky-link-btn.neutral-link {
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		box-shadow: 0 4px 0 var(--border-color);
	}

	.chunky-link-btn.purple-link {
		background-color: var(--brand-primary);
		color: var(--brand-text);
		box-shadow: 0 6px 0 var(--brand-shadow);
	}

	.chunky-link-btn:active {
		transform: translateY(2px) scale(0.98);
	}

	.badge {
		font-family: var(--font-sans);
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		padding: 3px 8px;
		border-radius: var(--radius-sm);
		border: 1.5px solid var(--border-color);
	}

	.history-badge {
		background-color: var(--brand-primary);
		color: #ffffff;
		border-color: var(--brand-shadow);
	}

	.history-main {
		flex: 1;
		padding: 32px 20px;
	}

	.history-content {
		max-width: 1140px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 28px;
	}

	.page-intro {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 24px;
		flex-wrap: wrap;
	}

	.intro-text-group {
		display: flex;
		flex-direction: column;
		gap: 6px;
		max-width: 600px;
	}

	.page-title {
		font-family: var(--font-display);
		font-size: 2.1rem;
		font-weight: 800;
		letter-spacing: -0.02em;
		text-transform: uppercase;
		color: var(--text-on-stage);
		text-shadow: 0 3px 0 rgba(0, 0, 0, 0.28);
		margin: 0;
	}

	.page-subtitle {
		font-family: var(--font-sans);
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-on-stage-muted);
		margin: 0;
		line-height: 1.5;
	}

	.stats-ribbon {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	.stat-card {
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		box-shadow: 0 4px 0 var(--border-color);
		padding: 10px 18px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		min-width: 100px;
	}

	.stat-value {
		font-family: var(--font-sans);
		font-size: 1.35rem;
		font-weight: 800;
		color: var(--text-primary);
		display: flex;
		align-items: center;
		gap: 4px;
	}

	.stat-label {
		font-family: var(--font-sans);
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
		letter-spacing: 0.04em;
	}

	.cycles-list {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.history-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}

	.view-toggle {
		display: flex;
		gap: 8px;
	}

	:global(.cycle-archive-card) {
		width: 100%;
	}

	.cycle-layout {
		display: flex;
		gap: 24px;
		align-items: flex-start;
	}

	.cover-container {
		width: 130px;
		height: 195px;
		flex-shrink: 0;
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		overflow: hidden;
		background-color: var(--bg-surface-elevated);
		box-shadow: 0 4px 0 var(--border-color);
	}

	.cover-image {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.cover-placeholder {
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text-muted);
	}

	.cycle-details {
		display: flex;
		flex-direction: column;
		gap: 10px;
		flex: 1;
		min-width: 0;
	}

	.cycle-badges {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.cadence-tag {
		background-color: var(--color-purple-base);
		color: #ffffff;
		border-color: var(--color-purple-shadow);
	}

	.status-tag {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
		border-color: var(--color-green-shadow);
	}

	.status-tag.purged {
		background-color: var(--bg-surface-elevated);
		color: var(--text-muted);
		border-color: var(--border-color);
	}

	.date-tag {
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		border-color: var(--border-color);
	}

	.book-title {
		font-family: var(--font-sans);
		font-size: 1.5rem;
		font-weight: 800;
		letter-spacing: -0.01em;
		color: var(--text-primary);
		margin: 0;
		line-height: 1.2;
	}

	.book-authors {
		font-family: var(--font-sans);
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-muted);
		margin: 0;
	}

	.book-description {
		font-family: var(--font-sans);
		font-size: 0.9rem;
		color: var(--text-primary);
		line-height: 1.5;
		margin: 0;
		max-width: 720px;
	}

	.score-summary-bar {
		display: flex;
		align-items: center;
		gap: 12px;
		margin: 4px 0;
		flex-wrap: wrap;
	}

	.score-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border: 2px solid var(--color-yellow-shadow);
		padding: 4px 10px;
		border-radius: var(--radius-sm);
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.95rem;
	}

	.score-number {
		color: var(--color-yellow-text);
	}

	.score-max {
		font-size: 0.75rem;
		opacity: 0.8;
	}

	.star-icon-svg {
		display: inline-block;
		vertical-align: middle;
		flex-shrink: 0;
	}

	.review-count-text {
		font-family: var(--font-sans);
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--text-muted);
	}

	.cycle-actions {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-top: 6px;
		flex-wrap: wrap;
	}

	.empty-state-content {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 14px;
		padding: 48px 20px;
	}

	.empty-icon-box {
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--brand-primary);
	}

	.empty-title {
		font-family: var(--font-sans);
		font-size: 1.5rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-primary);
		margin: 0;
	}

	.empty-description {
		font-family: var(--font-sans);
		font-size: 0.95rem;
		color: var(--text-muted);
		max-width: 480px;
		margin: 0;
		line-height: 1.5;
	}

	@media (max-width: 768px) {
		.cycle-layout {
			flex-direction: column;
			align-items: center;
			text-align: center;
		}

		.cycle-details {
			align-items: center;
		}

		.cycle-badges {
			justify-content: center;
		}

		.score-summary-bar {
			justify-content: center;
		}

		.cycle-actions {
			justify-content: center;
			width: 100%;
		}

		:global(.cycle-actions button),
		.cycle-actions .chunky-link-btn {
			width: 100%;
		}

		.page-intro {
			flex-direction: column;
			align-items: stretch;
		}

		.stats-ribbon {
			justify-content: space-between;
			width: 100%;
		}

		.stat-card {
			flex: 1;
		}
	}
</style>
