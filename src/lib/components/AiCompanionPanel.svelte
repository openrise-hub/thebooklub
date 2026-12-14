<script lang="ts">
import { invalidateAll } from "$app/navigation";
import { ROUTES } from "$lib/constants/routes";
import { useI18n } from "$lib/i18n";
import type {
	CompanionMode,
	CompanionRecommendation,
	CompanionResult,
} from "$lib/server/companion-engine";
import Button from "./Button.svelte";

interface Props {
	clubId: string;
	currentPage: number;
	totalPages: number;
	hasActiveCycle: boolean;
}

const { clubId, currentPage, totalPages, hasActiveCycle }: Props = $props();
const { t } = useI18n();

let activeMode = $state<CompanionMode>("recap");
let result = $state<CompanionResult | null>(null);
let isLoading = $state(false);
let errorMessage = $state<string | null>(null);
let nominatedTitles = $state<Record<string, boolean>>({});
let nominationFeedback = $state<string | null>(null);

async function runCompanion(mode: CompanionMode) {
	if (isLoading) return;
	activeMode = mode;
	isLoading = true;
	errorMessage = null;
	nominationFeedback = null;

	try {
		const res = await fetch(ROUTES.API_CLUB_COMPANION(clubId), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ mode }),
		});
		const body = await res.json();
		if (!res.ok || !body.success) {
			errorMessage = body.error || t("companion_error");
			return;
		}
		result = body.result;
	} catch {
		errorMessage = t("companion_error");
	} finally {
		isLoading = false;
	}
}

async function handleNominate(rec: CompanionRecommendation) {
	try {
		const res = await fetch(`/api/club/${clubId}/selection/nominate`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				book: {
					id: `rec-${rec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
					title: rec.title,
					authors: rec.authors,
					pageCount: rec.pageCount,
					requiresManualPages: false,
					coverUrl: null,
					sourceProvider: "open_library",
				},
			}),
		});
		const body = await res.json();
		if (res.ok && body.success) {
			nominatedTitles = { ...nominatedTitles, [rec.title]: true };
			nominationFeedback = t("companion_nominated_ok", { title: rec.title });
			await invalidateAll();
		} else {
			errorMessage = body.error || t("companion_nominate_error");
		}
	} catch {
		errorMessage = t("companion_nominate_error");
	}
}
</script>

<section class="companion-panel" aria-label={t("companion_title")}>
	<div class="companion-header">
		<div>
			<h3 class="companion-title">{t("companion_title")}</h3>
			<p class="companion-desc">{t("companion_subtitle")}</p>
		</div>
		<span class="shield-pill">
			{t("companion_page_shield", { page: currentPage, total: totalPages })}
		</span>
	</div>

	<div class="mode-actions">
		<Button
			variant={activeMode === "recap" ? "purple" : "neutral"}
			size="md"
			disabled={isLoading || !hasActiveCycle}
			onclick={() => runCompanion("recap")}
		>
			{t("companion_mode_recap")}
		</Button>
		<Button
			variant={activeMode === "prompts" ? "purple" : "neutral"}
			size="md"
			disabled={isLoading || !hasActiveCycle}
			onclick={() => runCompanion("prompts")}
		>
			{t("companion_mode_prompts")}
		</Button>
		<Button
			variant={activeMode === "recommend" ? "purple" : "neutral"}
			size="md"
			disabled={isLoading}
			onclick={() => runCompanion("recommend")}
		>
			{t("companion_mode_recommend")}
		</Button>
	</div>

	{#if errorMessage}
		<div class="status-box error" role="alert">{errorMessage}</div>
	{/if}
	{#if nominationFeedback}
		<div class="status-box ok" role="status">{nominationFeedback}</div>
	{/if}

	{#if isLoading}
		<p class="loading-copy">{t("companion_thinking")}</p>
	{:else if result}
		<article class="result-card">
			<div class="result-top">
				<h4 class="result-headline">{result.headline}</h4>
				<span class="provider-pill">
					{result.provider === "gemini" ? "Gemini AI" : t("companion_local_engine")}
				</span>
			</div>
			<p class="result-summary">{result.summary}</p>

			{#if result.bullets.length > 0 && result.recommendations.length === 0}
				<ul class="result-bullets">
					{#each result.bullets as bullet, idx (`b-${idx}`)}
						<li>{bullet}</li>
					{/each}
				</ul>
			{/if}

			{#if result.recommendations.length > 0}
				<div class="rec-grid">
					{#each result.recommendations as rec (rec.title)}
						<div class="rec-card">
							<div class="rec-meta">
								<strong>{rec.title}</strong>
								<span class="rec-author">{rec.authors.join(", ")} ({rec.pageCount}p)</span>
								<p class="rec-reason">{rec.reason}</p>
							</div>
							<Button
								variant={nominatedTitles[rec.title] ? "green" : "yellow"}
								size="sm"
								disabled={Boolean(nominatedTitles[rec.title])}
								onclick={() => handleNominate(rec)}
							>
								{nominatedTitles[rec.title] ? t("companion_nominated") : t("companion_nominate_btn")}
							</Button>
						</div>
					{/each}
				</div>
			{/if}
		</article>
	{:else}
		<p class="empty-copy">{t("companion_pick_prompt")}</p>
	{/if}
</section>

<style>
	.companion-panel {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.companion-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}

	.companion-title {
		margin: 0;
		font-size: 1.2rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.companion-desc {
		margin: 4px 0 0;
		color: var(--text-muted);
		font-size: 0.9rem;
	}

	.shield-pill,
	.provider-pill {
		padding: 4px 10px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
		font-size: 0.76rem;
		font-weight: 800;
	}

	.shield-pill {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
	}

	.provider-pill {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
	}

	.mode-actions {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}

	.status-box {
		padding: 10px 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-weight: 800;
		font-size: 0.86rem;
	}

	.status-box.error {
		background-color: var(--color-red-base);
		color: var(--color-red-text);
	}

	.status-box.ok {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
	}

	.result-card {
		padding: 16px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-md);
		background-color: var(--bg-surface-elevated);
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.result-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		flex-wrap: wrap;
	}

	.result-headline {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 800;
	}

	.result-summary {
		margin: 0;
		font-size: 0.92rem;
		color: var(--text-muted);
		line-height: 1.45;
	}

	.result-bullets {
		margin: 0;
		padding-left: 20px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 0.9rem;
	}

	.rec-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
		gap: 12px;
	}

	.rec-card {
		padding: 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 10px;
	}

	.rec-meta {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.rec-author {
		font-size: 0.8rem;
		font-weight: 800;
		color: var(--text-muted);
	}

	.rec-reason {
		margin: 4px 0 0;
		font-size: 0.85rem;
		line-height: 1.4;
	}

	.loading-copy,
	.empty-copy {
		color: var(--text-muted);
		font-weight: 700;
		font-size: 0.9rem;
		margin: 8px 0;
	}
</style>
