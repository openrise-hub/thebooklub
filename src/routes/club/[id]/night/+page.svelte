<script lang="ts">
import Avatar from "$lib/components/Avatar.svelte";
import Button from "$lib/components/Button.svelte";
import Card from "$lib/components/Card.svelte";
import ClubPageHeader from "$lib/components/ClubPageHeader.svelte";
import { ADVANCED_CRITERIA_KEYS, type AdvancedCriteriaKey } from "$lib/constants/ratings";
import { ROUTES } from "$lib/constants/routes";
import { type MessageKey, useI18n } from "$lib/i18n";
import type { LiveClubNightState } from "$lib/server/live-state";
import { onDestroy, onMount } from "svelte";
import type { PageData } from "./$types";

const { data }: { data: PageData } = $props();
const { t } = useI18n();

const REACTIONS = ["🔥", "👏", "🤯", "❤️", "😂"] as const;
const CRITERIA_LABELS: Record<AdvancedCriteriaKey, MessageKey> = {
	plot: "ratings_plot",
	characters: "ratings_characters",
	pacing: "ratings_pacing",
	writing: "ratings_writing",
	emotion: "ratings_emotion",
};

let session = $state<LiveClubNightState | null>(null);
let nowMs = $state(Date.now());
let rating = $state(4);
let criteria = $state<Record<AdvancedCriteriaKey, number>>({
	plot: 4,
	characters: 4,
	pacing: 4,
	writing: 4,
	emotion: 4,
});
let hotTake = $state("");
let handTopic = $state("");
let isBusy = $state(false);
let errorMessage = $state<string | null>(null);
let eventSource: EventSource | null = null;

$effect(() => {
	if (session === null && data.initialSession) {
		session = data.initialSession;
		if (data.initialSession.myBallot) {
			rating = data.initialSession.myBallot.rating;
			hotTake = data.initialSession.myBallot.hotTake ?? "";
		}
	}
});

const isHostOrStaff = $derived(
	Boolean(
		data.club.userRole === "admin" ||
			data.club.userRole === "moderator" ||
			(session && session.hostUserId === data.user?.id),
	),
);

const countdownSeconds = $derived.by(() => {
	if (session?.status !== "countdown" || !session.revealAt) return 0;
	return Math.max(0, Math.ceil((session.revealAt - nowMs) / 1000));
});

const currentSpeaker = $derived(session?.queue.find((item) => item.status === "speaking") ?? null);
const waitingSpeakers = $derived(session?.queue.filter((item) => item.status === "waiting") ?? []);

async function refreshSession() {
	try {
		const res = await fetch(ROUTES.API_CLUB_NIGHT(data.club.id));
		const body = await res.json();
		if (res.ok && body.success) {
			session = body.session;
		}
	} catch {
		return;
	}
}

async function handleStartClubNight() {
	if (isBusy) return;
	isBusy = true;
	errorMessage = null;
	try {
		const res = await fetch(ROUTES.API_CLUB_NIGHT(data.club.id), { method: "POST" });
		const body = await res.json();
		if (!res.ok || !body.success) {
			errorMessage = body.error || "Could not launch Club Night";
			return;
		}
		session = body.session;
	} catch {
		errorMessage = "Network error starting Club Night";
	} finally {
		isBusy = false;
	}
}

async function sendAction(payload: Record<string, unknown>) {
	if (isBusy) return;
	isBusy = true;
	errorMessage = null;
	try {
		const res = await fetch(ROUTES.API_CLUB_NIGHT(data.club.id), {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(payload),
		});
		const body = await res.json();
		if (!res.ok || !body.success) {
			errorMessage = body.error || "Action failed";
			return;
		}
		session = body.session;
	} catch {
		errorMessage = "Network error during Club Night action";
	} finally {
		isBusy = false;
	}
}

async function handleLockBallot(event: SubmitEvent) {
	event.preventDefault();
	await sendAction({
		action: "lock_ballot",
		rating,
		criteria,
		hotTake,
	});
}

async function handleRaiseHand(event: SubmitEvent) {
	event.preventDefault();
	await sendAction({ action: "raise_hand", topic: handTopic });
	handTopic = "";
}

function connectStream() {
	if (typeof window === "undefined" || typeof EventSource === "undefined") return;
	eventSource?.close();
	const source = new EventSource(`${ROUTES.API_CLUB_EVENTS(data.club.id)}?topic=night`);
	source.addEventListener("update", (event) => {
		try {
			const payload = JSON.parse((event as MessageEvent<string>).data) as {
				night?: LiveClubNightState | null;
			};
			if ("night" in payload) {
				session = payload.night ?? null;
			}
		} catch {
			return;
		}
	});
	source.onerror = () => source.close();
	eventSource = source;
}

onMount(() => {
	connectStream();
	const tick = window.setInterval(() => {
		nowMs = Date.now();
		if (session?.status === "countdown" && session.revealAt && nowMs >= session.revealAt) {
			refreshSession();
		}
	}, 500);
	const poll = window.setInterval(() => {
		if (!eventSource || eventSource.readyState === EventSource.CLOSED) {
			refreshSession();
		}
	}, 8000);
	return () => {
		window.clearInterval(tick);
		window.clearInterval(poll);
	};
});

onDestroy(() => {
	eventSource?.close();
});
</script>

<svelte:head>
	<title>{t("club_night_title")} - {data.club.name}</title>
</svelte:head>

<div class="night-page">
	<ClubPageHeader clubName={data.club.name}>
		{#snippet leading()}
			<a href={ROUTES.CLUB_DASHBOARD(data.club.id)} class="back-link">
				&larr; {t("nav_dashboard")}
			</a>
		{/snippet}
		{#snippet badges()}
			<span class="live-badge">{t("club_night_title")}</span>
		{/snippet}
	</ClubPageHeader>

	<main id="main-content" class="night-main" tabindex="-1">
		<div class="night-container">
			<section class="night-hero">
				<div>
					<h1 class="hero-title">{t("club_night_title")}</h1>
					<p class="hero-sub">
						{#if data.activeCycle}
							{data.activeCycle.bookTitle} ({data.club.memberCount} {t("club_night_members")})
						{:else}
							{t("club_night_subtitle")}
						{/if}
					</p>
				</div>
				<div class="hero-controls">
					{#if !session || session.status === "ended"}
						<Button variant="purple" size="md" disabled={isBusy} onclick={handleStartClubNight}>
							{t("club_night_launch_btn")}
						</Button>
					{:else if isHostOrStaff && session.status === "collecting"}
						<Button
							variant="yellow"
							size="md"
							disabled={isBusy || session.lockedParticipants.length === 0}
							onclick={() => sendAction({ action: "trigger_reveal", delayMs: 3000 })}
						>
							{t("club_night_reveal_btn")}
						</Button>
					{:else if isHostOrStaff && session.status === "revealed"}
						<Button
							variant="neutral"
							size="md"
							disabled={isBusy}
							onclick={() => sendAction({ action: "end_session" })}
						>
							{t("club_night_end_btn")}
						</Button>
					{/if}
				</div>
			</section>

			{#if errorMessage}
				<div class="error-banner" role="alert">{errorMessage}</div>
			{/if}

			{#if !session}
				<Card padding="lg">
					<div class="empty-arena">
						<h2>{t("club_night_empty_title")}</h2>
						<p>{t("club_night_empty_desc")}</p>
						<Button variant="purple" size="lg" disabled={isBusy} onclick={handleStartClubNight}>
							{t("club_night_launch_btn")}
						</Button>
					</div>
				</Card>
			{:else}
				<div class="reactions-strip" role="group" aria-label={t("club_night_reactions_aria")}>
					{#each REACTIONS as emoji (emoji)}
						<button
							type="button"
							class="reaction-btn"
							onclick={() => sendAction({ action: "react", emoji })}
						>
							<span>{emoji}</span>
							<span class="reaction-tally">{session.reactions[emoji] ?? 0}</span>
						</button>
					{/each}
				</div>

				<div class="arena-grid">
					<Card padding="lg">
						<div class="panel-stack">
							<div class="section-header">
								<h2 class="section-title">{t("club_night_rubric_title")}</h2>
								<span class="lock-pill">
									{session.lockedParticipants.length} / {data.club.memberCount} {t("club_night_locked_in")}
								</span>
							</div>

							{#if session.status === "countdown"}
								<div class="countdown-stage" role="status" aria-live="assertive">
									<span class="countdown-number">{countdownSeconds || 1}</span>
									<p class="countdown-caption">{t("club_night_flipping")}</p>
								</div>
							{:else if session.status === "collecting"}
								<p class="section-desc">{t("club_night_secret_desc")}</p>

								<div class="locked-avatars">
									{#each session.lockedParticipants as participant (participant.userId)}
										<span class="locked-chip">
											<Avatar src={participant.avatarUrl} username={participant.username} alt={participant.username} size="sm" />
											<span>{participant.username}</span>
										</span>
									{/each}
								</div>

								<form class="ballot-form" onsubmit={handleLockBallot}>
									<label class="field-group">
										<span class="field-label">{t("club_night_overall_stars")}: {rating} / 5</span>
										<input type="range" min="1" max="5" step="1" bind:value={rating} />
									</label>

									<div class="criteria-sliders">
										{#each ADVANCED_CRITERIA_KEYS as key (key)}
											<label class="slider-row">
												<span>{t(CRITERIA_LABELS[key])}</span>
												<input type="range" min="1" max="5" step="1" bind:value={criteria[key]} />
												<strong>{criteria[key]}</strong>
											</label>
										{/each}
									</div>

									<label class="field-group">
										<span class="field-label">{t("club_night_hot_take_label")}</span>
										<input
											type="text"
											maxlength="280"
											class="text-input"
											placeholder={t("club_night_hot_take_placeholder")}
											bind:value={hotTake}
										/>
									</label>

									<Button type="submit" variant="green" size="md" disabled={isBusy}>
										{session.myBallot ? t("club_night_update_lock") : t("club_night_lock_btn")}
									</Button>
								</form>
							{:else if session.summary}
								<div class="reveal-summary-grid">
									<div class="stat-box">
										<span class="stat-label">{t("club_night_club_avg")}</span>
										<strong class="stat-val">{session.summary.averageRating} / 5</strong>
									</div>
									{#if session.summary.mostAgreedCriterion}
										<div class="stat-box agreed">
											<span class="stat-label">{t("club_night_most_agreed")}</span>
											<strong class="stat-val">
												{t(CRITERIA_LABELS[session.summary.mostAgreedCriterion])}
											</strong>
										</div>
									{/if}
									{#if session.summary.mostControversialCriterion}
										<div class="stat-box spicy">
											<span class="stat-label">{t("club_night_most_controversial")}</span>
											<strong class="stat-val">
												{t(CRITERIA_LABELS[session.summary.mostControversialCriterion])}
											</strong>
										</div>
									{/if}
								</div>

								<div class="revealed-cards">
									{#each session.revealedBallots as ballot (ballot.userId)}
										<article class="ballot-reveal-card">
											<div class="card-top">
												<div class="user-row">
													<Avatar src={ballot.avatarUrl} username={ballot.username} alt={ballot.username} size="sm" />
													<strong>{ballot.username}</strong>
												</div>
												<span class="star-badge">{ballot.rating} / 5 ★</span>
											</div>
											{#if ballot.hotTake}
												<p class="hot-take-quote">"{ballot.hotTake}"</p>
											{/if}
										</article>
									{/each}
								</div>
							{/if}
						</div>
					</Card>

					<div class="side-column">
						<Card padding="lg">
							<div class="panel-stack">
								<div class="section-header">
									<h2 class="section-title">{t("club_night_queue_title")}</h2>
									{#if isHostOrStaff}
										<Button
											variant="purple"
											size="sm"
											disabled={isBusy}
											onclick={() => sendAction({ action: "advance_speaker" })}
										>
											{t("club_night_next_speaker")}
										</Button>
									{/if}
								</div>

								{#if currentSpeaker}
									<div class="speaker-spotlight">
										<span class="spotlight-tag">{t("club_night_now_speaking")}</span>
										<div class="user-row">
											<Avatar
												src={currentSpeaker.avatarUrl}
												username={currentSpeaker.username}
												alt={currentSpeaker.username}
												size="sm"
											/>
											<strong>{currentSpeaker.username}</strong>
										</div>
										{#if currentSpeaker.topic}
											<p class="speaker-topic">{currentSpeaker.topic}</p>
										{/if}
									</div>
								{/if}

								<form class="raise-hand-form" onsubmit={handleRaiseHand}>
									<input
										type="text"
										maxlength="140"
										class="text-input"
										aria-label={t("club_night_topic_placeholder")}
										placeholder={t("club_night_topic_placeholder")}
										bind:value={handTopic}
									/>
									<Button type="submit" variant="blue" size="sm" disabled={isBusy}>
										{t("club_night_raise_hand")}
									</Button>
								</form>

								{#if waitingSpeakers.length === 0}
									<p class="muted-note">{t("club_night_queue_empty")}</p>
								{:else}
									<ol class="speaker-list">
										{#each waitingSpeakers as item (item.id)}
											<li class="speaker-row">
												<strong>{item.username}</strong>
												{#if item.topic}
													<span> - {item.topic}</span>
												{/if}
											</li>
										{/each}
									</ol>
								{/if}
							</div>
						</Card>

						<Card padding="lg">
							<div class="panel-stack">
								<h2 class="section-title">{t("club_night_agenda_title")}</h2>
								{#if data.agendaThreads.length === 0}
									<p class="muted-note">{t("club_night_agenda_empty")}</p>
								{:else}
									<ul class="agenda-list">
										{#each data.agendaThreads as thread (thread.id)}
											<li class="agenda-item">
												<div class="agenda-meta">
													<strong>{thread.username}</strong>
													{#if thread.pageReference}
														<span>p. {thread.pageReference}</span>
													{/if}
												</div>
												<p class="agenda-body">{thread.content}</p>
											</li>
										{/each}
									</ul>
								{/if}
							</div>
						</Card>
					</div>
				</div>
			{/if}
		</div>
	</main>
</div>

<style>
	.night-page {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		background: transparent;
		color: var(--text-primary);
	}

	.back-link {
		font-weight: 800;
		color: var(--text-primary);
		text-decoration: none;
	}

	.live-badge {
		padding: 4px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		font-size: 0.78rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.night-main {
		flex: 1;
		padding: 24px 16px 48px;
	}

	.night-container {
		max-width: 1120px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.night-hero {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
	}

	.hero-title {
		margin: 0;
		font-family: var(--font-display);
		font-size: 2rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-on-stage);
		text-shadow: 0 3px 0 rgba(0, 0, 0, 0.3);
	}

	.hero-sub {
		margin: 4px 0 0;
		color: var(--text-on-stage-muted);
		font-weight: 700;
	}

	.reactions-strip {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}

	.reaction-btn {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 8px 14px;
		border: var(--border-chunky);
		border-radius: 999px;
		box-shadow: 0 3px 0 var(--border-color);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-size: 1rem;
		font-weight: 800;
		cursor: pointer;
	}

	.arena-grid {
		display: grid;
		grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}

	.side-column {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.panel-stack {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.section-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		flex-wrap: wrap;
	}

	.section-title {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.section-desc,
	.muted-note {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.9rem;
	}

	.lock-pill {
		padding: 4px 10px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
		background-color: var(--bg-surface-elevated);
		font-size: 0.78rem;
		font-weight: 800;
	}

	.countdown-stage {
		padding: 48px 20px;
		text-align: center;
		border: var(--border-chunky);
		border-radius: var(--radius-lg);
		background: var(--bg-stage-gradient);
		color: var(--text-on-stage);
		box-shadow: inset 0 0 0 4px var(--color-yellow-base), var(--depth-card);
	}

	.countdown-number {
		font-family: var(--font-display);
		font-size: 4.5rem;
		font-weight: 800;
		line-height: 1;
		color: var(--color-yellow-base);
		text-shadow: 0 5px 0 rgba(0, 0, 0, 0.4);
	}

	.countdown-caption {
		margin: 10px 0 0;
		font-weight: 800;
		text-transform: uppercase;
	}

	.locked-avatars {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.locked-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 10px 3px 4px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
		background-color: var(--bg-surface-elevated);
		font-size: 0.82rem;
		font-weight: 800;
	}

	.ballot-form {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.field-group {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.field-label {
		font-size: 0.8rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.criteria-sliders {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
	}

	.slider-row {
		display: grid;
		grid-template-columns: 110px 1fr 24px;
		align-items: center;
		gap: 10px;
		font-size: 0.85rem;
		font-weight: 800;
	}

	.text-input {
		width: 100%;
		padding: 10px 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-weight: 700;
	}

	.reveal-summary-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 10px;
	}

	.stat-box {
		padding: 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.stat-box.agreed {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
	}

	.stat-box.spicy {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
	}

	.stat-label {
		font-size: 0.72rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.stat-val {
		font-size: 1.15rem;
		font-weight: 800;
	}

	.revealed-cards {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.ballot-reveal-card {
		padding: 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.card-top,
	.user-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.star-badge {
		padding: 2px 8px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		font-size: 0.8rem;
		font-weight: 800;
	}

	.hot-take-quote {
		margin: 0;
		font-style: italic;
		font-size: 0.9rem;
	}

	.speaker-spotlight {
		padding: 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--color-blue-base);
		color: var(--color-blue-text);
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.spotlight-tag {
		font-size: 0.72rem;
		font-weight: 800;
		text-transform: uppercase;
	}

	.speaker-topic {
		margin: 0;
		font-size: 0.88rem;
		font-weight: 700;
	}

	.raise-hand-form {
		display: flex;
		gap: 8px;
	}

	.speaker-list,
	.agenda-list {
		margin: 0;
		padding-left: 18px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.agenda-list {
		list-style: none;
		padding-left: 0;
	}

	.agenda-item {
		padding: 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
	}

	.agenda-meta {
		display: flex;
		justify-content: space-between;
		font-size: 0.8rem;
		color: var(--text-muted);
		margin-bottom: 4px;
	}

	.agenda-body {
		margin: 0;
		font-size: 0.88rem;
	}

	.empty-arena {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 12px;
		padding: 24px 12px;
	}

	.error-banner {
		padding: 10px 14px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		font-weight: 800;
	}

	@media (max-width: 860px) {
		.arena-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
