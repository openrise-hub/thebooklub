<script lang="ts">
import { type PollCandidate, formatPollCountdown } from "$lib/club/poll";
import type { RankedChoiceTally } from "$lib/club/ranked-choice";
import type { CandidateBook } from "$lib/club/selection";
import { POLL_TICK_INTERVAL_MS } from "$lib/constants/selection";
import { useI18n } from "$lib/i18n";
import { onDestroy, onMount, untrack } from "svelte";
import Button from "./Button.svelte";

interface Props {
	candidates: PollCandidate[];
	endsAt: string;
	userRankings?: string[] | null;
	rankedTally?: RankedChoiceTally | null;
	onrankvote?: (rankings: string[]) => Promise<void>;
	onsetactive?: (winner: CandidateBook) => void;
	onspintiebreaker?: (tied: CandidateBook[]) => void;
	disabled?: boolean;
}

const {
	candidates = [],
	endsAt,
	userRankings = null,
	rankedTally = null,
	onrankvote,
	onsetactive,
	onspintiebreaker,
	disabled = false,
}: Props = $props();
const { t } = useI18n();

let orderedIds = $state<string[]>(
	untrack(() =>
		userRankings && userRankings.length > 0 ? [...userRankings] : candidates.map((c) => c.id),
	),
);
let hasSubmitted = $state(untrack(() => Boolean(userRankings && userRankings.length > 0)));
let isSubmitting = $state(false);
let voteError = $state<string | null>(null);
let now = $state(new Date());
let timerInterval: ReturnType<typeof setInterval> | null = null;

const countdown = $derived(formatPollCountdown(endsAt, now));
const candidateById = $derived(new Map(candidates.map((c) => [c.id, c])));
const isRevealed = $derived(hasSubmitted || countdown.isExpired);

$effect(() => {
	if (userRankings && userRankings.length > 0) {
		orderedIds = [...userRankings];
		hasSubmitted = true;
	} else if (orderedIds.length === 0 && candidates.length > 0) {
		orderedIds = candidates.map((c) => c.id);
	}
});

onMount(() => {
	now = new Date();
	timerInterval = setInterval(() => {
		now = new Date();
	}, POLL_TICK_INTERVAL_MS);
});

onDestroy(() => {
	if (timerInterval) {
		clearInterval(timerInterval);
	}
});

function moveRank(index: number, delta: -1 | 1) {
	const nextIndex = index + delta;
	if (nextIndex < 0 || nextIndex >= orderedIds.length) return;
	const copy = [...orderedIds];
	const [moved] = copy.splice(index, 1);
	copy.splice(nextIndex, 0, moved);
	orderedIds = copy;
}

async function handleSubmitBallot() {
	if (isSubmitting || disabled || countdown.isExpired || orderedIds.length === 0) return;
	isSubmitting = true;
	voteError = null;
	try {
		if (onrankvote) {
			await onrankvote(orderedIds);
		}
		hasSubmitted = true;
	} catch (err) {
		voteError = err instanceof Error ? err.message : "Failed to submit ranked ballot";
	} finally {
		isSubmitting = false;
	}
}
</script>

<div class="ranked-poll-container" aria-label={t("ranked_poll_title")}>
	<div class="poll-header">
		<div class="poll-title-group">
			<h3 class="poll-heading">{t("ranked_poll_title")}</h3>
			<span class="status-badge" class:expired={countdown.isExpired}>
				{#if countdown.isExpired}
					{t("selection_ballot_closed")}
				{:else if hasSubmitted}
					{t("selection_vote_recorded")}
				{:else}
					{t("ranked_ballot_active")}
				{/if}
			</span>
		</div>

		<div class="countdown-badge" class:is-closed={countdown.isExpired} role="timer">
			<span>{countdown.label}</span>
		</div>
	</div>

	{#if voteError}
		<div class="poll-error-banner" role="alert">{voteError}</div>
	{/if}

	{#if !countdown.isExpired && !hasSubmitted}
		<p class="ranked-instructions">{t("ranked_instructions")}</p>

		<ol class="ranking-list">
			{#each orderedIds as cid, index (cid)}
				{@const book = candidateById.get(cid)}
				{#if book}
					<li class="ranking-item" style="border-left-color: {book.colorHex};">
						<span class="rank-pill">#{index + 1}</span>
						<div class="book-info">
							<strong class="book-title">{book.title}</strong>
							<span class="book-author">by {book.author} ({book.totalPages}p)</span>
						</div>
						<div class="rank-controls">
							<button
								type="button"
								class="rank-move-btn"
								disabled={index === 0 || isSubmitting}
								onclick={() => moveRank(index, -1)}
								aria-label="Move {book.title} up"
							>
								&uarr;
							</button>
							<button
								type="button"
								class="rank-move-btn"
								disabled={index === orderedIds.length - 1 || isSubmitting}
								onclick={() => moveRank(index, 1)}
								aria-label="Move {book.title} down"
							>
								&darr;
							</button>
						</div>
					</li>
				{/if}
			{/each}
		</ol>

		<div class="submit-row">
			<Button
				variant="purple"
				size="md"
				disabled={isSubmitting || disabled}
				onclick={handleSubmitBallot}
			>
				{isSubmitting ? t("common_loading") : t("ranked_submit_ballot")}
			</Button>
		</div>
	{/if}

	{#if isRevealed && rankedTally}
		<div class="runoff-results">
			<div class="runoff-summary-header">
				<h4 class="runoff-heading">{t("ranked_rounds_heading")}</h4>
				<span class="ballot-count">{rankedTally.totalBallots} {t("ranked_ballots_cast")}</span>
			</div>

			{#if countdown.isExpired && rankedTally.winner}
				{@const winner = rankedTally.winner}
				<div class="outcome-card winner-card">
					<div>
						<span class="outcome-tag">{t("ranked_majority_winner")}</span>
						<h4 class="outcome-title">{winner.title}</h4>
						<p class="outcome-sub">by {winner.author}</p>
					</div>
					{#if onsetactive}
						<Button variant="green" size="md" onclick={() => onsetactive(winner)}>
							{t("selection_set_active_cycle")}
						</Button>
					{/if}
				</div>
			{:else if countdown.isExpired && rankedTally.isTie}
				<div class="outcome-card tie-card">
					<div>
						<span class="outcome-tag">{t("ranked_exact_tie")}</span>
						<p class="outcome-sub">
							{rankedTally.tiedCandidates.map((c) => c.title).join(", ")}
						</p>
					</div>
					{#if onspintiebreaker}
						<Button
							variant="yellow"
							size="md"
							onclick={() => onspintiebreaker(rankedTally.tiedCandidates)}
						>
							{t("selection_spin_tie_breaker")}
						</Button>
					{/if}
				</div>
			{/if}

			{#if rankedTally.rounds.length === 0}
				<p class="empty-tally">{t("ranked_no_ballots")}</p>
			{:else}
				<div class="rounds-stack">
					{#each rankedTally.rounds as round (round.roundNumber)}
						<div class="round-card">
							<div class="round-header">
								<strong>{t("ranked_round_label", { round: round.roundNumber })}</strong>
								<span>{round.activeBallots} active</span>
							</div>
							<div class="standings-list">
								{#each round.standings as standing (standing.candidateId)}
									{@const book = candidateById.get(standing.candidateId)}
									<div class="standing-row" class:eliminated={standing.eliminated}>
										<div class="standing-labels">
											<span>
												{book?.title ?? standing.candidateId}
												{#if standing.eliminated}
													<em class="elim-tag">({t("ranked_eliminated")})</em>
												{/if}
											</span>
											<span>{standing.votes} ({standing.percent}%)</span>
										</div>
										<div class="standing-track">
											<div
												class="standing-fill"
												style="transform: scaleX({standing.percent / 100}); background-color: {book?.colorHex ?? 'var(--brand-primary)'};"
											></div>
										</div>
									</div>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.ranked-poll-container {
		display: flex;
		flex-direction: column;
		gap: 16px;
		width: 100%;
		max-width: 860px;
		margin: 0 auto;
	}

	.poll-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		padding: 14px 18px;
		box-shadow: 0 4px 0 var(--border-color);
	}

	.poll-title-group {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.poll-heading {
		margin: 0;
		font-size: 1.2rem;
		font-weight: 800;
	}

	.status-badge {
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		padding: 3px 8px;
		color: var(--brand-primary);
	}

	.status-badge.expired,
	.countdown-badge.is-closed {
		color: var(--color-red-base);
	}

	.countdown-badge {
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		padding: 6px 12px;
		font-weight: 800;
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
	}

	.poll-error-banner {
		padding: 10px 14px;
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		border: var(--border-chunky);
		border-radius: var(--radius-sm);
		font-weight: 800;
		font-size: 0.85rem;
	}

	.ranked-instructions {
		margin: 0;
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--text-muted);
	}

	.ranking-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.ranking-item {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 14px;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-left-width: 6px;
		border-radius: var(--radius-md);
		box-shadow: 0 3px 0 var(--border-color);
	}

	.rank-pill {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 38px;
		height: 38px;
		background-color: var(--brand-primary);
		color: #ffffff;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-weight: 800;
		font-size: 0.9rem;
	}

	.book-info {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.book-title {
		font-size: 1rem;
		color: var(--text-primary);
	}

	.book-author {
		font-size: 0.82rem;
		color: var(--text-muted);
		font-weight: 600;
	}

	.rank-controls {
		display: flex;
		gap: 6px;
	}

	.rank-move-btn {
		min-width: 44px;
		min-height: 44px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-weight: 800;
		font-size: 1rem;
		cursor: pointer;
	}

	.rank-move-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.submit-row {
		display: flex;
		justify-content: flex-end;
	}

	.runoff-results {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.runoff-summary-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
	}

	.runoff-heading {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.ballot-count {
		font-size: 0.82rem;
		font-weight: 800;
		color: var(--text-muted);
	}

	.outcome-card {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		padding: 16px;
		border-radius: var(--radius-md);
		background-color: var(--bg-surface-elevated);
		border: 3px solid var(--color-green-base);
	}

	.tie-card {
		border-color: var(--color-yellow-base);
	}

	.outcome-tag {
		font-size: 0.72rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--color-green-base);
	}

	.tie-card .outcome-tag {
		color: var(--color-yellow-base);
	}

	.outcome-title {
		margin: 2px 0 0;
		font-size: 1.15rem;
		font-weight: 800;
	}

	.outcome-sub {
		margin: 2px 0 0;
		font-size: 0.85rem;
		color: var(--text-muted);
		font-weight: 700;
	}

	.rounds-stack {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.round-card {
		padding: 14px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-md);
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.round-header {
		display: flex;
		justify-content: space-between;
		font-size: 0.85rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.standings-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.standing-row.eliminated {
		opacity: 0.65;
	}

	.standing-labels {
		display: flex;
		justify-content: space-between;
		font-size: 0.85rem;
		font-weight: 700;
		margin-bottom: 4px;
	}

	.elim-tag {
		color: var(--color-red-base);
		font-style: normal;
		font-size: 0.75rem;
		margin-left: 6px;
	}

	.standing-track {
		height: 12px;
		background-color: var(--bg-primary);
		border: 1.5px solid var(--border-color);
		border-radius: 4px;
		overflow: hidden;
	}

	.standing-fill {
		width: 100%;
		height: 100%;
		transform-origin: left;
		transition: transform 0.25s ease;
	}

	.empty-tally {
		margin: 0;
		text-align: center;
		color: var(--text-muted);
		font-weight: 700;
		padding: 16px;
	}
</style>
