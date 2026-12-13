<script lang="ts">
import { goto, invalidateAll } from "$app/navigation";
import { evaluateCycleState, formatCountdown } from "$lib/cadence/engine";
import type { PollCandidate } from "$lib/club/poll";
import { calculateProgressPercent, createProgressSynchronizer } from "$lib/club/progress";
import { calculateAverageRating, calculateCriteriaAverages, formatRating } from "$lib/club/review";
import type { CandidateBook } from "$lib/club/selection";
import Avatar from "$lib/components/Avatar.svelte";
import Button from "$lib/components/Button.svelte";
import Card from "$lib/components/Card.svelte";
import DiscussionFeed from "$lib/components/DiscussionFeed.svelte";
import LanguageSwitch from "$lib/components/LanguageSwitch.svelte";
import Modal from "$lib/components/Modal.svelte";
import RaceTrack from "$lib/components/RaceTrack.svelte";
import ReviewBreakdown from "$lib/components/ReviewBreakdown.svelte";
import Roulette from "$lib/components/Roulette.svelte";
import SelectionPoll from "$lib/components/SelectionPoll.svelte";
import ThemeSwitch from "$lib/components/ThemeSwitch.svelte";
import { type AdvancedCriteriaKey, CRITERIA_METADATA } from "$lib/constants/ratings";
import { ROUTES } from "$lib/constants/routes";
import { type MessageKey, useI18n } from "$lib/i18n";
import type { Review } from "$lib/types/review";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/svelte/tabs";
import { toast } from "@ui-sdk/svelte/toast";
import { onDestroy } from "svelte";
import type { PageData } from "./$types";

let { data }: { data: PageData } = $props();
const { t } = useI18n();

let isPdfReaderOpen = $state(false);
let isReviewModalOpen = $state(false);
let isQrModalOpen = $state(false);
let isExportModalOpen = $state(false);
let isSocialModalOpen = $state(false);

let currentMemberPage = $state<number | null>(null);
let selectionError = $state<string | null>(null);
let isActivatingCycle = $state(false);

const signedInUser = $derived(data.user ?? null);

let members = $derived(
	data.members.map((m) =>
		signedInUser && m.id === signedInUser.id && currentMemberPage !== null
			? { ...m, currentPage: currentMemberPage }
			: m,
	),
);

const currentMember = $derived(
	signedInUser ? (members.find((m) => m.id === signedInUser.id) ?? null) : null,
);

let activeTab = $state<"discussion" | "reviews" | "selection" | "history" | "settings">(
	"discussion",
);

let reviewsList = $state<Review[]>([]);
let criteriaAverages = $state<Record<AdvancedCriteriaKey, number>>({
	plot: 0,
	characters: 0,
	pacing: 0,
	writing: 0,
	emotion: 0,
});
let averageRating = $state<number>(0);
let totalReviewsCount = $state<number>(0);

$effect(() => {
	if (data.activeCycle) {
		averageRating = data.activeCycle.averageRating || 0;
		totalReviewsCount = data.activeCycle.totalReviews || 0;
	}
});

async function loadClubReviews(clubId: string, cycleId?: string) {
	try {
		const query = cycleId ? `?cycleId=${encodeURIComponent(cycleId)}` : "";
		const response = await fetch(`${ROUTES.API_CLUB_REVIEWS(clubId)}${query}`);
		const res = await response.json();
		if (!res.success) return;

		reviewsList = res.reviews || [];
		if (res.criteriaAverages) {
			criteriaAverages = res.criteriaAverages;
		}
		if (typeof res.averageRating === "number") {
			averageRating = res.averageRating;
		}
		if (typeof res.totalReviews === "number") {
			totalReviewsCount = res.totalReviews;
		}
	} catch {
		return;
	}
}

$effect(() => {
	if (activeTab === "reviews" && data.club.id) {
		loadClubReviews(data.club.id, data.activeCycle?.id);
	}
});

function handleReviewSubmitted(newReview: Review) {
	const existingIndex = reviewsList.findIndex(
		(r) =>
			r.id === newReview.id || (r.userId === newReview.userId && r.cycleId === newReview.cycleId),
	);
	if (existingIndex >= 0) {
		reviewsList[existingIndex] = newReview;
	} else {
		reviewsList = [newReview, ...reviewsList];
	}
	averageRating = calculateAverageRating(reviewsList);
	criteriaAverages = calculateCriteriaAverages(reviewsList);
	totalReviewsCount = reviewsList.length;
	toast.success(t("dashboard_review_published"));
}

const tabKeys: Record<string, MessageKey> = {
	discussion: "nav_discussion",
	reviews: "nav_reviews",
	selection: "nav_selection",
	history: "nav_history",
	settings: "nav_settings",
};

const tabIds = ["discussion", "reviews", "selection", "history", "settings"] as const;

let cycleEvaluation = $derived(data.activeCycle ? evaluateCycleState(data.activeCycle) : null);

let countdownString = $derived(
	cycleEvaluation ? formatCountdown(cycleEvaluation) : "No active cycle",
);

let userProgress = $derived.by(() => {
	if (!data.activeCycle || !currentMember) return null;
	const total = data.activeCycle.book.pageCount || 1;
	const percent = calculateProgressPercent(currentMember.currentPage, total);
	return {
		page: currentMember.currentPage,
		total,
		percent,
	};
});

const progressSynchronizer = createProgressSynchronizer(() => data.club.id, {
	onSync: (res) => {
		currentMemberPage = res.currentPage;
	},
});

function handleReaderPageChange(page: number, totalPages: number) {
	currentMemberPage = page;
	progressSynchronizer.syncPage(page, totalPages);
}

async function handleSignOut() {
	await fetch(ROUTES.API_AUTH, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ action: "logout" }),
	});
	await goto(ROUTES.HOME);
}

async function handleDashboardRouletteSpin(): Promise<{ winnerIndex: number }> {
	const res = await fetch(`/api/club/${data.club.id}/selection/spin`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ candidates: data.selectionCandidates }),
	});
	const result = await res.json();
	if (!res.ok || !result.success) {
		throw new Error(result.error || "Failed to spin roulette");
	}
	return { winnerIndex: result.winnerIndex };
}

async function handleDashboardPollVote(candidateId: string): Promise<void> {
	const res = await fetch(`/api/club/${data.club.id}/selection/poll/vote`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ candidateId }),
	});
	const result = await res.json();
	if (!res.ok || !result.success) {
		throw new Error(result.error || "Failed to record vote");
	}
	await invalidateAll();
}

async function handleActivateWinner(winner: CandidateBook | PollCandidate) {
	if (isActivatingCycle) return;
	isActivatingCycle = true;
	selectionError = null;
	try {
		const res = await fetch(`/api/club/${data.club.id}/cycle`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				id: winner.id,
				title: winner.title,
				author: winner.author,
				coverUrl: winner.coverUrl || undefined,
				totalPages: winner.totalPages,
			}),
		});
		const result = await res.json();
		if (!res.ok || !result.success) {
			selectionError = result.error || "Failed to start new reading cycle";
			return;
		}
		activeTab = "discussion";
		await invalidateAll();
	} catch {
		selectionError = "Network error activating cycle.";
	} finally {
		isActivatingCycle = false;
	}
}

onDestroy(() => {
	progressSynchronizer.cancel();
});
</script>

<svelte:head>
	<title>{data.club.name} - {t("nav_dashboard")}</title>
</svelte:head>

<div class="dashboard-page">
	<header class="dashboard-header">
		<div class="header-container">
			<div class="header-left">
				<a href={ROUTES.HOME} class="brand-link" aria-label="Return home">
					<span class="brand-icon" aria-hidden="true">
						<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>
					</span>
				</a>
				<div class="club-title-group">
					<h1 class="club-name">{data.club.name}</h1>
					<div class="club-badges">
						<button
							type="button"
							class="badge code-badge"
							aria-label="Open invite QR code for {data.club.inviteCode}"
							onclick={() => (isQrModalOpen = true)}
						>
							{data.club.inviteCode}
						</button>
						<span class="badge cadence-badge">
							{data.club.cadence === "weekly"
								? t("cadence_weekly")
								: data.club.cadence === "monthly"
									? t("cadence_monthly")
									: t("cadence_custom")}
						</span>
					</div>
				</div>
			</div>

			<div class="header-right">
				{#if signedInUser}
					<div class="user-pill">
						<Avatar
							src={signedInUser.avatarUrl}
							username={signedInUser.username}
							size="sm"
						/>
						<span class="user-name">{signedInUser.username}</span>
					</div>
					<Button variant="neutral" size="sm" onclick={handleSignOut}>
						{t("common_sign_out")}
					</Button>
				{/if}
				<LanguageSwitch />
				<ThemeSwitch />
			</div>
		</div>
	</header>

	<main id="main-content" class="dashboard-main" tabindex="-1">
		<div class="dashboard-content">
			{#if data.activeCycle}
				<section class="hero-section" aria-labelledby="active-book-title">
					<Card padding="lg" class="hero-card">
						<div class="hero-layout">
							<div class="hero-cover-container">
								{#if data.activeCycle.book.coverUrl}
									<img
										src={data.activeCycle.book.coverUrl}
										alt={data.activeCycle.book.title}
										class="hero-cover-img"
									/>
								{:else}
									<div class="hero-cover-placeholder" aria-hidden="true">
										<svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>
									</div>
								{/if}
							</div>

							<div class="hero-details">
								<div class="hero-top-badges">
									<span class="status-pill active">Active Reading Cycle</span>
									<span class="status-pill countdown">
										{countdownString}
									</span>
								</div>

								<h2 id="active-book-title" class="book-main-title">
									{data.activeCycle.book.title}
								</h2>

								<p class="book-main-authors">
									by {data.activeCycle.book.authors.join(", ")}
								</p>

								{#if data.activeCycle.book.description}
									<p class="book-description">
										{data.activeCycle.book.description}
									</p>
								{/if}

								{#if userProgress}
									<div class="progress-bar-container">
										<div class="progress-labels">
											<span class="progress-label-text">Your Reading Progress</span>
											<span class="progress-pages">Page {userProgress.page} of {userProgress.total} ({userProgress.percent}%)</span>
										</div>
										<div class="progress-track" role="progressbar" aria-valuenow={userProgress.page} aria-valuemin={0} aria-valuemax={userProgress.total}>
											<div class="progress-fill" style="width: {userProgress.percent}%;"></div>
										</div>
									</div>
								{/if}

								<div class="hero-actions">
									{#if data.activeCycle.pdfKey}
										<Button
											variant="purple"
											size="md"
											onclick={() => (isPdfReaderOpen = true)}
										>
											Read Online (PDF)
										</Button>
									{:else}
										<Button variant="purple" size="md" disabled>
											Read Online (No PDF)
										</Button>
									{/if}

									<Button
										variant="yellow"
										size="md"
										onclick={() => (isReviewModalOpen = true)}
									>
										Rate &amp; Review
									</Button>

									<Button
										variant="blue"
										size="md"
										onclick={() => (isSocialModalOpen = true)}
									>
										Share Card
									</Button>

									{#if data.activeCycle.book.buyUrl}
										<a
											href={data.activeCycle.book.buyUrl}
											target="_blank"
											rel="noopener noreferrer"
											class="action-link-btn"
										>
											Explore / Buy &rarr;
										</a>
									{/if}
								</div>
							</div>
						</div>
					</Card>
				</section>

				<section class="race-section" aria-label="Reading race progress">
					<RaceTrack
						members={members}
						totalPages={data.activeCycle.book.pageCount || 1}
					/>
				</section>
			{/if}

			<section class="tabs-section">
				<Tabs
					value={activeTab}
					onValueChange={(next) => {
						if (
							next === "discussion" ||
							next === "reviews" ||
							next === "selection" ||
							next === "history" ||
							next === "settings"
						) {
							activeTab = next;
						}
					}}
				>
					<TabsList aria-label={t("dashboard_sections_aria")} class="booklub-tabs-nav">
						{#each tabIds as tabId (tabId)}
							<TabsTab value={tabId} class="booklub-tab-button">
								<span class="tab-label">{t(tabKeys[tabId])}</span>
							</TabsTab>
						{/each}
					</TabsList>

					<TabsPanel value={activeTab} class="booklub-tab-content-panel">
						<Card padding="lg">
						{#if activeTab === "discussion"}
							{#if data.activeCycle}
								<DiscussionFeed
									clubId={data.club.id}
									cycleId={data.activeCycle.id}
									currentUser={signedInUser}
									currentReadingPage={userProgress?.page || 0}
									totalPages={data.activeCycle.book.pageCount || 1}
									initialMessages={data.initialDiscussions}
								/>
							{:else}
								<div class="panel-placeholder">
									<h3 class="panel-heading">{t("dashboard_no_active_cycle")}</h3>
									<p class="panel-text">
										{t("dashboard_discussions_unlock")}
									</p>
									{#if data.club.userRole === "admin"}
										<div class="panel-cta">
											<a href={ROUTES.CLUB_SELECT(data.club.id)} class="action-link-btn purple">
												{t("dashboard_choose_next_book")} &rarr;
											</a>
										</div>
									{/if}
								</div>
							{/if}
						{:else if activeTab === "reviews"}
							{#if data.activeCycle}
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

										<Button
											variant="yellow"
											size="md"
											onclick={() => (isReviewModalOpen = true)}
										>
											{t("dashboard_rate_this_book")} &rarr;
										</Button>
									</div>

									{#if data.club.advancedReviews}
										<div class="rubric-breakdown-wrapper">
											<ReviewBreakdown
												{criteriaAverages}
												totalReviews={totalReviewsCount}
											/>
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
																<Avatar
																	src={rev.avatarUrl}
																	username={rev.username}
																	size="sm"
																/>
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
							{:else}
								<div class="panel-placeholder">
									<h3 class="panel-heading">No Active Cycle</h3>
									<p class="panel-text">Reviews unlock when an active reading cycle is running.</p>
								</div>
							{/if}
						{:else if activeTab === "selection"}
							<div class="selection-tab-panel">
								<div class="selection-tab-header">
									<div>
										<h3 class="panel-heading">{t("dashboard_selection_panel_title")}</h3>
										<p class="panel-text">
											{t("dashboard_selection_panel_desc")}
										</p>
									</div>
									<a href={ROUTES.CLUB_SELECT(data.club.id)} class="action-link-btn purple">
										{t("dashboard_open_selection_hub")} &rarr;
									</a>
								</div>

								{#if selectionError}
									<div class="selection-error" role="alert">{selectionError}</div>
								{/if}

								{#if data.activePoll}
									<SelectionPoll
										candidates={data.activePoll.candidates}
										endsAt={data.activePoll.endsAt}
										userVotedId={data.activePoll.userVotedId}
										onvote={handleDashboardPollVote}
										onsetactive={data.club.userRole === "admin" ? handleActivateWinner : undefined}
										disabled={isActivatingCycle}
									/>
								{:else if data.selectionCandidates.length >= 2}
									<Roulette
										candidates={data.selectionCandidates}
										onspin={handleDashboardRouletteSpin}
										onsetactive={data.club.userRole === "admin" ? handleActivateWinner : undefined}
										disabled={data.club.userRole !== "admin" || isActivatingCycle}
									/>
								{:else}
									<div class="panel-placeholder">
										<p class="panel-text">
											{t("dashboard_no_candidates_yet")}
										</p>
									</div>
								{/if}
							</div>
						{:else if activeTab === "history"}
							<div class="panel-placeholder">
								<h3 class="panel-heading">{t("dashboard_history_panel_title")}</h3>
								<p class="panel-text">
									{t("dashboard_history_panel_desc")}
								</p>
								<div class="panel-cta-row">
									<a href={ROUTES.CLUB_HISTORY(data.club.id)} class="action-link-btn purple">
										{t("dashboard_open_full_history")} &rarr;
									</a>
									<Button variant="blue" size="md" onclick={() => (isExportModalOpen = true)}>
										{t("dashboard_export_club_data")}
									</Button>
								</div>
							</div>
						{:else if activeTab === "settings"}
							{#await import("$lib/components/ClubSettingsPanel.svelte") then { default: ClubSettingsPanel }}
								<ClubSettingsPanel
									clubId={data.club.id}
									clubName={data.club.name}
									inviteCode={data.club.inviteCode}
									cadence={data.club.cadence}
									userRole={data.club.userRole}
									currentUser={signedInUser}
									activeCycle={data.activeCycle}
									onopenqr={() => (isQrModalOpen = true)}
									onopenexport={() => (isExportModalOpen = true)}
									onopensocial={data.activeCycle ? () => (isSocialModalOpen = true) : undefined}
								/>
							{/await}
						{/if}
					</Card>
					</TabsPanel>
				</Tabs>
			</section>
		</div>
	</main>
</div>

{#if isPdfReaderOpen && data.activeCycle}
	{#await import("$lib/components/PDFViewer.svelte") then { default: PDFViewer }}
		<PDFViewer
			isOpen={isPdfReaderOpen}
			clubId={data.club.id}
			bookTitle={data.activeCycle.book.title}
			bookAuthor={data.activeCycle.book.authors.join(", ")}
			pdfUrl={`/api/club/${data.club.id}/pdf?fileKey=${encodeURIComponent(data.activeCycle.pdfKey || "")}`}
			initialPage={userProgress?.page || 1}
			totalPages={data.activeCycle.book.pageCount || 1}
			onclose={() => (isPdfReaderOpen = false)}
			onpagechange={handleReaderPageChange}
		/>
	{/await}
{/if}

{#if isReviewModalOpen && data.activeCycle}
	{#await import("$lib/components/ReviewModal.svelte") then { default: ReviewModal }}
		<ReviewModal
			isOpen={isReviewModalOpen}
			clubId={data.club.id}
			cycleId={data.activeCycle.id}
			bookTitle={data.activeCycle.book.title}
			enableAdvancedCriteria={data.club.advancedReviews}
			onclose={() => (isReviewModalOpen = false)}
			onsubmit={handleReviewSubmitted}
		/>
	{/await}
{/if}

{#if isQrModalOpen}
	{#await import("$lib/components/QRCodeModal.svelte") then { default: QRCodeModal }}
		<QRCodeModal
			isOpen={isQrModalOpen}
			clubName={data.club.name}
			inviteCode={data.club.inviteCode}
			onclose={() => (isQrModalOpen = false)}
		/>
	{/await}
{/if}

{#if isExportModalOpen}
	{#await import("$lib/components/ExportModal.svelte") then { default: ExportModal }}
		<ExportModal
			isOpen={isExportModalOpen}
			clubName={data.club.name}
			payload={data.exportPayload}
			onclose={() => (isExportModalOpen = false)}
		/>
	{/await}
{/if}

{#if isSocialModalOpen && data.activeCycle}
	<Modal
		isOpen={isSocialModalOpen}
		title={t("dashboard_share_book_card")}
		onclose={() => (isSocialModalOpen = false)}
	>
		{#await import("$lib/components/SocialCard.svelte") then { default: SocialCard }}
			<SocialCard
				clubName={data.club.name}
				bookTitle={data.activeCycle.book.title}
				bookAuthor={data.activeCycle.book.authors.join(", ")}
				coverUrl={data.activeCycle.book.coverUrl ?? ""}
				rating={averageRating || 5}
				quote={reviewsList[0]?.comment ?? data.activeCycle.book.description ?? ""}
			/>
		{/await}
	</Modal>
{/if}

<style>
	.dashboard-page {
		min-height: 100vh;
		width: 100%;
		max-width: 100%;
		display: flex;
		flex-direction: column;
		background-color: var(--bg-primary);
		color: var(--text-primary);
	}

	.dashboard-header {
		background-color: var(--bg-surface);
		border-bottom: var(--border-chunky);
		padding: 12px 16px;
		position: sticky;
		top: 0;
		z-index: 50;
		width: 100%;
	}

	.header-container {
		max-width: 1140px;
		margin: 0 auto;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
	}

	.header-left {
		display: flex;
		align-items: center;
		gap: 14px;
		min-width: 0;
	}

	.brand-link {
		font-size: 1.75rem;
		line-height: 1;
		text-decoration: none;
		flex-shrink: 0;
		color: var(--text-primary);
	}

	.club-title-group {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.club-name {
		font-family: var(--font-sans);
		font-size: 1.25rem;
		font-weight: 900;
		text-transform: uppercase;
		letter-spacing: -0.01em;
		color: var(--text-primary);
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.club-badges {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.badge {
		font-family: var(--font-sans);
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		padding: 4px 10px;
		border-radius: var(--radius-sm);
		border: 1.5px solid var(--border-color);
	}

	.code-badge {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border-color: var(--color-yellow-shadow);
		cursor: pointer;
	}

	.cadence-badge {
		background-color: var(--bg-surface-elevated);
		color: var(--text-muted);
	}

	.header-right {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		max-width: 100%;
		flex-wrap: wrap;
	}

	.user-pill {
		display: flex;
		align-items: center;
		gap: 8px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		padding: 4px 10px 4px 4px;
		border-radius: 999px;
	}

	.user-name {
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.85rem;
		color: var(--text-primary);
	}

	.dashboard-main {
		flex: 1;
		width: 100%;
		min-width: 0;
		padding: 24px 16px;
	}

	.dashboard-content {
		max-width: 1140px;
		width: 100%;
		min-width: 0;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 28px;
	}

	:global(.hero-card) {
		width: 100%;
	}

	.hero-layout {
		display: flex;
		gap: 28px;
		align-items: flex-start;
	}

	.hero-cover-container {
		width: 140px;
		height: 210px;
		flex-shrink: 0;
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		overflow: hidden;
		background-color: var(--bg-surface-elevated);
		box-shadow: 0 4px 0 var(--border-color);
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
		font-family: var(--font-sans);
		font-size: 2rem;
		font-weight: 900;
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
		height: 14px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		overflow: hidden;
	}

	.progress-fill {
		height: 100%;
		background-color: var(--color-green-base);
		transition: width 0.3s ease;
	}

	.hero-actions {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: 8px;
		flex-wrap: wrap;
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

	.action-link-btn.purple {
		background-color: var(--brand-primary);
		color: #ffffff;
		box-shadow: 0 4px 0 var(--brand-shadow);
	}

	.action-link-btn:hover {
		transform: translateY(-2px);
	}

	.tabs-section {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
		width: 100%;
	}

	.tabs-section :global([data-slot="tabs"]) {
		min-width: 0;
		width: 100%;
		max-width: 100%;
	}

	:global(.booklub-tabs-nav) {
		display: flex;
		align-items: center;
		gap: 8px;
		max-width: 100%;
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
		padding-bottom: 6px;
		margin-bottom: 12px;
	}

	:global(.booklub-tab-button) {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 10px 16px;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		box-shadow: 0 4px 0 var(--border-color);
		cursor: pointer;
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.95rem;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.02em;
		transition: transform 140ms var(--ease-out), background-color 140ms var(--ease-out),
			color 140ms var(--ease-out);
		white-space: nowrap;
		min-height: 44px;
	}

	@media (hover: hover) and (pointer: fine) {
		:global(.booklub-tab-button:hover) {
			transform: translateY(-2px);
			color: var(--text-primary);
		}
	}

	:global(.booklub-tab-button[data-selected]) {
		background-color: var(--brand-primary);
		color: var(--brand-text);
		border-color: var(--border-color);
		box-shadow: 0 4px 0 var(--brand-shadow);
	}

	.selection-tab-panel {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.selection-tab-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
	}

	.selection-error {
		padding: 10px 14px;
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-weight: 700;
		font-size: 0.9rem;
	}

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
		background-color: var(--bg-primary);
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
		font-weight: 900;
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
		background-color: var(--bg-primary);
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
		font-weight: 900;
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
		background-color: var(--bg-primary);
		border: 2px solid var(--border-color);
		border-radius: 4px;
		font-size: 0.75rem;
	}

	.crit-name {
		font-weight: 700;
		color: var(--text-muted);
	}

	.crit-val {
		font-weight: 900;
		color: var(--brand-primary);
	}

	.review-comment-text {
		font-size: 0.9rem;
		line-height: 1.5;
		color: var(--text-primary);
		margin: 0;
	}

	.panel-placeholder {
		display: flex;
		flex-direction: column;
		gap: 8px;
		text-align: center;
		padding: 32px 16px;
		align-items: center;
	}

	.panel-cta,
	.panel-cta-row {
		margin-top: 12px;
		display: flex;
		gap: 12px;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
	}

	.panel-heading {
		font-family: var(--font-sans);
		font-size: 1.35rem;
		font-weight: 900;
		text-transform: uppercase;
		color: var(--text-primary);
		margin: 0;
	}

	.panel-text {
		font-family: var(--font-sans);
		font-size: 0.95rem;
		color: var(--text-muted);
		margin: 0;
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

		.progress-bar-container {
			width: 100%;
		}

		.hero-actions {
			justify-content: center;
		}

		.book-main-title {
			font-size: 1.6rem;
		}
	}
</style>
