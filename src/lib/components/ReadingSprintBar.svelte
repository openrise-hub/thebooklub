<script lang="ts">
import { type AmbientPreset, AmbientSoundscapeController } from "$lib/audio/ambient";
import { ROUTES } from "$lib/constants/routes";
import { useI18n } from "$lib/i18n";
import type { LiveSprintState } from "$lib/server/live-state";
import { onDestroy, onMount, untrack } from "svelte";
import Avatar from "./Avatar.svelte";
import Button from "./Button.svelte";

interface Props {
	clubId: string;
	currentUserId: string | null;
	currentPage: number;
	totalPages: number;
	userRole: string;
	initialSprint?: LiveSprintState | null;
	onprogresschange?: (page: number) => void;
}

const {
	clubId,
	currentUserId,
	currentPage,
	totalPages,
	userRole,
	initialSprint = null,
	onprogresschange,
}: Props = $props();

const { t } = useI18n();
const PRESETS: AmbientPreset[] = ["off", "rain", "fireplace", "cafe"];
const DURATIONS = [15, 25, 45] as const;

let sprint = $state<LiveSprintState | null>(untrack(() => initialSprint));
let nowMs = $state(Date.now());
let isBusy = $state(false);
let errorMessage = $state<string | null>(null);
let ambientPreset = $state<AmbientPreset>("off");
let ambientVolume = $state(0.45);
let audioController: AmbientSoundscapeController | null = null;
let eventSource: EventSource | null = null;

const myParticipant = $derived(
	sprint?.participants.find((p) => p.userId === currentUserId) ?? null,
);

const isStaffOrHost = $derived(
	Boolean(
		sprint &&
			(sprint.hostUserId === currentUserId || userRole === "admin" || userRole === "moderator"),
	),
);

const remainingMs = $derived(
	sprint && sprint.status === "active" ? Math.max(0, sprint.endsAt - nowMs) : 0,
);

const formattedClock = $derived.by(() => {
	const totalSeconds = Math.ceil(remainingMs / 1000);
	const mins = Math.floor(totalSeconds / 60);
	const secs = totalSeconds % 60;
	return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
});

async function refreshSprint() {
	try {
		const res = await fetch(ROUTES.API_CLUB_SPRINTS(clubId));
		const data = await res.json();
		if (res.ok && data.success) {
			sprint = data.sprint;
		}
	} catch {
		return;
	}
}

async function handleStartSprint(durationMinutes: number) {
	if (isBusy) return;
	isBusy = true;
	errorMessage = null;
	try {
		const res = await fetch(ROUTES.API_CLUB_SPRINTS(clubId), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ durationMinutes }),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			errorMessage = data.error || t("sprint_start_error");
			return;
		}
		sprint = data.sprint;
	} catch {
		errorMessage = t("sprint_start_error");
	} finally {
		isBusy = false;
	}
}

async function sendSprintPatch(body: Record<string, unknown>) {
	if (isBusy) return;
	isBusy = true;
	errorMessage = null;
	try {
		const res = await fetch(ROUTES.API_CLUB_SPRINTS(clubId), {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			errorMessage = data.error || t("sprint_action_error");
			return;
		}
		sprint = data.sprint;
	} catch {
		errorMessage = t("sprint_action_error");
	} finally {
		isBusy = false;
	}
}

async function handleAddPages(delta: number) {
	const base = myParticipant?.currentPage ?? currentPage;
	const nextPage = Math.min(Math.max(1, totalPages), base + delta);
	await sendSprintPatch({ action: "progress", currentPage: nextPage });
	onprogresschange?.(nextPage);
}

async function handleAmbientChange(preset: AmbientPreset) {
	ambientPreset = preset;
	if (!audioController) {
		audioController = new AmbientSoundscapeController();
	}
	audioController.setVolume(ambientVolume);
	await audioController.setPreset(preset);
}

function handleVolumeInput(event: Event) {
	const value = Number((event.currentTarget as HTMLInputElement).value);
	ambientVolume = value;
	audioController?.setVolume(value);
}

function connectLiveStream() {
	if (typeof window === "undefined" || typeof EventSource === "undefined") return;
	eventSource?.close();
	const source = new EventSource(`${ROUTES.API_CLUB_EVENTS(clubId)}?topic=sprint`);
	source.addEventListener("update", (event) => {
		try {
			const payload = JSON.parse((event as MessageEvent<string>).data) as {
				sprint?: LiveSprintState | null;
			};
			if ("sprint" in payload) {
				sprint = payload.sprint ?? null;
			}
		} catch {
			return;
		}
	});
	source.onerror = () => {
		source.close();
	};
	eventSource = source;
}

onMount(() => {
	if (!sprint) refreshSprint();
	connectLiveStream();
	const clockInterval = window.setInterval(() => {
		nowMs = Date.now();
	}, 1000);
	const pollInterval = window.setInterval(() => {
		if (!eventSource || eventSource.readyState === EventSource.CLOSED) {
			refreshSprint();
		}
	}, 12000);

	return () => {
		window.clearInterval(clockInterval);
		window.clearInterval(pollInterval);
	};
});

onDestroy(() => {
	eventSource?.close();
	audioController?.stop();
});
</script>

<section class="sprint-bar" aria-label={t("sprint_section_title")}>
	<div class="sprint-main-row">
		<div class="sprint-info">
			<div class="sprint-title-row">
				<span class="live-dot" class:active={sprint?.status === "active"} aria-hidden="true"></span>
				<h2 class="sprint-heading">{t("sprint_section_title")}</h2>
				{#if sprint?.status === "active"}
					<span class="clock-pill" aria-live="off">{formattedClock}</span>
					<span class="pages-pill">+{sprint.totalPagesRead} {t("sprint_pages_together")}</span>
				{/if}
			</div>

			{#if !sprint}
				<p class="sprint-copy">{t("sprint_idle_desc")}</p>
			{:else if sprint.status === "active"}
				<p class="sprint-copy">
					{t("sprint_active_desc", { host: sprint.hostUsername, count: sprint.participants.length })}
				</p>
			{:else}
				<p class="sprint-copy">
					{t("sprint_wrapup_desc", {
						pages: sprint.totalPagesRead,
						count: sprint.participants.length,
					})}
				</p>
			{/if}
		</div>

		<div class="sprint-actions">
			{#if !sprint || sprint.status === "completed"}
				{#each DURATIONS as mins (mins)}
					<Button
						variant="purple"
						size="sm"
						disabled={isBusy}
						onclick={() => handleStartSprint(mins)}
					>
						{mins}m {t("sprint_start_short")}
					</Button>
				{/each}
			{:else if !myParticipant}
				<Button
					variant="green"
					size="sm"
					disabled={isBusy}
					onclick={() => sendSprintPatch({ action: "join" })}
				>
					{t("sprint_join_btn")}
				</Button>
			{:else}
				<Button variant="green" size="sm" disabled={isBusy} onclick={() => handleAddPages(5)}>
					+5p
				</Button>
				<Button variant="blue" size="sm" disabled={isBusy} onclick={() => handleAddPages(10)}>
					+10p
				</Button>
				{#if isStaffOrHost}
					<Button
						variant="neutral"
						size="sm"
						disabled={isBusy}
						onclick={() => sendSprintPatch({ action: "complete" })}
					>
						{t("sprint_end_btn")}
					</Button>
				{/if}
			{/if}

			<a href={ROUTES.CLUB_NIGHT(clubId)} class="club-night-link">
				<span>{t("club_night_open_btn")}</span>
				<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M4 10 H16" />
					<path d="M11.5 5.5 L16 10 L11.5 14.5" />
				</svg>
			</a>
		</div>
	</div>

	{#if sprint && sprint.participants.length > 0}
		<div class="sprint-sub-row">
			<div class="participants-strip">
				{#each sprint.participants as participant (participant.userId)}
					<span class="sprinter-chip">
						<Avatar src={participant.avatarUrl} username={participant.username} alt={participant.username} size="sm" />
						<span>{participant.username}</span>
						<strong>+{participant.pagesRead}p</strong>
					</span>
				{/each}
			</div>

			{#if sprint.status === "active"}
				<div class="ambient-controls" role="group" aria-label={t("sprint_ambient_label")}>
					<span class="ambient-label">{t("sprint_ambient_label")}:</span>
					{#each PRESETS as preset (preset)}
						<button
							type="button"
							class="ambient-btn"
							class:active={ambientPreset === preset}
							aria-pressed={ambientPreset === preset}
							onclick={() => handleAmbientChange(preset)}
						>
							{t(`sprint_ambient_${preset}`)}
						</button>
					{/each}
					{#if ambientPreset !== "off"}
						<input
							type="range"
							min="0.05"
							max="1"
							step="0.05"
							value={ambientVolume}
							oninput={handleVolumeInput}
							aria-label={t("sprint_ambient_volume")}
							class="volume-slider"
						/>
					{/if}
				</div>
			{/if}
		</div>
	{/if}

	{#if errorMessage}
		<div class="sprint-error" role="alert">{errorMessage}</div>
	{/if}
</section>

<style>
	.sprint-bar {
		position: relative;
		overflow: hidden;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-lg);
		box-shadow: var(--depth-card);
		padding: 20px 20px 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.sprint-bar::before {
		content: "";
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		height: 6px;
		background: var(--kahoot-ribbon);
	}

	.sprint-main-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 14px;
		flex-wrap: wrap;
	}

	.sprint-info {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.sprint-title-row {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.live-dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background-color: var(--text-muted);
		border: 2px solid var(--border-color);
	}

	.live-dot.active {
		background-color: var(--color-green-base);
	}

	.sprint-heading {
		margin: 0;
		font-family: var(--font-display);
		font-size: 1.05rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-primary);
	}

	.clock-pill,
	.pages-pill {
		font-family: var(--font-display);
		font-size: 0.8rem;
		font-weight: 800;
		padding: 4px 11px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
	}

	.clock-pill {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
	}

	.pages-pill {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
	}

	.sprint-copy {
		margin: 0;
		font-size: 0.86rem;
		color: var(--text-muted);
		font-weight: 700;
	}

	.sprint-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.club-night-link {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 8px 16px;
		border: var(--border-chunky);
		border-radius: var(--radius-sm);
		box-shadow: var(--bevel-highlight), 0 4px 0 var(--color-yellow-shadow);
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		font-family: var(--font-display);
		font-size: 0.85rem;
		font-weight: 800;
		text-transform: uppercase;
		text-decoration: none;
		transition: transform 110ms var(--ease-out);
	}

	.club-night-link:hover {
		filter: brightness(1.06);
	}

	.sprint-sub-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		padding-top: 10px;
		border-top: 2px solid var(--border-color);
	}

	.participants-strip {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.sprinter-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 10px 3px 4px;
		border: 2px solid var(--border-color);
		border-radius: 999px;
		background-color: var(--bg-surface-elevated);
		font-size: 0.8rem;
		font-weight: 700;
	}

	.ambient-controls {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}

	.ambient-label {
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.ambient-btn {
		min-height: 32px;
		padding: 4px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-size: 0.75rem;
		font-weight: 800;
		cursor: pointer;
	}

	.ambient-btn.active {
		background-color: var(--brand-primary);
		color: var(--brand-text);
	}

	.volume-slider {
		width: 84px;
	}

	.sprint-error {
		padding: 8px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		font-size: 0.82rem;
		font-weight: 700;
	}
</style>
