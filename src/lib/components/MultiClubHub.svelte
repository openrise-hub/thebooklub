<script lang="ts">
import { invalidateAll } from "$app/navigation";
import { ROUTES } from "$lib/constants/routes";
import { useI18n } from "$lib/i18n";
import { toast } from "@ui-sdk/svelte/toast";
import type { HubClubSummary, HubPendingRequest } from "../../routes/+page.server";
import BrandLogo from "./BrandLogo.svelte";
import Button from "./Button.svelte";
import Card from "./Card.svelte";

interface Props {
	myClubs: HubClubSummary[];
	pendingJoinRequests: HubPendingRequest[];
}

const { myClubs, pendingJoinRequests }: Props = $props();
const { t } = useI18n();

let updatingClubId = $state<string | null>(null);
let quickPages = $state<Record<string, string>>({});

function getPageInput(club: HubClubSummary): string {
	return quickPages[club.id] ?? String(club.currentPage);
}

async function handleQuickProgressSave(club: HubClubSummary) {
	if (!club.activeCycle || updatingClubId) return;
	const raw = Number.parseInt(getPageInput(club), 10);
	if (Number.isNaN(raw) || raw < 0) return;

	const clamped = Math.min(club.activeCycle.pageCount, Math.max(0, raw));
	updatingClubId = club.id;
	try {
		const res = await fetch(ROUTES.API_CLUB_PROGRESS(club.id), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				currentPage: clamped,
				totalPages: club.activeCycle.pageCount,
			}),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			toast.error(data.error || t("common_error"));
			return;
		}
		quickPages = { ...quickPages, [club.id]: String(clamped) };
		toast.success(t("hub_progress_updated"));
		await invalidateAll();
	} catch {
		toast.error(t("common_error"));
	} finally {
		updatingClubId = null;
	}
}
</script>

<section class="hub-section" aria-labelledby="my-clubs-heading">
	<div class="hub-header">
		<div>
			<h2 id="my-clubs-heading" class="hub-title">{t("hub_my_clubs_title")}</h2>
			<p class="hub-subtitle">{t("hub_my_clubs_subtitle")}</p>
		</div>
		<a href={ROUTES.CLUB_NEW} class="hub-create-link">
			+ {t("landing_create_club_button")}
		</a>
	</div>

	{#if pendingJoinRequests.length > 0}
		<div class="pending-banner" role="status">
			<span class="pending-label">{t("hub_pending_requests_title")}:</span>
			<div class="pending-pills">
				{#each pendingJoinRequests as req (req.id)}
					<span class="pending-pill">{req.clubName}</span>
				{/each}
			</div>
		</div>
	{/if}

	{#if myClubs.length === 0}
		<Card padding="lg" class="hub-empty-card">
			<div class="hub-empty">
				<h3 class="hub-empty-title">{t("hub_no_clubs_title")}</h3>
				<p class="hub-empty-desc">{t("hub_no_clubs_desc")}</p>
			</div>
		</Card>
	{:else}
		<div class="hub-grid">
			{#each myClubs as club, idx (club.id)}
				<Card padding="md" class={`hub-club-card club-stripe-${idx % 4}`}>
					<div class="club-card-top">
						<div class="club-cover-thumb">
							{#if club.activeCycle?.bookCoverUrl}
								<img
									src={club.activeCycle.bookCoverUrl}
									alt={club.activeCycle.bookTitle}
									width="64"
									height="92"
									class="cover-img"
								/>
							{:else}
								<div class="cover-fallback" aria-hidden="true">
									<BrandLogo size={28} />
								</div>
							{/if}
						</div>

						<div class="club-meta">
							<div class="club-badges-row">
								<span class="role-badge role-{club.role}">{club.role}</span>
								<span class="meta-badge">{club.memberCount} {t("hub_members_label")}</span>
								{#if club.needsMyVote}
									<span class="alert-badge vote-badge">{t("hub_vote_needed")}</span>
								{:else if club.hasOpenPoll}
									<span class="meta-badge poll-badge">{t("hub_poll_open")}</span>
								{/if}
								{#if club.pendingRequestCount > 0}
									<span class="alert-badge req-badge">
										{club.pendingRequestCount} {t("hub_pending_short")}
									</span>
								{/if}
							</div>

							<h3 class="club-title">{club.name}</h3>

							{#if club.activeCycle}
								<p class="club-book">
									<strong>{club.activeCycle.bookTitle}</strong>
									{#if club.activeCycle.bookAuthors.length > 0}
										<span> {t("hero_by_authors", { authors: club.activeCycle.bookAuthors.join(", ") })}</span>
									{/if}
								</p>
							{:else}
								<p class="club-book muted">{t("dashboard_no_active_cycle")}</p>
							{/if}
						</div>
					</div>

					{#if club.activeCycle}
						<div class="hub-progress-block">
							<div class="progress-row">
								<span class="progress-stat">
									{t("hero_progress_pages", { page: club.currentPage, total: club.activeCycle.pageCount, percent: club.activeCycle.progressPercent })}
								</span>
								<span class="messages-stat">
									{club.spoilerSafeMessageCount} {t("hub_safe_messages")}
								</span>
							</div>
							<div
								class="progress-track"
								role="progressbar"
								aria-valuenow={club.currentPage}
								aria-valuemin={0}
								aria-valuemax={club.activeCycle.pageCount}
							>
								<div
									class="progress-fill"
									style="transform: scaleX({club.activeCycle.progressPercent / 100});"
								></div>
							</div>

							<div class="quick-progress-row">
								<label class="sr-only" for="quick-page-{club.id}">{t("hub_quick_page_label")}</label>
								<input
									id="quick-page-{club.id}"
									type="number"
									min="0"
									max={club.activeCycle.pageCount}
									class="quick-page-input"
									value={getPageInput(club)}
									oninput={(e) => {
										quickPages = { ...quickPages, [club.id]: e.currentTarget.value };
									}}
								/>
								<Button
									variant="green"
									size="sm"
									disabled={updatingClubId === club.id}
									onclick={() => handleQuickProgressSave(club)}
								>
									{t("hub_update_page_btn")}
								</Button>
								<a href={ROUTES.CLUB_DASHBOARD(club.id)} class="open-club-link">
									<span>{t("hub_open_club")}</span>
									<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M4 10 H16" />
										<path d="M11.5 5.5 L16 10 L11.5 14.5" />
									</svg>
								</a>
							</div>
						</div>
					{:else}
						<div class="hub-footer-row">
							<a href={ROUTES.CLUB_DASHBOARD(club.id)} class="open-club-link">
								<span>{t("hub_open_club")}</span>
								<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="M4 10 H16" />
									<path d="M11.5 5.5 L16 10 L11.5 14.5" />
								</svg>
							</a>
						</div>
					{/if}
				</Card>
			{/each}
		</div>
	{/if}
</section>

<style>
	.hub-section {
		width: 100%;
		max-width: 1080px;
		margin: 0 auto 32px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.hub-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}

	.hub-title {
		margin: 0;
		font-family: var(--font-display);
		font-size: 1.65rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-on-stage);
		text-shadow: 0 3px 0 rgba(0, 0, 0, 0.25);
	}

	.hub-subtitle {
		margin: 2px 0 0;
		font-size: 0.95rem;
		color: var(--text-on-stage-muted);
		font-weight: 700;
	}

	.hub-create-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 8px 18px;
		border: var(--border-chunky);
		border-radius: 999px;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		box-shadow: var(--bevel-highlight), 0 4px 0 var(--color-yellow-shadow);
		font-family: var(--font-display);
		font-weight: 800;
		font-size: 0.85rem;
		text-transform: uppercase;
		text-decoration: none;
		transition: transform 110ms var(--ease-out);
	}

	.hub-create-link:hover {
		filter: brightness(1.06);
	}

	.pending-banner {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
		padding: 12px 16px;
		background-color: var(--bg-surface);
		border: 2.5px solid var(--color-yellow-base);
		border-radius: var(--radius-md);
		box-shadow: 0 3px 0 var(--border-color);
	}

	.pending-label {
		font-size: 0.82rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-primary);
	}

	.pending-pills {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}

	.pending-pill {
		font-size: 0.8rem;
		font-weight: 800;
		padding: 3px 10px;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border: 1.5px solid var(--color-yellow-shadow);
		border-radius: var(--radius-sm);
	}

	.hub-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(310px, 1fr));
		gap: 18px;
	}

	:global(.hub-club-card) {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding-top: 28px;
		transition: transform 140ms var(--ease-out), box-shadow 140ms var(--ease-out);
	}

	@media (hover: hover) and (pointer: fine) {
		:global(.hub-club-card:hover) {
			transform: translateY(-3px);
		}
	}

	:global(.hub-club-card)::before {
		content: "";
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		height: 8px;
	}

	:global(.club-stripe-0)::before {
		background-color: var(--color-red-base);
	}

	:global(.club-stripe-1)::before {
		background-color: var(--color-blue-base);
	}

	:global(.club-stripe-2)::before {
		background-color: var(--color-yellow-base);
	}

	:global(.club-stripe-3)::before {
		background-color: var(--color-green-base);
	}

	.club-card-top {
		display: flex;
		gap: 14px;
		align-items: flex-start;
	}

	.club-cover-thumb {
		width: 60px;
		height: 88px;
		flex-shrink: 0;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		overflow: hidden;
		background-color: var(--bg-surface-elevated);
	}

	.cover-img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.cover-fallback {
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text-muted);
	}

	.club-meta {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.club-badges-row {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.role-badge,
	.meta-badge,
	.alert-badge {
		font-size: 0.7rem;
		font-weight: 800;
		text-transform: uppercase;
		padding: 2px 7px;
		border-radius: 4px;
		border: 1.5px solid var(--border-color);
	}

	.role-admin {
		background-color: var(--brand-primary);
		color: #ffffff;
	}

	.role-moderator {
		background-color: var(--color-blue-base);
		color: var(--color-blue-text);
	}

	.role-member,
	.meta-badge {
		background-color: var(--bg-surface-elevated);
		color: var(--text-muted);
	}

	.vote-badge {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border-color: var(--color-yellow-shadow);
	}

	.req-badge {
		background-color: var(--color-red-base);
		color: var(--color-red-text);
	}

	.club-title {
		margin: 0;
		font-size: 1.15rem;
		font-weight: 800;
		color: var(--text-primary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.club-book {
		margin: 0;
		font-size: 0.85rem;
		color: var(--text-primary);
		line-height: 1.35;
	}

	.club-book.muted {
		color: var(--text-muted);
		font-style: italic;
	}

	.hub-progress-block {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.progress-row {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		font-size: 0.78rem;
		font-weight: 800;
	}

	.progress-stat {
		color: var(--brand-primary);
	}

	.messages-stat {
		color: var(--text-muted);
	}

	.progress-track {
		height: 10px;
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: 4px;
		overflow: hidden;
	}

	.progress-fill {
		width: 100%;
		height: 100%;
		transform-origin: left;
		background-color: var(--color-green-base);
		transition: transform 0.25s ease;
	}

	.quick-progress-row,
	.hub-footer-row {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		margin-top: 4px;
	}

	.quick-page-input {
		width: 74px;
		min-height: 44px;
		padding: 6px 8px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-weight: 800;
		text-align: center;
	}

	.open-club-link {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 6px 14px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-weight: 800;
		font-size: 0.85rem;
		text-decoration: none;
	}

	.open-club-link:hover {
		background-color: var(--brand-primary);
		color: #ffffff;
	}

	.hub-empty {
		text-align: center;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.hub-empty-title {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 800;
	}

	.hub-empty-desc {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.9rem;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
