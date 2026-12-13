<script lang="ts">
import { CRITERIA_MAX_SCORE, STAR_MAX_RATING } from "$lib/constants/ratings";
import { useI18n } from "$lib/i18n";
import type { ArchivedReadingCycle } from "$lib/types/cycle";
import Button from "./Button.svelte";
import Modal from "./Modal.svelte";

interface Props {
	reviewsCycle: ArchivedReadingCycle | null;
	discussionsCycle: ArchivedReadingCycle | null;
	formatDate: (timestamp: number) => string;
	onclosereviews: () => void;
	onclosediscussions: () => void;
}

const { reviewsCycle, discussionsCycle, formatDate, onclosereviews, onclosediscussions }: Props =
	$props();
const { t } = useI18n();
</script>

{#if reviewsCycle}
	<Modal
		isOpen={true}
		title={t("archive_reviews_title", { title: reviewsCycle.book.title })}
		onclose={onclosereviews}
	>
		<div class="reviews-modal-content">
			<div class="modal-summary-banner">
				<div class="banner-score">
					<svg class="star-icon-svg" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
					<span class="banner-number">
						{reviewsCycle.averageRating?.toFixed(1) ?? "N/A"}
					</span>
					<span class="banner-max">/ {STAR_MAX_RATING.toFixed(1)}</span>
				</div>
				<span class="banner-count">
					{t("archive_ratings_recorded", { count: reviewsCycle.totalReviews ?? 0 })}
				</span>
			</div>

			<div class="reviews-list">
				{#if reviewsCycle.reviews && reviewsCycle.reviews.length > 0}
					{#each reviewsCycle.reviews as review (review.id)}
						<div class="review-item">
							<div class="review-header">
								<div class="reviewer-identity">
									<img
										src={review.avatarUrl}
										alt={review.username}
										class="reviewer-avatar"
									/>
									<div class="reviewer-meta">
										<span class="reviewer-name">{review.username}</span>
										<span class="review-date">{formatDate(review.createdAt)}</span>
									</div>
								</div>

								<div class="reviewer-rating">
									<span class="star-pill">
										<svg class="star-icon-svg" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
										{review.rating.toFixed(1)}
									</span>
								</div>
							</div>

							{#if review.comment}
								<p class="review-comment">{review.comment}</p>
							{/if}

							{#if review.criteria}
								<div class="criteria-grid">
									<div class="criterion-item">
										<span class="criterion-name">{t("ratings_plot")}:</span>
										<span class="criterion-score">{review.criteria.plot} / {CRITERIA_MAX_SCORE}</span>
									</div>
									<div class="criterion-item">
										<span class="criterion-name">{t("ratings_characters")}:</span>
										<span class="criterion-score">{review.criteria.characters} / {CRITERIA_MAX_SCORE}</span>
									</div>
									<div class="criterion-item">
										<span class="criterion-name">{t("ratings_pacing")}:</span>
										<span class="criterion-score">{review.criteria.pacing} / {CRITERIA_MAX_SCORE}</span>
									</div>
									<div class="criterion-item">
										<span class="criterion-name">{t("ratings_writing")}:</span>
										<span class="criterion-score">{review.criteria.writing} / {CRITERIA_MAX_SCORE}</span>
									</div>
									<div class="criterion-item">
										<span class="criterion-name">{t("ratings_emotion")}:</span>
										<span class="criterion-score">{review.criteria.emotion} / {CRITERIA_MAX_SCORE}</span>
									</div>
								</div>
							{/if}
						</div>
					{/each}
				{:else}
					<p class="no-items-text">{t("archive_no_reviews")}</p>
				{/if}
			</div>
		</div>

		{#snippet footer()}
			<Button variant="neutral" size="md" onclick={onclosereviews}>
				{t("common_close")}
			</Button>
		{/snippet}
	</Modal>
{/if}

{#if discussionsCycle}
	<Modal
		isOpen={true}
		title={t("archive_discussions_title", { title: discussionsCycle.book.title })}
		onclose={onclosediscussions}
	>
		<div class="discussions-modal-content">
			<div class="archive-notice">
				<span class="notice-icon" aria-hidden="true">
					<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/></svg>
				</span>
				<span class="notice-text">
					{t("archive_readonly_notice")}
				</span>
			</div>

			<div class="messages-list">
				{#if discussionsCycle.discussions && discussionsCycle.discussions.length > 0}
					{#each discussionsCycle.discussions as message (message.id)}
						<div class="message-item">
							<div class="message-header">
								<div class="message-sender">
									<img
										src={message.avatarUrl}
										alt={message.username}
										class="message-avatar"
									/>
									<span class="message-username">{message.username}</span>
								</div>

								<div class="message-tags">
									<span class="page-tag">
										{message.pageReference === 0 ? t("archive_book_wide") : t("archive_page_ref", { page: message.pageReference })}
									</span>
									<span class="message-time">{formatDate(message.createdAt)}</span>
								</div>
							</div>

							<p class="message-content">{message.content}</p>
						</div>
					{/each}
				{:else}
					<p class="no-items-text">{t("archive_no_discussions")}</p>
				{/if}
			</div>
		</div>

		{#snippet footer()}
			<Button variant="neutral" size="md" onclick={onclosediscussions}>
				{t("common_close")}
			</Button>
		{/snippet}
	</Modal>
{/if}

<style>
	.star-icon-svg {
		display: inline-block;
		vertical-align: middle;
		flex-shrink: 0;
	}

	.reviews-modal-content,
	.discussions-modal-content {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.modal-summary-banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border: 2px solid var(--color-yellow-shadow);
		padding: 10px 16px;
		border-radius: var(--radius-md);
		flex-wrap: wrap;
		gap: 8px;
	}

	.banner-score {
		display: flex;
		align-items: center;
		gap: 6px;
		font-family: var(--font-sans);
		font-weight: 900;
		font-size: 1.25rem;
	}

	.banner-max {
		font-size: 0.85rem;
		opacity: 0.85;
	}

	.banner-count {
		font-family: var(--font-sans);
		font-size: 0.85rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.reviews-list,
	.messages-list {
		display: flex;
		flex-direction: column;
		gap: 14px;
		max-height: 60vh;
		overflow-y: auto;
		padding-right: 4px;
	}

	.review-item,
	.message-item {
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-md);
		padding: 14px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.review-header,
	.message-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		flex-wrap: wrap;
	}

	.reviewer-identity,
	.message-sender {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.reviewer-avatar,
	.message-avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		border: 1.5px solid var(--border-color);
		object-fit: cover;
	}

	.reviewer-meta {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.reviewer-name,
	.message-username {
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.review-date,
	.message-time {
		font-family: var(--font-sans);
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	.star-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border: 1.5px solid var(--color-yellow-shadow);
		padding: 2px 8px;
		border-radius: var(--radius-sm);
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.85rem;
	}

	.review-comment,
	.message-content {
		font-family: var(--font-sans);
		font-size: 0.9rem;
		color: var(--text-primary);
		line-height: 1.5;
		margin: 0;
	}

	.criteria-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
		gap: 8px;
		background-color: var(--bg-surface);
		border: 1.5px solid var(--border-color);
		border-radius: var(--radius-sm);
		padding: 10px;
	}

	.criterion-item {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.criterion-name {
		font-family: var(--font-sans);
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.criterion-score {
		font-family: var(--font-sans);
		font-size: 0.85rem;
		font-weight: 900;
		color: var(--brand-primary);
	}

	.archive-notice {
		display: flex;
		align-items: center;
		gap: 8px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		font-family: var(--font-sans);
		font-size: 0.8rem;
		font-weight: 800;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}

	.notice-icon {
		display: flex;
		align-items: center;
		color: var(--text-muted);
	}

	.message-tags {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.page-tag {
		background-color: var(--color-blue-base);
		color: var(--color-blue-text);
		border: 1.5px solid var(--color-blue-shadow);
		padding: 2px 8px;
		border-radius: var(--radius-sm);
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.75rem;
		text-transform: uppercase;
	}

	.no-items-text {
		font-family: var(--font-sans);
		font-size: 0.9rem;
		color: var(--text-muted);
		text-align: center;
		padding: 24px 0;
		margin: 0;
	}
</style>
