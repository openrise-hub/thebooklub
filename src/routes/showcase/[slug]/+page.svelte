<script lang="ts">
import Card from "$lib/components/Card.svelte";
import ClubPageHeader from "$lib/components/ClubPageHeader.svelte";
import VisualBookshelf from "$lib/components/VisualBookshelf.svelte";
import { ROUTES } from "$lib/constants/routes";
import { useI18n } from "$lib/i18n";
import type { PageData } from "./$types";

const { data }: { data: PageData } = $props();
const { t } = useI18n();
</script>

<svelte:head>
	<title>{data.showcase.name} - {t("showcase_public_badge")}</title>
</svelte:head>

<div class="showcase-page">
	<ClubPageHeader clubName={data.showcase.name}>
		{#snippet leading()}
			<a href={ROUTES.HOME} class="home-link">TheBookLub</a>
		{/snippet}
		{#snippet badges()}
			<span class="showcase-pill">{t("showcase_public_badge")}</span>
		{/snippet}
	</ClubPageHeader>

	<main id="main-content" class="showcase-main" tabindex="-1">
		<div class="showcase-container">
			<section class="showcase-stats">
				<div class="stat-tile">
					<span class="tile-val">{data.showcase.totalCompletedBooks}</span>
					<span class="tile-label">{t("history_books_read")}</span>
				</div>
				<div class="stat-tile">
					<span class="tile-val">{data.showcase.totalPagesRead.toLocaleString()}</span>
					<span class="tile-label">{t("showcase_pages_read")}</span>
				</div>
				<div class="stat-tile">
					<span class="tile-val">★ {data.showcase.averageClubRating.toFixed(1)}</span>
					<span class="tile-label">{t("history_avg_rating")}</span>
				</div>
				<div class="stat-tile">
					<span class="tile-val">{data.showcase.memberCount}</span>
					<span class="tile-label">{t("club_night_members")}</span>
				</div>
			</section>

			{#if data.showcase.currentlyReading}
				<Card padding="lg">
					<div class="current-read">
						<span class="now-pill">{t("showcase_currently_reading")}</span>
						<h2 class="current-title">{data.showcase.currentlyReading.title}</h2>
						<p class="current-authors">{data.showcase.currentlyReading.authors.join(", ")}</p>
					</div>
				</Card>
			{/if}

			<section class="shelf-section">
				<h2 class="section-heading">{t("showcase_shelf_heading")}</h2>
				<VisualBookshelf books={data.showcase.shelfBooks} />
			</section>
		</div>
	</main>
</div>

<style>
	.showcase-page {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		background: transparent;
		color: var(--text-primary);
	}

	.home-link {
		font-weight: 900;
		text-decoration: none;
		color: var(--brand-primary);
		text-transform: uppercase;
	}

	.showcase-pill {
		padding: 4px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--color-green-base);
		color: var(--color-green-text);
		font-size: 0.78rem;
		font-weight: 900;
		text-transform: uppercase;
	}

	.showcase-main {
		flex: 1;
		padding: 28px 16px 48px;
	}

	.showcase-container {
		max-width: 1040px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 24px;
	}

	.showcase-stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
		gap: 12px;
	}

	.stat-tile {
		padding: 16px;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		box-shadow: 0 4px 0 var(--border-color);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}

	.tile-val {
		font-size: 1.5rem;
		font-weight: 900;
	}

	.tile-label {
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.current-read {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.now-pill {
		align-self: flex-start;
		padding: 3px 10px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
		background-color: var(--brand-primary);
		color: #ffffff;
		font-size: 0.75rem;
		font-weight: 900;
		text-transform: uppercase;
	}

	.current-title {
		margin: 0;
		font-size: 1.45rem;
		font-weight: 900;
	}

	.current-authors {
		margin: 0;
		color: var(--text-muted);
		font-weight: 700;
	}

	.section-heading {
		margin: 0 0 12px;
		font-family: var(--font-display);
		font-size: 1.45rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-on-stage);
		text-shadow: 0 3px 0 rgba(0, 0, 0, 0.28);
	}
</style>
