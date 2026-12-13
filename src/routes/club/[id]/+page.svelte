<script lang="ts">
import { goto, invalidateAll } from "$app/navigation";
import { evaluateCycleState, formatCountdown } from "$lib/cadence/engine";
import type { PollCandidate } from "$lib/club/poll";
import { calculateProgressPercent, createProgressSynchronizer } from "$lib/club/progress";
import { calculateAverageRating, calculateCriteriaAverages } from "$lib/club/review";
import type { CandidateBook } from "$lib/club/selection";
import {
	activateClubCycle,
	castClubPollVote,
	castClubRankedVote,
	spinClubRoulette,
} from "$lib/club/selection-api";
import Avatar from "$lib/components/Avatar.svelte";
import Button from "$lib/components/Button.svelte";
import Card from "$lib/components/Card.svelte";
import ClubDashboardHero from "$lib/components/ClubDashboardHero.svelte";
import ClubPageHeader from "$lib/components/ClubPageHeader.svelte";
import ClubReviewsPanel from "$lib/components/ClubReviewsPanel.svelte";
import DiscussionFeed from "$lib/components/DiscussionFeed.svelte";
import Modal from "$lib/components/Modal.svelte";
import RaceTrack from "$lib/components/RaceTrack.svelte";
import Roulette from "$lib/components/Roulette.svelte";
import SelectionPoll from "$lib/components/SelectionPoll.svelte";
import type { AdvancedCriteriaKey } from "$lib/constants/ratings";
import { ROUTES } from "$lib/constants/routes";
import { type MessageKey, useI18n } from "$lib/i18n";
import type { Review } from "$lib/types/review";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/svelte/tabs";
import { toast } from "@ui-sdk/svelte/toast";
import { onDestroy } from "svelte";
import type { PageData } from "./$types";

const { data }: { data: PageData } = $props();
const i18n = useI18n();
const t = i18n.t;

let isPdfReaderOpen = $state(false);
let isReviewModalOpen = $state(false);
let isQrModalOpen = $state(false);
let isExportModalOpen = $state(false);
let isSocialModalOpen = $state(false);
let isProgressModalOpen = $state(false);

let currentMemberPage = $state<number | null>(null);
let selectionError = $state<string | null>(null);
let isActivatingCycle = $state(false);

const signedInUser = $derived(data.user ?? null);

const members = $derived(
	data.members.map((m) =>
		signedInUser && m.id === signedInUser.id && currentMemberPage !== null
			? { ...m, currentPage: currentMemberPage }
			: m,
	),
);

const currentMember = $derived(
	signedInUser ? (members.find((m) => m.id === signedInUser.id) ?? null) : null,
);

let activeTab = $state<
	"discussion" | "wiki" | "companion" | "reviews" | "selection" | "history" | "settings"
>("discussion");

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
	wiki: "nav_wiki",
	companion: "nav_companion",
	reviews: "nav_reviews",
	selection: "nav_selection",
	history: "nav_history",
	settings: "nav_settings",
};

const tabIds = [
	"discussion",
	"wiki",
	"companion",
	"reviews",
	"selection",
	"history",
	"settings",
] as const;

const cycleEvaluation = $derived(data.activeCycle ? evaluateCycleState(data.activeCycle) : null);

const countdownString = $derived(
	cycleEvaluation ? formatCountdown(cycleEvaluation, i18n.locale) : t("dashboard_no_active_cycle"),
);

const userProgress = $derived.by(() => {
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

async function handleManualProgressSave(nextPage: number) {
	if (!data.activeCycle) return;
	const total = data.activeCycle.book.pageCount || 1;
	currentMemberPage = nextPage;
	const res = await fetch(ROUTES.API_CLUB_PROGRESS(data.club.id), {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ currentPage: nextPage, totalPages: total }),
	});
	if (res.ok) {
		toast.success(t("hub_progress_updated"));
		await invalidateAll();
	}
}

async function handleSignOut() {
	await fetch(ROUTES.API_AUTH, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ action: "logout" }),
	});
	await goto(ROUTES.HOME);
}

function handleDashboardRouletteSpin(): Promise<{ winnerIndex: number }> {
	return spinClubRoulette(data.club.id, data.selectionCandidates);
}

async function handleDashboardPollVote(candidateId: string): Promise<void> {
	await castClubPollVote(data.club.id, candidateId);
	await invalidateAll();
}

async function handleDashboardRankedVote(rankings: string[]): Promise<void> {
	await castClubRankedVote(data.club.id, rankings);
	await invalidateAll();
}

async function handleActivateWinner(winner: CandidateBook | PollCandidate) {
	if (isActivatingCycle) return;
	isActivatingCycle = true;
	selectionError = null;
	try {
		await activateClubCycle(data.club.id, winner);
		activeTab = "discussion";
		await invalidateAll();
	} catch (err) {
		selectionError = err instanceof Error ? err.message : "Network error activating cycle.";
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
	<ClubPageHeader clubName={data.club.name}>
		{#snippet leading()}
			<a href={ROUTES.HOME} class="brand-link" aria-label="Return home">
				<span class="brand-icon" aria-hidden="true">
					<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>
				</span>
			</a>
		{/snippet}

		{#snippet badges()}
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
		{/snippet}

		{#snippet actions()}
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
		{/snippet}
	</ClubPageHeader>

	<main id="main-content" class="dashboard-main" tabindex="-1">
		<div class="dashboard-content">
			{#if data.activeCycle}
				<ClubDashboardHero
					activeCycle={data.activeCycle}
					{countdownString}
					{userProgress}
					onopenpdf={() => (isPdfReaderOpen = true)}
					onopenprogress={() => (isProgressModalOpen = true)}
					onopenreview={() => (isReviewModalOpen = true)}
					onopensocial={() => (isSocialModalOpen = true)}
				/>

				<section class="race-section" aria-label="Reading race progress">
					<RaceTrack
						{members}
						totalPages={data.activeCycle.book.pageCount || 1}
						readingCheckpoints={data.checkpoints ?? []}
						currentUserPage={userProgress?.page ?? 0}
					/>
				</section>
			{/if}

			{#await import("$lib/components/ReadingSprintBar.svelte") then { default: ReadingSprintBar }}
				<ReadingSprintBar
					clubId={data.club.id}
					currentUserId={signedInUser?.id ?? null}
					currentPage={userProgress?.page ?? 0}
					totalPages={data.activeCycle?.book.pageCount || 1}
					userRole={data.club.userRole}
					initialSprint={data.initialSprint ?? null}
					onprogresschange={(nextPage) => {
						currentMemberPage = nextPage;
					}}
				/>
			{/await}

			<section class="tabs-section">
				<Tabs
					value={activeTab}
					onValueChange={(next) => {
						if (
							next === "discussion" ||
							next === "wiki" ||
							next === "companion" ||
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
						{#each tabIds as tabId, idx (tabId)}
							<TabsTab value={tabId} class="booklub-tab-button">
								<span class={`tab-emblem emblem-${idx % 4}`} aria-hidden="true"></span>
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
							{:else if activeTab === "wiki"}
								{#if data.activeCycle}
									{#await import("$lib/components/ClubWikiPanel.svelte") then { default: ClubWikiPanel }}
										<ClubWikiPanel
											clubId={data.club.id}
											currentUserId={signedInUser?.id ?? null}
											userRole={data.club.userRole}
											currentReadingPage={userProgress?.page ?? 0}
											totalPages={data.activeCycle.book.pageCount || 1}
										/>
									{/await}
								{:else}
									<div class="panel-placeholder">
										<h3 class="panel-heading">{t("dashboard_no_active_cycle")}</h3>
										<p class="panel-text">{t("wiki_subtitle")}</p>
									</div>
								{/if}
							{:else if activeTab === "companion"}
								{#await import("$lib/components/AiCompanionPanel.svelte") then { default: AiCompanionPanel }}
									<AiCompanionPanel
										clubId={data.club.id}
										currentPage={userProgress?.page ?? 0}
										totalPages={data.activeCycle?.book.pageCount || 1}
										hasActiveCycle={Boolean(data.activeCycle)}
									/>
								{/await}
							{:else if activeTab === "reviews"}
								{#if data.activeCycle}
									<ClubReviewsPanel
										{reviewsList}
										{criteriaAverages}
										{averageRating}
										{totalReviewsCount}
										advancedReviews={data.club.advancedReviews}
										onopenreview={() => (isReviewModalOpen = true)}
									/>
								{:else}
									<div class="panel-placeholder">
										<h3 class="panel-heading">{t("dashboard_no_active_cycle")}</h3>
										<p class="panel-text">{t("dashboard_reviews_unlock")}</p>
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

									{#if data.activePoll?.mode === "ranked"}
										{#await import("$lib/components/RankedChoicePoll.svelte") then { default: RankedChoicePoll }}
											<RankedChoicePoll
												candidates={data.activePoll.candidates}
												endsAt={data.activePoll.endsAt}
												userRankings={data.activePoll.userRankings}
												rankedTally={data.activePoll.rankedTally}
												onrankvote={handleDashboardRankedVote}
												onsetactive={data.club.userRole === "admin" ? handleActivateWinner : undefined}
												disabled={isActivatingCycle}
											/>
										{/await}
									{:else if data.activePoll}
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
											disabled={
												(data.club.userRole !== "admin" && data.club.userRole !== "moderator") ||
												isActivatingCycle
											}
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
										requireApproval={data.club.requireApproval}
										publicSlug={data.club.publicSlug}
										isPublicShowcase={data.club.isPublicShowcase}
										calendarToken={data.club.calendarToken}
										checkpoints={data.checkpoints ?? []}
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

{#if isProgressModalOpen && data.activeCycle}
	{#await import("$lib/components/ProgressSyncModal.svelte") then { default: ProgressSyncModal }}
		<ProgressSyncModal
			isOpen={isProgressModalOpen}
			bookTitle={data.activeCycle.book.title}
			currentPage={userProgress?.page ?? 0}
			totalPages={data.activeCycle.book.pageCount || 1}
			onclose={() => (isProgressModalOpen = false)}
			onsave={handleManualProgressSave}
		/>
	{/await}
{/if}

{#if isPdfReaderOpen && data.activeCycle}
	{#if data.activeCycle.pdfKey?.endsWith(".epub")}
		{#await import("$lib/components/EpubViewer.svelte") then { default: EpubViewer }}
			<EpubViewer
				isOpen={isPdfReaderOpen}
				clubId={data.club.id}
				bookTitle={data.activeCycle.book.title}
				bookAuthor={data.activeCycle.book.authors.join(", ")}
				epubUrl={`/api/club/${data.club.id}/pdf?fileKey=${encodeURIComponent(data.activeCycle.pdfKey || "")}`}
				cacheKey={data.activeCycle.pdfKey || ""}
				currentUserId={signedInUser?.id ?? null}
				initialPage={userProgress?.page || 1}
				totalPages={data.activeCycle.book.pageCount || 1}
				onclose={() => (isPdfReaderOpen = false)}
				onpagechange={handleReaderPageChange}
			/>
		{/await}
	{:else}
		{#await import("$lib/components/PDFViewer.svelte") then { default: PDFViewer }}
			<PDFViewer
				isOpen={isPdfReaderOpen}
				clubId={data.club.id}
				bookTitle={data.activeCycle.book.title}
				bookAuthor={data.activeCycle.book.authors.join(", ")}
				pdfUrl={`/api/club/${data.club.id}/pdf?fileKey=${encodeURIComponent(data.activeCycle.pdfKey || "")}`}
				cacheKey={data.activeCycle.pdfKey || ""}
				currentUserId={signedInUser?.id ?? null}
				initialPage={userProgress?.page || 1}
				totalPages={data.activeCycle.book.pageCount || 1}
				onclose={() => (isPdfReaderOpen = false)}
				onpagechange={handleReaderPageChange}
			/>
		{/await}
	{/if}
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
		background: transparent;
		color: var(--text-primary);
	}

	.brand-link {
		font-size: 1.75rem;
		line-height: 1;
		text-decoration: none;
		flex-shrink: 0;
		color: var(--text-primary);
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
		border: 2px solid var(--border-color);
		box-shadow: 0 2px 0 var(--color-yellow-shadow);
		font-family: var(--font-display);
		letter-spacing: 0.08em;
		cursor: pointer;
	}

	.cadence-badge {
		background-color: var(--bg-surface-elevated);
		color: var(--text-muted);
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
		padding: 10px 18px;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		box-shadow: var(--bevel-highlight), 0 4px 0 var(--border-color);
		cursor: pointer;
		font-family: var(--font-display);
		font-weight: 800;
		font-size: 0.92rem;
		color: var(--text-primary);
		text-transform: uppercase;
		letter-spacing: 0.03em;
		transition:
			transform 110ms var(--ease-out),
			background-color 140ms var(--ease-out),
			color 140ms var(--ease-out);
		white-space: nowrap;
		min-height: 44px;
	}

	.tab-emblem {
		width: 10px;
		height: 10px;
		border: 1.5px solid var(--border-color);
		flex-shrink: 0;
	}

	.emblem-0 {
		background-color: var(--color-red-base);
		border-radius: 2px;
	}
	.emblem-1 {
		background-color: var(--color-blue-base);
		transform: rotate(45deg);
	}
	.emblem-2 {
		background-color: var(--color-yellow-base);
		border-radius: 50%;
	}
	.emblem-3 {
		background-color: var(--color-green-base);
		border-radius: 3px;
	}

	@media (hover: hover) and (pointer: fine) {
		:global(.booklub-tab-button:hover) {
			transform: translateY(-2px);
			background-color: var(--bg-surface-elevated);
		}
	}

	:global(.booklub-tab-button[data-selected]) {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border-color: var(--border-color);
		box-shadow: var(--bevel-highlight), 0 4px 0 var(--color-yellow-shadow);
		transform: translateY(-2px);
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
</style>
