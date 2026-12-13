<script lang="ts">
import { useI18n } from "$lib/i18n";
import type { ReadingCycle } from "$lib/types/cycle";
import Button from "./Button.svelte";
import Card from "./Card.svelte";

interface UserProgress {
	page: number;
	total: number;
	percent: number;
}

interface Props {
	activeCycle: ReadingCycle;
	countdownString: string;
	userProgress: UserProgress | null;
	onopenpdf: () => void;
	onopenprogress?: () => void;
	onopenreview: () => void;
	onopensocial: () => void;
}

const {
	activeCycle,
	countdownString,
	userProgress,
	onopenpdf,
	onopenprogress,
	onopenreview,
	onopensocial,
}: Props = $props();
const { t } = useI18n();
</script>

<section class="hero-section" aria-labelledby="active-book-title">
	<Card padding="lg" ribbon={true} class="hero-card">
		<div class="hero-layout">
			<div class="hero-pedestal">
				<div class="hero-cover-container">
					{#if activeCycle.book.coverUrl}
						<img
							src={activeCycle.book.coverUrl}
							alt={activeCycle.book.title}
							class="hero-cover-img"
						/>
					{:else}
						<div class="hero-cover-placeholder" aria-hidden="true">
							<svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>
						</div>
					{/if}
				</div>
			</div>

			<div class="hero-details">
				<div class="hero-top-badges">
					<span class="status-pill active">{t("hero_active_cycle")}</span>
					<span class="status-pill countdown">
						{countdownString}
					</span>
				</div>

				<h2 id="active-book-title" class="book-main-title">
					{activeCycle.book.title}
				</h2>

				<p class="book-main-authors">
					{t("hero_by_authors", { authors: activeCycle.book.authors.join(", ") })}
				</p>

				{#if activeCycle.book.description}
					<p class="book-description">
						{activeCycle.book.description}
					</p>
				{/if}

				{#if userProgress}
					<div class="progress-bar-container">
						<div class="progress-labels">
							<span class="progress-label-text">{t("hero_your_progress")}</span>
							<span class="progress-pages">{t("hero_progress_pages", { page: userProgress.page, total: userProgress.total, percent: userProgress.percent })}</span>
						</div>
						<div class="progress-track" role="progressbar" aria-valuenow={userProgress.page} aria-valuemin={0} aria-valuemax={userProgress.total}>
							<div class="progress-fill" style="width: {userProgress.percent}%;"></div>
						</div>
					</div>
				{/if}

				<div class="hero-action-pad">
					{#if activeCycle.pdfKey}
						<Button variant="red" shape="triangle" size="md" fullWidth onclick={onopenpdf}>
							{activeCycle.pdfKey.endsWith(".epub") ? t("hero_read_epub") : t("hero_read_pdf")}
						</Button>
					{:else}
						<Button variant="red" shape="triangle" size="md" fullWidth disabled>
							{t("hero_no_book_file")}
						</Button>
					{/if}

					{#if onopenprogress}
						<Button variant="blue" shape="diamond" size="md" fullWidth onclick={onopenprogress}>
							{t("hero_update_progress")}
						</Button>
					{/if}

					<Button variant="yellow" shape="circle" size="md" fullWidth onclick={onopenreview}>
						{t("hero_rate_review")}
					</Button>

					<Button variant="green" shape="square" size="md" fullWidth onclick={onopensocial}>
						{t("hero_share_card")}
					</Button>
				</div>

				{#if activeCycle.book.buyUrl}
					<div class="hero-secondary-row">
						<a
							href={activeCycle.book.buyUrl}
							target="_blank"
							rel="noopener noreferrer"
							class="action-link-btn"
						>
							{t("hero_explore_buy")} &rarr;
						</a>
					</div>
				{/if}
			</div>
		</div>
	</Card>
</section>

<style>
	:global(.hero-card) {
		width: 100%;
	}

	.hero-layout {
		display: flex;
		gap: 32px;
		align-items: center;
	}

	.hero-pedestal {
		position: relative;
		padding: 14px;
		border-radius: var(--radius-lg);
		background: radial-gradient(circle at center, rgba(255, 166, 2, 0.24) 0%, rgba(70, 23, 143, 0.08) 70%, transparent 100%);
		flex-shrink: 0;
	}

	.hero-cover-container {
		width: 156px;
		height: 232px;
		flex-shrink: 0;
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		overflow: hidden;
		background-color: var(--bg-surface-elevated);
		box-shadow: 0 8px 0 var(--border-color);
		transform: rotate(-2deg);
		transition: transform 180ms var(--ease-out);
	}

	@media (hover: hover) and (pointer: fine) {
		.hero-pedestal:hover .hero-cover-container {
			transform: rotate(0deg) translateY(-3px);
		}
	}

	.hero-cover-img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.hero-cover-placeholder {
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 3rem;
	}

	.hero-details {
		display: flex;
		flex-direction: column;
		gap: 12px;
		flex: 1;
		min-width: 0;
	}

	.hero-top-badges {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.status-pill {
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.8rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		padding: 4px 10px;
		border-radius: var(--radius-sm);
		border: 2px solid var(--border-color);
	}

	.status-pill.active {
		background-color: var(--brand-primary);
		color: #ffffff;
		border-color: var(--brand-shadow);
	}

	.status-pill.countdown {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border-color: var(--color-yellow-shadow);
	}

	.book-main-title {
		font-family: var(--font-display);
		font-size: 2.1rem;
		font-weight: 800;
		letter-spacing: -0.02em;
		color: var(--text-primary);
		margin: 0;
		line-height: 1.15;
	}

	.book-main-authors {
		font-family: var(--font-sans);
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--text-muted);
		margin: 0;
	}

	.book-description {
		font-family: var(--font-sans);
		font-size: 0.95rem;
		color: var(--text-primary);
		line-height: 1.5;
		margin: 0;
		max-width: 680px;
	}

	.progress-bar-container {
		display: flex;
		flex-direction: column;
		gap: 6px;
		max-width: 480px;
		margin-top: 4px;
	}

	.progress-labels {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-family: var(--font-sans);
		font-size: 0.85rem;
		font-weight: 800;
	}

	.progress-label-text {
		color: var(--text-primary);
		text-transform: uppercase;
	}

	.progress-pages {
		color: var(--brand-primary);
	}

	.progress-track {
		height: 18px;
		background-color: var(--bg-surface-elevated);
		border: var(--border-chunky);
		border-radius: 999px;
		overflow: hidden;
	}

	.progress-fill {
		height: 100%;
		background: repeating-linear-gradient(
			-45deg,
			var(--color-green-base),
			var(--color-green-base) 10px,
			#32a814 10px,
			#32a814 20px
		);
		transition: width 300ms var(--ease-out);
	}

	.hero-action-pad {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
		margin-top: 10px;
	}

	.hero-secondary-row {
		display: flex;
		align-items: center;
		margin-top: 6px;
	}

	.action-link-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 10px 18px;
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		box-shadow: 0 4px 0 var(--border-color);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.9rem;
		text-decoration: none;
		transition: transform 0.08s ease;
	}

	.action-link-btn:hover {
		transform: translateY(-2px);
	}

	@media (max-width: 768px) {
		.hero-layout {
			flex-direction: column;
			align-items: center;
			text-align: center;
		}

		.hero-details {
			align-items: center;
		}

		.hero-top-badges {
			justify-content: center;
		}

		.progress-bar-container,
		.hero-action-pad {
			width: 100%;
		}

		.hero-action-pad {
			grid-template-columns: 1fr;
		}

		.hero-secondary-row {
			justify-content: center;
		}

		.book-main-title {
			font-size: 1.65rem;
		}
	}
</style>
