<script lang="ts">
import type { PollCandidate, PollOutcome } from "$lib/club/poll";
import { useI18n } from "$lib/i18n";
import Button from "./Button.svelte";

interface Props {
	pollOutcome: PollOutcome;
	onsetactive?: (winner: PollCandidate) => void;
	onspintiebreaker?: (tied: PollCandidate[]) => void;
}

const { pollOutcome, onsetactive, onspintiebreaker }: Props = $props();
const { t } = useI18n();
</script>

<div class="outcome-banner-box">
	{#if pollOutcome.isTie}
		<div class="tie-alert-card">
			<div class="tie-header">
				<span class="tie-tag">Absolute Tie!</span>
				<h4 class="tie-title">Multiple candidates received equal top votes</h4>
			</div>
			<p class="tie-sub">
				Tied books: {pollOutcome.tiedCandidates.map((c) => `"${c.title}"`).join(", ")}
			</p>
			{#if onspintiebreaker}
				<Button
					variant="yellow"
					size="md"
					onclick={() => onspintiebreaker(pollOutcome.tiedCandidates)}
					ariaLabel="Spin tie-breaker roulette between tied books"
				>
					{t("selection_spin_tie_breaker")}
				</Button>
			{/if}
		</div>
	{:else if pollOutcome.winner}
		{@const winner = pollOutcome.winner}
		<div class="winner-alert-card">
			<div class="winner-details">
				<span class="winner-tag">Winning Book</span>
				<h4 class="winner-title">{winner.title}</h4>
				<p class="winner-sub">by {winner.author} &bull; {winner.votes} votes</p>
			</div>
			{#if onsetactive}
				<Button
					variant="green"
					size="md"
					onclick={() => onsetactive(winner)}
					ariaLabel="Set {winner.title} as active reading cycle"
				>
					{t("selection_set_active_cycle")}
				</Button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.outcome-banner-box {
		width: 100%;
	}

	.tie-alert-card {
		display: flex;
		flex-direction: column;
		gap: 10px;
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		border: 3px solid var(--color-yellow-base);
		border-radius: var(--radius-md);
		padding: 16px;
		box-shadow: 0 4px 0 var(--border-color);
	}

	.tie-tag {
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--color-yellow-base);
	}

	.tie-title {
		font-size: 1.1rem;
		font-weight: 800;
	}

	.tie-sub {
		font-size: 0.85rem;
		color: var(--text-muted);
		font-weight: 700;
	}

	.winner-alert-card {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 14px;
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		border: 3px solid var(--color-green-base);
		border-radius: var(--radius-md);
		padding: 16px;
		box-shadow: 0 4px 0 var(--border-color);
	}

	.winner-tag {
		font-size: 0.72rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--color-green-base);
	}

	.winner-title {
		font-size: 1.2rem;
		font-weight: 800;
	}

	.winner-sub {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--text-muted);
	}
</style>
