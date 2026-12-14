<script lang="ts">
import type { ClubTasteDna } from "$lib/club/taste-dna";
import { ADVANCED_CRITERIA_KEYS, type AdvancedCriteriaKey } from "$lib/constants/ratings";
import { type MessageKey, useI18n } from "$lib/i18n";
import Card from "./Card.svelte";

interface Props {
	dna: ClubTasteDna;
}

const { dna }: Props = $props();
const { t } = useI18n();

const LABELS: Record<AdvancedCriteriaKey, MessageKey> = {
	plot: "ratings_plot",
	characters: "ratings_characters",
	pacing: "ratings_pacing",
	writing: "ratings_writing",
	emotion: "ratings_emotion",
};

let selectedUserId = $state<string>("");

const selectedProfile = $derived(dna.members.find((m) => m.userId === selectedUserId) ?? null);

const CX = 140;
const CY = 132;
const RADIUS = 86;

function polarPoint(index: number, value: number): { x: number; y: number } {
	const angle = -Math.PI / 2 + (index * 2 * Math.PI) / ADVANCED_CRITERIA_KEYS.length;
	const r = (Math.max(0, Math.min(5, value)) / 5) * RADIUS;
	return {
		x: Number((CX + r * Math.cos(angle)).toFixed(1)),
		y: Number((CY + r * Math.sin(angle)).toFixed(1)),
	};
}

function polygonPoints(values: Record<AdvancedCriteriaKey, number>): string {
	return ADVANCED_CRITERIA_KEYS.map((key, idx) => {
		const pt = polarPoint(idx, values[key] ?? 0);
		return `${pt.x},${pt.y}`;
	}).join(" ");
}

function ringPoints(level: number): string {
	return ADVANCED_CRITERIA_KEYS.map((_, idx) => {
		const pt = polarPoint(idx, level);
		return `${pt.x},${pt.y}`;
	}).join(" ");
}
</script>

<Card padding="lg">
	<section class="dna-panel" aria-label={t("dna_title")}>
		<div class="dna-header">
			<div>
				<h2 class="dna-title">{t("dna_title")}</h2>
				<p class="dna-subtitle">{t("dna_subtitle")}</p>
			</div>

			{#if dna.members.length > 0}
				<label class="overlay-picker">
					<span class="picker-label">{t("dna_compare_member")}</span>
					<select bind:value={selectedUserId} class="picker-select">
						<option value="">{t("dna_club_only")}</option>
						{#each dna.members as member (member.userId)}
							<option value={member.userId}>{member.username}</option>
						{/each}
					</select>
				</label>
			{/if}
		</div>

		<div class="dna-grid">
			<div class="radar-box">
				<svg viewBox="0 0 280 264" class="radar-svg" role="img" aria-label={t("dna_radar_aria")}>
					<title>{t("dna_radar_aria")}</title>
					{#each [1, 2, 3, 4, 5] as ring (ring)}
						<polygon points={ringPoints(ring)} class="radar-ring" />
					{/each}

					{#each ADVANCED_CRITERIA_KEYS as key, idx (key)}
						{@const outer = polarPoint(idx, 5)}
						{@const labelPt = polarPoint(idx, 6.15)}
						<line x1={CX} y1={CY} x2={outer.x} y2={outer.y} class="radar-axis" />
						<text x={labelPt.x} y={labelPt.y} text-anchor="middle" class="radar-label">
							{t(LABELS[key])}
						</text>
					{/each}

					<polygon points={polygonPoints(dna.clubAverages)} class="radar-club-area" />

					{#if selectedProfile}
						<polygon points={polygonPoints(selectedProfile.criteriaAverages)} class="radar-member-area" />
					{/if}
				</svg>

				<div class="radar-legend">
					<span class="legend-item">
						<span class="swatch club"></span>
						{t("dna_club_avg")}
					</span>
					{#if selectedProfile}
						<span class="legend-item">
							<span class="swatch member"></span>
							{selectedProfile.username}
						</span>
					{/if}
				</div>
			</div>

			<div class="dna-insights">
				{#if dna.compatibilityPairs.length > 0}
					<div class="insight-group">
						<h3 class="sub-heading">{t("dna_compatibility_title")}</h3>
						<div class="pair-list">
							{#each dna.compatibilityPairs as pair (`${pair.userA}-${pair.userB}`)}
								<div class="pair-card">
									<div>
										<strong>{pair.userA} &amp; {pair.userB}</strong>
										<span class="pair-tag">{pair.label}</span>
									</div>
									<span class="match-pill">{pair.matchPercent}%</span>
								</div>
							{/each}
						</div>
					</div>
				{/if}

				{#if dna.members.length > 0}
					<div class="insight-group">
						<h3 class="sub-heading">{t("dna_archetypes_title")}</h3>
						<div class="archetype-grid">
							{#each dna.members as member (member.userId)}
								<div class="archetype-card">
									<div class="archetype-top">
										<strong>{member.username}</strong>
										<span class="arch-pill">{member.archetype}</span>
									</div>
									<p class="arch-desc">{member.archetypeSummary}</p>
								</div>
							{/each}
						</div>
					</div>
				{:else}
					<p class="empty-dna">{t("dna_empty")}</p>
				{/if}
			</div>
		</div>
	</section>
</Card>

<style>
	.dna-panel {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.dna-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 14px;
		flex-wrap: wrap;
	}

	.dna-title {
		margin: 0;
		font-size: 1.35rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.dna-subtitle {
		margin: 4px 0 0;
		color: var(--text-muted);
		font-size: 0.9rem;
	}

	.overlay-picker {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.picker-label {
		font-size: 0.78rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.picker-select {
		min-height: 40px;
		padding: 6px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-weight: 800;
	}

	.dna-grid {
		display: grid;
		grid-template-columns: 300px minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}

	.radar-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		padding: 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-md);
		background-color: var(--bg-surface-elevated);
	}

	.radar-svg {
		width: 100%;
		max-width: 280px;
		height: auto;
	}

	.radar-ring {
		fill: none;
		stroke: var(--border-color);
		stroke-opacity: 0.25;
		stroke-width: 1.5;
	}

	.radar-axis {
		stroke: var(--border-color);
		stroke-opacity: 0.35;
		stroke-width: 1.2;
	}

	.radar-label {
		fill: var(--text-primary);
		font-size: 10px;
		font-weight: 800;
		text-transform: uppercase;
	}

	.radar-club-area {
		fill: rgba(111, 66, 193, 0.32);
		stroke: var(--brand-primary);
		stroke-width: 2.5;
	}

	.radar-member-area {
		fill: rgba(255, 166, 2, 0.28);
		stroke: var(--color-yellow-base);
		stroke-width: 2.5;
	}

	.radar-legend {
		display: flex;
		gap: 12px;
		font-size: 0.8rem;
		font-weight: 800;
	}

	.legend-item {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.swatch {
		width: 12px;
		height: 12px;
		border-radius: 3px;
		border: 1.5px solid var(--border-color);
	}

	.swatch.club {
		background-color: var(--brand-primary);
	}
	.swatch.member {
		background-color: var(--color-yellow-base);
	}

	.dna-insights {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.insight-group {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.sub-heading {
		margin: 0;
		font-size: 0.9rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.pair-list,
	.archetype-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 10px;
	}

	.pair-card,
	.archetype-card {
		padding: 10px 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
	}

	.pair-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.pair-tag {
		display: block;
		font-size: 0.78rem;
		color: var(--text-muted);
		font-weight: 700;
	}

	.match-pill,
	.arch-pill {
		padding: 3px 8px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
		font-size: 0.75rem;
		font-weight: 800;
	}

	.match-pill {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
	}

	.arch-pill {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
	}

	.archetype-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		flex-wrap: wrap;
	}

	.arch-desc,
	.empty-dna {
		margin: 6px 0 0;
		font-size: 0.82rem;
		color: var(--text-muted);
	}

	@media (max-width: 780px) {
		.dna-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
