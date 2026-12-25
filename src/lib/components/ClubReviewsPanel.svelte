<script lang="ts">
import { formatRating } from "#lib/club/review.ts";
import { type AdvancedCriteriaKey, CRITERIA_METADATA } from "#lib/constants/ratings.ts";
import { useI18n } from "#lib/i18n/index.ts";
import type { Review } from "#lib/types/review.ts";
import Avatar from "./Avatar.svelte";
import Button from "./Button.svelte";
import ReviewBreakdown from "./ReviewBreakdown.svelte";

interface Props {
	reviewsList: Review[];
	criteriaAverages: Record<AdvancedCriteriaKey, number>;
	averageRating: number;
	totalReviewsCount: number;
	advancedReviews: boolean;
	onopenreview: () => void;
}

const {
	reviewsList,
	criteriaAverages,
	averageRating,
	totalReviewsCount,
	advancedReviews,
	onopenreview,
}: Props = $props();
const { t } = useI18n();
</script>

<div class="reviews-panel">
	<div class="reviews-header-card">
		<div class="reviews-score-summary">
			<div class="score-pill">
				<span class="score-icon" aria-hidden="true">
					<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
						<path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
					</svg>
				</span>
				<span class="score-number">{formatRating(averageRating)}</span>
				<span class="score-max">/ 5.0</span>
			</div>
			<div class="score-meta">
				<h3 class="reviews-title">{t("dashboard_club_reviews_title")}</h3>
				<p class="reviews-count">{t("dashboard_reviews_submitted", { count: totalReviewsCount })}</p>
			</div>
		</div>

		<Button variant="yellow" size="md" onclick={onopenreview}>
			{t("dashboard_rate_this_book")} &rarr;
		</Button>
	</div>

	{#if advancedReviews}
		<div class="rubric-breakdown-wrapper">
			<ReviewBreakdown {criteriaAverages} totalReviews={totalReviewsCount} />
		</div>
	{/if}

	<div class="reviews-list-section">
		<h4 class="member-reviews-heading">Member Reviews &amp; Ratings</h4>
		{#if reviewsList.length === 0}
			<div class="no-reviews-box">
				<p>No reviews submitted yet for this cycle. Be the first to review!</p>
			</div>
		{:else}
			<div class="reviews-cards-stack">
				{#each reviewsList as rev (rev.id)}
					<div class="review-item-card">
						<div class="review-item-header">
							<div class="reviewer-profile">
								<Avatar src={rev.avatarUrl} username={rev.username} alt={rev.username} size="sm" />
								<div class="reviewer-info">
									<span class="reviewer-username">{rev.username}</span>
									<span class="review-date">
										{new Date(rev.createdAt).toLocaleDateString()}
									</span>
								</div>
							</div>

							<div class="review-item-rating">
								<span class="star-mini-icon" aria-hidden="true">
									<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
										<path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
									</svg>
								</span>
								<span class="rating-val">{formatRating(rev.rating)}</span>
								<span class="rating-max">/ 5.0</span>
							</div>
						</div>

						{#if rev.criteria}
							<div class="review-criteria-pills">
								{#each Object.entries(rev.criteria) as [key, score]}
									<span class="criteria-pill">
										<span class="crit-name">{CRITERIA_METADATA[key as AdvancedCriteriaKey]?.label || key}:</span>
										<span class="crit-val">{score}/5</span>
									</span>
								{/each}
							</div>
						{/if}

						{#if rev.comment}
							<p class="review-comment-text">{rev.comment}</p>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.reviews-panel {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.reviews-header-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		background-color: var(--bg-surface-elevated);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		padding: 16px 20px;
		flex-wrap: wrap;
		gap: 16px;
	}

	.reviews-score-summary {
		display: flex;
		align-items: center;
		gap: 16px;
	}

	.score-pill {
		display: flex;
		align-items: center;
		gap: 6px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		padding: 6px 12px;
	}

	.score-icon {
		color: var(--color-yellow-base);
		display: flex;
		align-items: center;
	}

	.score-number {
		font-size: 1.4rem;
		font-weight: 800;
		color: var(--text-primary);
	}

	.score-max {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--text-muted);
	}

	.score-meta {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.reviews-title {
		font-size: 1.1rem;
		font-weight: 800;
		color: var(--text-primary);
		margin: 0;
	}

	.reviews-count {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-muted);
		margin: 0;
	}

	.rubric-breakdown-wrapper {
		margin-top: 4px;
	}

	.reviews-list-section {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: 8px;
	}

	.member-reviews-heading {
		font-size: 1.05rem;
		font-weight: 800;
		color: var(--text-primary);
		margin: 0;
	}

	.no-reviews-box {
		padding: 24px;
		text-align: center;
		background-color: var(--bg-surface-elevated);
		border: 2px dashed var(--border-color);
		border-radius: var(--radius-sm);
		color: var(--text-muted);
		font-weight: 600;
		font-size: 0.9rem;
	}

	.reviews-cards-stack {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.review-item-card {
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		padding: 14px 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.review-item-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	.reviewer-profile {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.reviewer-info {
		display: flex;
		flex-direction: column;
		gap: 1px;
	}

	.reviewer-username {
		font-weight: 800;
		font-size: 0.95rem;
		color: var(--text-primary);
	}

	.review-date {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--text-muted);
	}

	.review-item-rating {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: 4px;
		padding: 3px 8px;
	}

	.star-mini-icon {
		color: var(--color-yellow-base);
		display: flex;
		align-items: center;
	}

	.rating-val {
		font-weight: 800;
		font-size: 0.95rem;
		color: var(--text-primary);
	}

	.rating-max {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--text-muted);
	}

	.review-criteria-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.criteria-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 8px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: 4px;
		font-size: 0.75rem;
	}

	.crit-name {
		font-weight: 700;
		color: var(--text-muted);
	}

	.crit-val {
		font-weight: 800;
		color: var(--brand-primary);
	}

	.review-comment-text {
		font-size: 0.9rem;
		line-height: 1.5;
		color: var(--text-primary);
		margin: 0;
	}
</style>
