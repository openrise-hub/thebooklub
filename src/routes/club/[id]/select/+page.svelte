<script lang="ts">
import { goto, invalidateAll } from "$app/navigation";
import type { PollCandidate } from "#lib/club/poll.ts";
import {
	type CandidateBook,
	createCandidateBook,
	validateCandidateCount,
} from "#lib/club/selection.ts";
import {
	activateClubCycle,
	castClubPollVote,
	castClubRankedVote,
	spinClubRoulette,
} from "#lib/club/selection-api.ts";
import type { ImportedTbrBook } from "#lib/club/tbr-import.ts";
import BookSearchModal from "#lib/components/BookSearchModal.svelte";
import Button from "#lib/components/Button.svelte";
import NominationTray from "#lib/components/NominationTray.svelte";
import RankedChoicePoll from "#lib/components/RankedChoicePoll.svelte";
import Roulette from "#lib/components/Roulette.svelte";
import SelectionPoll from "#lib/components/SelectionPoll.svelte";
import TbrImportModal from "#lib/components/TbrImportModal.svelte";
import { MAX_CANDIDATE_BOOKS } from "#lib/constants/club.ts";
import { ROUTES } from "#lib/constants/routes.ts";
import {
	DEFAULT_POLL_HOURS,
	DEFAULT_SELECTION_MODE,
	POLL_DURATION_PRESETS_HOURS,
	type SelectionMode,
} from "#lib/constants/selection.ts";
import { useI18n } from "#lib/i18n/index.ts";
import type { NormalizedBook } from "#lib/types/book.ts";
import { Radio, RadioGroup } from "@ui-sdk/svelte/radio";
import { toast } from "@ui-sdk/svelte/toast";
import { untrack } from "svelte";
import type { PageData } from "./$types";

interface Props {
	data: PageData;
}

const { data }: Props = $props();
const { t } = useI18n();

let selectedMode = $state<SelectionMode>(
	untrack(() => (data.activePoll ? data.activePoll.mode : DEFAULT_SELECTION_MODE)),
);
let pollHours = $state<number>(DEFAULT_POLL_HOURS);
let candidates = $state<CandidateBook[]>(untrack(() => [...(data.candidates ?? [])]));
let isSearchOpen = $state(false);
let isTbrImportOpen = $state(false);
let isLaunching = $state(false);
let isActivating = $state(false);
let launchError = $state<string | null>(null);
let launchSuccess = $state(false);
let activeStage = $state<"setup" | "roulette" | "poll">(
	untrack(() => (data.activePoll ? "poll" : "setup")),
);
let livePoll = $state(untrack(() => data.activePoll));
let tiebreakerCandidates = $state<CandidateBook[] | null>(null);

const candidateValidation = $derived(validateCandidateCount(candidates.length));

function handleBookSelected(book: NormalizedBook) {
	if (candidates.length >= MAX_CANDIDATE_BOOKS) return;

	const authorStr =
		book.authors && book.authors.length > 0 ? book.authors.join(", ") : "Unknown Author";

	const newCandidate = createCandidateBook(
		{
			title: book.title,
			author: authorStr,
			coverUrl: book.coverUrl ?? undefined,
			totalPages: book.pageCount || 100,
		},
		candidates.length,
	);

	candidates = [...candidates, newCandidate];
	isSearchOpen = false;
	launchError = null;
}

function handleTbrImport(imported: ImportedTbrBook[]) {
	const available = Math.max(0, MAX_CANDIDATE_BOOKS - candidates.length);
	const slice = imported.slice(0, available);
	const additions = slice.map((book, idx) =>
		createCandidateBook(
			{
				title: book.title,
				author: book.author,
				totalPages: book.totalPages,
			},
			candidates.length + idx,
		),
	);
	candidates = [...candidates, ...additions];
	launchError = null;
}

function applyLaunchedSession(session: {
	id: string;
	mode?: SelectionMode;
	candidates: CandidateBook[];
	pollEndsAt?: string;
}) {
	candidates = session.candidates;
	launchSuccess = true;
	const launchedMode = session.mode ?? selectedMode;
	if ((launchedMode === "poll" || launchedMode === "ranked") && session.pollEndsAt) {
		livePoll = {
			id: session.id,
			mode: launchedMode,
			endsAt: session.pollEndsAt,
			candidates: session.candidates.map((c) => ({ ...c, votes: 0 })),
			userVotedId: null,
			userRankings: null,
			rankedTally: null,
		};
		activeStage = "poll";
		return;
	}
	activeStage = "roulette";
}

async function handleLaunch() {
	if (!candidateValidation.valid) {
		launchError = candidateValidation.error || "Invalid candidate count";
		return;
	}

	isLaunching = true;
	launchError = null;
	tiebreakerCandidates = null;

	try {
		const res = await fetch(`/api/club/${data.clubId}/selection`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				mode: selectedMode,
				candidates,
				pollDurationHours:
					selectedMode === "poll" || selectedMode === "ranked" ? pollHours : undefined,
			}),
		});

		const result = await res.json();
		if (!res.ok || !result.success) {
			launchError = result.error || "Failed to launch selection session";
			return;
		}

		applyLaunchedSession(result.session);
		await invalidateAll();
	} catch (err) {
		launchError = err instanceof Error ? err.message : "Network error occurred";
	} finally {
		isLaunching = false;
	}
}

function handleRouletteSpin(): Promise<{ winnerIndex: number }> {
	const pool = tiebreakerCandidates ?? candidates;
	return spinClubRoulette(data.clubId, pool);
}

async function handlePollVote(candidateId: string): Promise<void> {
	await castClubPollVote(data.clubId, candidateId);
	if (livePoll) {
		livePoll = {
			...livePoll,
			userVotedId: candidateId,
			candidates: livePoll.candidates.map((c) =>
				c.id === candidateId ? { ...c, votes: c.votes + 1 } : c,
			),
		};
	}
}

async function handleRankedVote(rankings: string[]): Promise<void> {
	const result = await castClubRankedVote(data.clubId, rankings);
	if (livePoll) {
		livePoll = {
			...livePoll,
			userVotedId: result.rankings[0] ?? null,
			userRankings: result.rankings,
			rankedTally: result.rankedTally,
		};
	}
}

async function handleActivateWinner(winner: CandidateBook | PollCandidate) {
	if (isActivating) return;
	isActivating = true;
	launchError = null;
	try {
		await activateClubCycle(data.clubId, winner);
		toast.success(t("selection_cycle_activated"), { description: winner.title });
		await goto(ROUTES.CLUB_DASHBOARD(data.clubId));
	} catch (err) {
		launchError = err instanceof Error ? err.message : "Network error activating cycle";
	} finally {
		isActivating = false;
	}
}

function handleTiebreaker(tied: Array<PollCandidate | CandidateBook>) {
	tiebreakerCandidates = tied.map((c) => ({
		id: c.id,
		title: c.title,
		author: c.author,
		coverUrl: c.coverUrl,
		totalPages: c.totalPages,
		themeColor: c.themeColor as CandidateBook["themeColor"],
		colorHex: c.colorHex,
	}));
	activeStage = "roulette";
}
</script>

<svelte:head>
	<title>{t("selection_hub_title")} - {data.club.name}</title>
</svelte:head>

<div class="selection-page-wrapper">
	<header class="selection-hub-header">
		<div class="header-breadcrumbs">
			<a href={ROUTES.CLUB_DASHBOARD(data.clubId)} class="back-link">
				&larr; {t("selection_return_dashboard")}
			</a>
		</div>

		<h1 class="hub-title">{t("selection_hub_title")}</h1>
		<p class="hub-sub">
			{t("selection_hub_subtitle")}
		</p>
	</header>

	<main id="main-content" class="selection-main-stack" tabindex="-1">
		{#if activeStage === "roulette"}
			<section class="live-stage-card">
				<div class="stage-top-bar">
					<h2 class="section-heading">
						{tiebreakerCandidates ? t("selection_tiebreaker_roulette") : t("selection_live_roulette")}
					</h2>
					<Button variant="neutral" size="sm" onclick={() => (activeStage = "setup")}>
						{t("selection_edit_nominations")}
					</Button>
				</div>
				{#if launchError}
					<div class="error-banner" role="alert">{launchError}</div>
				{/if}
				<Roulette
					candidates={tiebreakerCandidates ?? candidates}
					onspin={handleRouletteSpin}
					onsetactive={data.club.isAdmin ? handleActivateWinner : undefined}
					disabled={!data.club.isAdmin || isActivating}
				/>
			</section>
		{:else if activeStage === "poll" && livePoll}
			<section class="live-stage-card">
				<div class="stage-top-bar">
					<h2 class="section-heading">{t("selection_active_ballot")}</h2>
					{#if data.club.isAdmin}
						<Button variant="neutral" size="sm" onclick={() => (activeStage = "setup")}>
							{t("selection_configure_new")}
						</Button>
					{/if}
				</div>
				{#if launchError}
					<div class="error-banner" role="alert">{launchError}</div>
				{/if}
				{#if livePoll.mode === "ranked"}
					<RankedChoicePoll
						candidates={livePoll.candidates}
						endsAt={livePoll.endsAt}
						userRankings={livePoll.userRankings}
						rankedTally={livePoll.rankedTally}
						onrankvote={handleRankedVote}
						onsetactive={data.club.isAdmin ? handleActivateWinner : undefined}
						onspintiebreaker={data.club.isAdmin ? handleTiebreaker : undefined}
						disabled={isActivating}
					/>
				{:else}
					<SelectionPoll
						candidates={livePoll.candidates}
						endsAt={livePoll.endsAt}
						userVotedId={livePoll.userVotedId}
						onvote={handlePollVote}
						onsetactive={data.club.isAdmin ? handleActivateWinner : undefined}
						onspintiebreaker={data.club.isAdmin ? handleTiebreaker : undefined}
						disabled={isActivating}
					/>
				{/if}
			</section>
		{/if}

		<div class="selection-main-grid">
			<section class="selection-config-card">
				<h2 class="section-heading">{t("selection_choose_mode")}</h2>

				<RadioGroup
					value={selectedMode}
					onValueChange={(next) => {
						if (next === "roulette" || next === "poll" || next === "ranked") {
							selectedMode = next;
						}
					}}
					aria-label={t("selection_choose_mode")}
					class="booklub-mode-selector-grid"
				>
					<Radio value="roulette" class="booklub-mode-card">
						<div class="mode-icon roulette-icon" aria-hidden="true">
							<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
								<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
							</svg>
						</div>
						<div class="mode-text">
							<h3 class="mode-title">{t("selection_roulette_mode")}</h3>
							<p class="mode-desc">{t("selection_roulette_desc")}</p>
						</div>
					</Radio>

					<Radio value="poll" class="booklub-mode-card">
						<div class="mode-icon poll-icon" aria-hidden="true">
							<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
								<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z"/>
							</svg>
						</div>
						<div class="mode-text">
							<h3 class="mode-title">{t("selection_poll_mode")}</h3>
							<p class="mode-desc">{t("selection_poll_desc")}</p>
						</div>
					</Radio>

					<Radio value="ranked" class="booklub-mode-card">
						<div class="mode-icon ranked-icon" aria-hidden="true">
							<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
								<path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/>
							</svg>
						</div>
						<div class="mode-text">
							<h3 class="mode-title">{t("selection_ranked_mode")}</h3>
							<p class="mode-desc">{t("selection_ranked_desc")}</p>
						</div>
					</Radio>
				</RadioGroup>

				{#if selectedMode === "poll" || selectedMode === "ranked"}
					<div class="poll-settings-box">
						<h3 class="subsection-heading">{t("selection_voting_duration")}</h3>
						<div class="duration-presets-row">
							{#each POLL_DURATION_PRESETS_HOURS as hours}
								<button
									type="button"
									class="preset-btn"
									class:active={pollHours === hours}
									onclick={() => (pollHours = hours)}
								>
									{hours}h
								</button>
							{/each}
						</div>
					</div>
				{/if}

				<div class="launch-action-section">
					{#if launchError}
						<div class="error-banner" role="alert">
							{launchError}
						</div>
					{/if}

					{#if launchSuccess}
						<div class="success-banner" role="status">
							{selectedMode === "roulette" ? "Roulette Wheel" : "Timed Ballot"} session initiated successfully!
						</div>
					{/if}

					<Button
						variant={selectedMode === "roulette" ? "purple" : "blue"}
						size="lg"
						fullWidth
						disabled={!candidateValidation.valid || isLaunching || !data.club.isAdmin}
						onclick={handleLaunch}
						ariaLabel="Launch {selectedMode === 'roulette' ? 'Roulette Wheel' : 'Timed Ballot'}"
					>
						{#if isLaunching}
							<span>Launching...</span>
						{:else if !data.club.isAdmin}
							<span>Only Club Admins Can Launch Selection</span>
						{:else}
							<span>
								{selectedMode === "roulette"
									? t("selection_launch_roulette", { count: candidates.length })
									: selectedMode === "ranked"
										? t("selection_launch_ranked", { count: candidates.length })
										: t("selection_launch_poll", { count: candidates.length })}
							</span>
						{/if}
					</Button>
				</div>
			</section>

			<section class="nomination-tray-section">
				<div class="nomination-header-row">
					<h2 class="section-heading">{t("selection_nominate_step")}</h2>
					<Button
						variant="neutral"
						size="sm"
						disabled={candidates.length >= MAX_CANDIDATE_BOOKS}
						onclick={() => (isTbrImportOpen = true)}
					>
						{t("tbr_import_button_open")}
					</Button>
				</div>

				<NominationTray
					bind:candidates
					onsearchbook={() => (isSearchOpen = true)}
				/>
			</section>
		</div>
	</main>
</div>

<BookSearchModal
	isOpen={isSearchOpen}
	onclose={() => (isSearchOpen = false)}
	onselect={handleBookSelected}
/>

<TbrImportModal
	isOpen={isTbrImportOpen}
	maxSelectable={Math.max(0, MAX_CANDIDATE_BOOKS - candidates.length)}
	onclose={() => (isTbrImportOpen = false)}
	onimport={handleTbrImport}
/>

<style>
	.selection-page-wrapper {
		display: flex;
		flex-direction: column;
		gap: 24px;
		max-width: 1040px;
		margin: 0 auto;
		padding: 24px 16px;
	}

	.selection-hub-header {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.back-link {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		padding: 6px 14px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
		background-color: var(--bg-surface);
		font-size: 0.85rem;
		font-weight: 800;
		color: var(--text-primary);
		text-decoration: none;
		box-shadow: 0 3px 0 var(--border-color);
	}

	.back-link:hover {
		background-color: var(--bg-surface-elevated);
	}

	.hub-title {
		font-family: var(--font-display);
		font-size: 2rem;
		font-weight: 800;
		letter-spacing: -0.02em;
		color: var(--text-on-stage);
		text-shadow: 0 3px 0 rgba(0, 0, 0, 0.28);
	}

	.hub-sub {
		font-size: 0.98rem;
		font-weight: 700;
		color: var(--text-on-stage-muted);
		max-width: 640px;
		line-height: 1.4;
	}

	.selection-main-stack {
		display: flex;
		flex-direction: column;
		gap: 24px;
	}

	.live-stage-card {
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-lg);
		box-shadow: var(--depth-card);
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.stage-top-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}

	.selection-main-grid {
		display: grid;
		grid-template-columns: 1fr;
		gap: 24px;
	}

	@media (min-width: 800px) {
		.selection-main-grid {
			grid-template-columns: 1fr 1.1fr;
		}
	}

	.section-heading {
		font-size: 1.15rem;
		font-weight: 800;
		margin: 0 0 12px 0;
	}

	.selection-config-card {
		display: flex;
		flex-direction: column;
		gap: 16px;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-lg);
		box-shadow: 0 4px 0 var(--border-color);
		padding: 20px;
		height: fit-content;
	}

	:global(.booklub-mode-selector-grid) {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	:global(.booklub-mode-card) {
		display: flex;
		align-items: center;
		gap: 14px;
		width: 100%;
		min-height: 44px;
		background-color: var(--bg-surface-elevated);
		border: 2.5px solid var(--border-color);
		border-radius: var(--radius-md);
		box-shadow: 0 3px 0 var(--border-color);
		padding: 14px;
		text-align: left;
		cursor: pointer;
		color: var(--text-primary);
		transition: transform 140ms var(--ease-out), border-color 140ms var(--ease-out);
	}

	:global(.booklub-mode-card[data-checked]) {
		border-color: var(--brand-primary);
		box-shadow: 0 4px 0 var(--brand-primary);
		transform: translateY(-2px);
	}

	.mode-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border: 2px solid var(--border-color);
		border-radius: 10px;
		flex-shrink: 0;
		color: #ffffff;
	}

	.roulette-icon {
		background-color: var(--brand-primary);
	}

	.poll-icon {
		background-color: var(--color-blue-base);
	}

	.mode-text {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.mode-title {
		font-size: 0.95rem;
		font-weight: 800;
		margin: 0;
	}

	.mode-desc {
		font-size: 0.78rem;
		color: var(--text-muted);
		line-height: 1.3;
		margin: 0;
	}

	.poll-settings-box {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 12px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
	}

	.subsection-heading {
		font-size: 0.82rem;
		font-weight: 800;
		letter-spacing: 0.04em;
		color: var(--text-muted);
		margin: 0;
	}

	.duration-presets-row {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
	}

	.preset-btn {
		padding: 8px 14px;
		min-height: 40px;
		background-color: var(--bg-surface);
		color: var(--text-primary);
		border: 2px solid var(--border-color);
		border-radius: 6px;
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.8rem;
		cursor: pointer;
		box-shadow: 0 2px 0 var(--border-color);
	}

	.preset-btn.active {
		background-color: var(--color-blue-base);
		color: #ffffff;
	}

	.launch-action-section {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-top: 8px;
	}

	.error-banner {
		padding: 8px 12px;
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-size: 0.82rem;
		font-weight: 700;
	}

	.success-banner {
		padding: 8px 12px;
		background-color: var(--color-green-base);
		color: var(--color-green-text);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-size: 0.82rem;
		font-weight: 700;
	}

	.nomination-tray-section {
		display: flex;
		flex-direction: column;
		gap: 12px;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-lg);
		box-shadow: var(--depth-card);
		padding: 20px;
	}

	.nomination-header-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}

	.ranked-icon {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
	}
</style>
