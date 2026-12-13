<script lang="ts">
import { type ReadingCheckpoint, evaluateCheckpointPace } from "$lib/club/checkpoints";
import {
	type RaceMember,
	calculateProgressPercent,
	formatRacerTooltip,
	groupMembersByPosition,
} from "$lib/club/progress";
import { useI18n } from "$lib/i18n";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/svelte/tooltip";
import Avatar from "./Avatar.svelte";

interface Props {
	members: RaceMember[];
	totalPages: number;
	readingCheckpoints?: ReadingCheckpoint[];
	currentUserPage?: number;
}

const {
	members = [],
	totalPages = 1,
	readingCheckpoints = [],
	currentUserPage = 0,
}: Props = $props();
const { t } = useI18n();

const checkpoints = $derived([
	{ label: t("social_checkpoint_start"), percent: 0 },
	{ label: "25%", percent: 25 },
	{ label: "50%", percent: 50 },
	{ label: "75%", percent: 75 },
	{ label: t("social_checkpoint_finish"), percent: 100 },
]);

const safeTotalPages = $derived(Math.max(1, totalPages));
const racerGroups = $derived(groupMembersByPosition(members, safeTotalPages));
const leadPage = $derived(
	members.length > 0
		? Math.min(safeTotalPages, Math.max(0, ...members.map((m) => m.currentPage)))
		: 0,
);
const paceStatus = $derived(
	evaluateCheckpointPace(currentUserPage, safeTotalPages, readingCheckpoints),
);
</script>

<div class="race-track-wrapper" aria-label="Social Reading Race Track">
	<div class="race-header">
		<div class="race-title-group">
			<span class="race-icon" aria-hidden="true">
				<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
					<path d="M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6h-5.6z"/>
				</svg>
			</span>
			<h3 class="race-title">{t("social_race_track_title")}</h3>
		</div>
		<span class="race-stats">
			{t("social_readers_on_track", {
				count: `${members.length} ${members.length === 1 ? t("social_reader_singular") : t("social_reader_plural")}`,
			})}
		</span>
	</div>

	{#if paceStatus.activeCheckpoint && paceStatus.status !== "none"}
		<div class="pace-nudge-bar pace-{paceStatus.status}" role="status">
			<span class="pace-title">{paceStatus.activeCheckpoint.title} (Page {paceStatus.activeCheckpoint.targetPage})</span>
			<span class="pace-delta">
				{#if paceStatus.status === "completed"}
					{t("pace_completed")}
				{:else if paceStatus.status === "ahead"}
					{t("pace_ahead", { pages: paceStatus.pagesDelta })}
				{:else if paceStatus.status === "on_track"}
					{t("pace_on_track")}
				{:else}
					{t("pace_behind", { pages: Math.abs(paceStatus.pagesDelta) })}
				{/if}
			</span>
		</div>
	{/if}

	<div class="track-card">
		<div
			class="track-bar"
			role="progressbar"
			aria-valuemin={0}
			aria-valuemax={safeTotalPages}
			aria-valuenow={leadPage}
			aria-label="Reading progress race"
		>
			{#each checkpoints as point (point.percent)}
				<div class="checkpoint-line" style="left: {point.percent}%;">
					<span
						class="checkpoint-label"
						class:is-start={point.percent === 0}
						class:is-end={point.percent === 100}
					>
						{point.label}
					</span>
				</div>
			{/each}

			{#each readingCheckpoints as milestone (milestone.id)}
				{@const pct = calculateProgressPercent(milestone.targetPage, safeTotalPages)}
				<div
					class="milestone-pin"
					style="left: clamp(12px, {pct}%, calc(100% - 12px));"
					title="{milestone.title} - Page {milestone.targetPage}"
					aria-label="Checkpoint {milestone.title} at page {milestone.targetPage}"
				></div>
			{/each}

			<div class="racers-layer" aria-label="Racers on track">
				{#each racerGroups as group (group.page)}
					{@const tooltip = formatRacerTooltip(group.members, group.page, safeTotalPages, group.percent)}
					<div
						class="racer-position-anchor"
						style="left: clamp(22px, {group.percent}%, calc(100% - 22px));"
					>
						<Tooltip delay={150} toggleable>
							<TooltipTrigger
								class={`racer-cluster-node ${group.members.length > 1 ? "is-tie" : ""}`.trim()}
								aria-label={`${tooltip.title}: ${tooltip.subtitle}`}
							>
								<div class="avatar-stack">
									{#each group.members as member, idx (member.id)}
										<div class="stacked-avatar-wrapper" style="z-index: {idx + 1};">
											<Avatar
												src={member.avatarUrl}
												username={member.username}
												size="sm"
											/>
										</div>
									{/each}
								</div>
							</TooltipTrigger>
							<TooltipContent side="top" sideOffset={8} collisionPadding={12} class="booklub-racer-tooltip">
								<span class="tooltip-name">{tooltip.title}</span>
								<span class="tooltip-page">{tooltip.subtitle}</span>
							</TooltipContent>
						</Tooltip>
					</div>
				{/each}
			</div>
		</div>
	</div>
</div>

<style>
	.race-track-wrapper {
		display: flex;
		flex-direction: column;
		gap: 12px;
		width: 100%;
	}

	.pace-nudge-bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
		padding: 8px 14px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		font-size: 0.82rem;
		font-weight: 800;
	}

	.pace-ahead,
	.pace-completed,
	.pace-on_track {
		border-color: var(--color-green-base);
	}

	.pace-behind {
		border-color: var(--color-yellow-base);
	}

	.pace-delta {
		color: var(--brand-primary);
		text-transform: uppercase;
	}

	.milestone-pin {
		position: absolute;
		top: -5px;
		width: 12px;
		height: 12px;
		transform: translateX(-50%) rotate(45deg);
		background-color: var(--color-yellow-base);
		border: 2px solid var(--border-color);
		z-index: 3;
	}

	.race-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 8px;
	}

	.race-title-group {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.race-icon {
		display: flex;
		align-items: center;
		color: var(--color-yellow-base);
	}

	.race-title {
		font-family: var(--font-sans);
		font-size: 1.15rem;
		font-weight: 900;
		text-transform: uppercase;
		letter-spacing: -0.01em;
		color: var(--text-primary);
		margin: 0;
	}

	.race-stats {
		font-family: var(--font-sans);
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.track-card {
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-lg);
		box-shadow: 0 4px 0 var(--border-color);
		padding: 36px 24px 24px 24px;
		position: relative;
	}

	.track-bar {
		position: relative;
		height: 44px;
		background-color: var(--bg-surface-elevated);
		border: 2.5px solid var(--border-color);
		border-radius: var(--radius-md);
		width: 100%;
	}

	.checkpoint-line {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 2px;
		background-color: var(--border-color);
		opacity: 0.35;
		transform: translateX(-50%);
	}

	.checkpoint-label {
		position: absolute;
		top: -24px;
		left: 50%;
		transform: translateX(-50%);
		font-family: var(--font-sans);
		font-size: 0.72rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
		white-space: nowrap;
	}

	.checkpoint-label.is-start {
		left: 0;
		transform: none;
	}

	.checkpoint-label.is-end {
		left: auto;
		right: 0;
		transform: none;
	}

	.racers-layer {
		position: absolute;
		inset: 0;
	}

	.racer-position-anchor {
		position: absolute;
		top: 50%;
		transform: translate(-50%, -50%);
		z-index: 5;
	}

	.racer-position-anchor:hover,
	.racer-position-anchor:focus-within {
		z-index: 30;
	}

	:global(.racer-cluster-node) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		background: none;
		border: none;
		padding: 4px;
		border-radius: 999px;
		cursor: pointer;
		transition: transform 150ms var(--ease-out);
	}

	@media (hover: hover) and (pointer: fine) {
		:global(.racer-cluster-node:hover) {
			transform: scale(1.12) translateY(-4px);
		}
	}

	:global(.racer-cluster-node:focus-visible) {
		transform: scale(1.12) translateY(-4px);
	}

	.avatar-stack {
		display: flex;
		flex-direction: column-reverse;
		align-items: center;
	}

	.stacked-avatar-wrapper {
		margin-top: -12px;
		transition: margin-top 120ms var(--ease-out);
	}

	.stacked-avatar-wrapper:last-child {
		margin-top: 0;
	}

	:global(.racer-cluster-node:hover) .stacked-avatar-wrapper,
	:global(.racer-cluster-node:focus-visible) .stacked-avatar-wrapper {
		margin-top: -4px;
	}

	:global(.booklub-racer-tooltip) {
		background-color: var(--text-primary);
		color: var(--bg-surface);
		padding: 6px 10px;
		border-radius: var(--radius-sm);
		border: 2px solid var(--border-color);
		font-family: var(--font-sans);
		font-size: 0.75rem;
		font-weight: 700;
		display: flex;
		flex-direction: column;
		align-items: center;
		white-space: nowrap;
		box-shadow: 0 4px 0 var(--border-color);
		transform-origin: var(--transform-origin);
		transition: opacity 140ms var(--ease-out), transform 140ms var(--ease-out);
	}

	:global(.booklub-racer-tooltip[data-starting-style]),
	:global(.booklub-racer-tooltip[data-ending-style]) {
		opacity: 0;
		transform: scale(0.95);
	}

	:global(.booklub-racer-tooltip[data-instant]) {
		transition-duration: 0ms;
	}

	.tooltip-name {
		font-weight: 900;
	}

	.tooltip-page {
		opacity: 0.88;
		font-size: 0.7rem;
		font-variant-numeric: tabular-nums;
	}

	@media (max-width: 600px) {
		.track-card {
			padding: 32px 14px 20px 14px;
		}

		.checkpoint-label {
			font-size: 0.65rem;
		}
	}
</style>
