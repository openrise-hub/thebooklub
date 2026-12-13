<script lang="ts">
import type { SocialCardFormat } from "$lib/constants/social";
import { useI18n } from "$lib/i18n";

interface Props {
	clubName: string;
	bookTitle: string;
	bookAuthor: string;
	coverUrl: string;
	imageLoadFailed: boolean;
	clampedRating: number;
	stars: Array<"full" | "half" | "empty">;
	displayQuote: string;
	format: SocialCardFormat;
	cardTheme: "purple" | "blue" | "green" | "yellow" | "red";
	cardRef?: HTMLElement | null;
	onimageerror: () => void;
}

let {
	clubName,
	bookTitle,
	bookAuthor,
	coverUrl,
	imageLoadFailed,
	clampedRating,
	stars,
	displayQuote,
	format,
	cardTheme,
	cardRef = $bindable(null),
	onimageerror,
}: Props = $props();
const { t } = useI18n();
</script>

<div class="card-preview-viewport">
	<div
		bind:this={cardRef}
		class="social-card-artboard format-{format} theme-{cardTheme}"
		data-testid="social-card-artboard"
	>
		<div class="card-header">
			<div class="club-badge">
				<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
					<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
				</svg>
				<span class="club-name-text">{clubName}</span>
			</div>
			<span class="app-tag">{t("social_brand_tag")}</span>
		</div>

		<div class="book-showcase">
			<div class="cover-wrapper">
				{#if coverUrl && !imageLoadFailed}
					<img
						src={coverUrl}
						alt={bookTitle}
						class="book-cover-img"
						onerror={onimageerror}
						crossorigin="anonymous"
					/>
				{:else}
					<div class="cover-fallback" data-testid="cover-fallback">
						<div class="fallback-spine"></div>
						<div class="fallback-content">
							<svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor">
								<path d="M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-1 9H9V9h10v2zm-4 4H9v-2h6v2zm4-8H9V5h10v2z"/>
							</svg>
							<span class="fallback-title">{bookTitle}</span>
							<span class="fallback-author">{bookAuthor}</span>
						</div>
					</div>
				{/if}
			</div>

			<div class="book-details">
				<h2 class="card-book-title">{bookTitle}</h2>
				<p class="card-book-author">{t("hero_by_authors", { authors: bookAuthor })}</p>

				<div class="rating-strip" aria-label={t("social_rating_aria", { rating: clampedRating })}>
					<div class="stars-row">
						{#each stars as starType, i (i)}
							<span class="star-icon star-{starType}" aria-hidden="true">
								{#if starType === "full"}
									<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
										<path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
									</svg>
								{:else if starType === "half"}
									<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
										<path d="M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4V6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z"/>
									</svg>
								{:else}
									<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
									</svg>
								{/if}
							</span>
						{/each}
					</div>
					<span class="rating-number">{clampedRating.toFixed(1)} / 5.0</span>
				</div>
			</div>
		</div>

		{#if displayQuote}
			<div class="quote-container">
				<div class="quote-mark" aria-hidden="true">“</div>
				<p class="quote-text">{displayQuote}</p>
			</div>
		{/if}

		<div class="card-footer">
			<span class="footer-prompt">{t("social_join_discussion")}</span>
			<span class="footer-brand">thebookclub.app</span>
		</div>
	</div>
</div>

<style>
	.card-preview-viewport {
		display: flex;
		justify-content: center;
		width: 100%;
		overflow: hidden;
		background-color: var(--bg-surface-elevated);
		border: var(--border-chunky);
		border-radius: var(--radius-lg);
		padding: 24px;
	}

	.social-card-artboard {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		width: 100%;
		box-sizing: border-box;
		border: 4px solid #1a1a1a;
		border-radius: 20px;
		box-shadow: 0 8px 0 #1a1a1a;
		overflow: hidden;
		color: #ffffff;
		padding: 24px;
		user-select: none;
	}

	.social-card-artboard.format-post {
		aspect-ratio: 1 / 1;
		max-width: 440px;
	}

	.social-card-artboard.format-story {
		aspect-ratio: 9 / 16;
		max-width: 380px;
		padding: 32px 24px;
	}

	.theme-purple {
		background-color: #46178f;
	}

	.theme-blue {
		background-color: #1368ce;
	}

	.theme-green {
		background-color: #26890c;
	}

	.theme-yellow {
		background-color: #ffa602;
		color: #1a1a1a;
	}

	.theme-red {
		background-color: #e21b3c;
	}

	.card-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
	}

	.club-badge {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background-color: #ffffff;
		color: #1a1a1a;
		border: 2.5px solid #1a1a1a;
		border-radius: 8px;
		padding: 4px 10px;
		font-weight: 800;
		font-size: 0.8rem;
		box-shadow: 0 3px 0 #1a1a1a;
	}

	.app-tag {
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		opacity: 0.9;
	}

	.book-showcase {
		display: flex;
		gap: 18px;
		align-items: center;
		margin: 12px 0;
	}

	.format-story .book-showcase {
		flex-direction: column;
		text-align: center;
		margin: 20px 0;
	}

	.cover-wrapper {
		flex-shrink: 0;
	}

	.book-cover-img {
		width: 110px;
		height: 160px;
		object-fit: cover;
		border: 3.5px solid #1a1a1a;
		border-radius: 10px;
		box-shadow: 0 5px 0 #1a1a1a;
		display: block;
	}

	.format-story .book-cover-img {
		width: 140px;
		height: 205px;
	}

	.cover-fallback {
		width: 110px;
		height: 160px;
		background-color: #ffffff;
		color: #1a1a1a;
		border: 3.5px solid #1a1a1a;
		border-radius: 10px;
		box-shadow: 0 5px 0 #1a1a1a;
		display: flex;
		position: relative;
		overflow: hidden;
	}

	.format-story .cover-fallback {
		width: 140px;
		height: 205px;
	}

	.fallback-spine {
		width: 12px;
		background-color: #ffa602;
		border-right: 2px solid #1a1a1a;
		height: 100%;
	}

	.fallback-content {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 8px 6px;
		text-align: center;
		gap: 4px;
	}

	.fallback-title {
		font-size: 0.75rem;
		font-weight: 800;
		line-height: 1.1;
		word-break: break-word;
	}

	.fallback-author {
		font-size: 0.65rem;
		font-weight: 700;
		color: #5e6573;
	}

	.book-details {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
	}

	.card-book-title {
		font-size: 1.3rem;
		font-weight: 900;
		line-height: 1.15;
		letter-spacing: -0.01em;
		word-break: break-word;
	}

	.format-story .card-book-title {
		font-size: 1.45rem;
	}

	.card-book-author {
		font-size: 0.9rem;
		font-weight: 700;
		opacity: 0.9;
	}

	.rating-strip {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 4px;
	}

	.format-story .rating-strip {
		justify-content: center;
	}

	.stars-row {
		display: inline-flex;
		gap: 2px;
		color: #ffa602;
	}

	.star-empty {
		opacity: 0.4;
	}

	.rating-number {
		font-size: 0.85rem;
		font-weight: 800;
	}

	.quote-container {
		position: relative;
		background-color: rgba(255, 255, 255, 0.95);
		color: #1a1a1a;
		border: 3px solid #1a1a1a;
		border-radius: 12px;
		padding: 12px 16px;
		box-shadow: 0 4px 0 #1a1a1a;
		margin: 8px 0;
	}

	.quote-mark {
		position: absolute;
		top: -10px;
		left: 10px;
		font-size: 2.2rem;
		font-family: serif;
		font-weight: 900;
		line-height: 1;
		color: #ffa602;
	}

	.quote-text {
		font-size: 0.85rem;
		font-weight: 700;
		line-height: 1.35;
		font-style: italic;
	}

	.card-footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		border-top: 2px solid rgba(255, 255, 255, 0.3);
		padding-top: 10px;
		font-size: 0.75rem;
		font-weight: 700;
	}

	.theme-yellow .card-footer {
		border-top-color: rgba(0, 0, 0, 0.2);
	}

	.footer-brand {
		font-weight: 900;
		letter-spacing: 0.04em;
	}

	@media (max-width: 480px) {
		.social-card-artboard.format-post {
			padding: 16px;
		}

		.card-book-title {
			font-size: 1.1rem;
		}

		.book-cover-img,
		.cover-fallback {
			width: 90px;
			height: 130px;
		}
	}
</style>
