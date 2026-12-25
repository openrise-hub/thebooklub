<script lang="ts">
import { invalidateAll } from "$app/navigation";
import type { ReadingCheckpoint } from "#lib/club/checkpoints.ts";
import { ROUTES } from "#lib/constants/routes.ts";
import { useI18n } from "#lib/i18n/index.ts";
import type { ClubMemberRole } from "#lib/server/auth.ts";
import type { ReadingCycle } from "#lib/types/cycle.ts";
import { toast } from "@ui-sdk/svelte/toast";
import { onMount } from "svelte";
import Button from "./Button.svelte";

interface MaskedWebhook {
	id: string;
	provider: string;
	maskedUrl: string;
	enabled: boolean;
}

interface Props {
	clubId: string;
	calendarToken: string;
	userRole: ClubMemberRole;
	activeCycle: ReadingCycle | null;
	initialCheckpoints: ReadingCheckpoint[];
}

const { clubId, calendarToken, userRole, activeCycle, initialCheckpoints }: Props = $props();
const { t } = useI18n();

let checkpoints = $state<ReadingCheckpoint[]>([]);
let cpTitle = $state("");
let cpPage = $state(50);
let cpDueDate = $state("");
let isSavingCp = $state(false);
let confirmDeleteCpId = $state<string | null>(null);

let webhooks = $state<MaskedWebhook[]>([]);
let hookProvider = $state<"discord" | "slack" | "telegram" | "generic">("discord");
let hookUrl = $state("");
let isSavingHook = $state(false);
let hookError = $state<string | null>(null);
let confirmDeleteHookId = $state<string | null>(null);

const isAdmin = $derived(userRole === "admin");
const isStaff = $derived(userRole === "admin" || userRole === "moderator");
const calendarPath = $derived(ROUTES.API_CLUB_CALENDAR(clubId, calendarToken));

$effect(() => {
	checkpoints = [...initialCheckpoints];
});

async function loadWebhooks() {
	if (!isAdmin) return;
	const res = await fetch(ROUTES.API_CLUB_WEBHOOKS(clubId));
	const data = await res.json();
	if (res.ok && data.success) {
		webhooks = data.webhooks ?? [];
	}
}

async function handleAddCheckpoint(event: SubmitEvent) {
	event.preventDefault();
	if (!activeCycle || isSavingCp || !cpTitle.trim()) return;
	const parsedDate = cpDueDate
		? new Date(`${cpDueDate}T23:59:00Z`).getTime()
		: Date.now() + 7 * 86400000;
	isSavingCp = true;
	try {
		const res = await fetch(ROUTES.API_CLUB_CHECKPOINTS(clubId), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				title: cpTitle.trim(),
				targetPage: cpPage,
				dueDate: parsedDate,
			}),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			toast.error(data.error || t("common_error"));
			return;
		}
		checkpoints = [...checkpoints, data.checkpoint].sort((a, b) => a.targetPage - b.targetPage);
		cpTitle = "";
		toast.success(t("checkpoints_added"));
		await invalidateAll();
	} finally {
		isSavingCp = false;
	}
}

async function handleDeleteCheckpoint(checkpointId: string) {
	const res = await fetch(ROUTES.API_CLUB_CHECKPOINTS(clubId), {
		method: "DELETE",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ checkpointId }),
	});
	if (res.ok) {
		checkpoints = checkpoints.filter((c) => c.id !== checkpointId);
		await invalidateAll();
	}
}

async function handleCopyCalendarLink() {
	const fullUrl =
		typeof window !== "undefined" ? `${window.location.origin}${calendarPath}` : calendarPath;
	await navigator.clipboard?.writeText(fullUrl);
	toast.success(t("calendar_link_copied"));
}

async function handleAddWebhook(event: SubmitEvent) {
	event.preventDefault();
	if (!isAdmin || isSavingHook || !hookUrl.trim()) return;
	isSavingHook = true;
	hookError = null;
	try {
		const res = await fetch(ROUTES.API_CLUB_WEBHOOKS(clubId), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ provider: hookProvider, url: hookUrl.trim() }),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			hookError = data.error || t("common_error");
			return;
		}
		webhooks = [data.webhook, ...webhooks];
		hookUrl = "";
		toast.success(t("webhooks_added"));
	} finally {
		isSavingHook = false;
	}
}

async function handleDeleteWebhook(webhookId: string) {
	const res = await fetch(ROUTES.API_CLUB_WEBHOOKS(clubId), {
		method: "DELETE",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ webhookId }),
	});
	if (res.ok) {
		webhooks = webhooks.filter((w) => w.id !== webhookId);
	}
}

onMount(() => {
	const nextWeek = new Date(Date.now() + 7 * 86400000);
	cpDueDate = nextWeek.toISOString().slice(0, 10);
	loadWebhooks();
});
</script>

<div class="integrations-stack">
	<section class="settings-card">
		<h3 class="settings-heading">{t("calendar_title")}</h3>
		<p class="settings-desc">{t("calendar_desc")}</p>
		<div class="actions-row">
			<Button variant="blue" size="sm" onclick={handleCopyCalendarLink}>
				{t("calendar_copy_url")}
			</Button>
			<a href={calendarPath} download class="ics-link-btn">
				{t("calendar_download_ics")}
			</a>
		</div>
	</section>

	{#if isStaff && activeCycle}
		<section class="settings-card">
			<h3 class="settings-heading">{t("checkpoints_title")}</h3>
			<p class="settings-desc">{t("checkpoints_desc")}</p>

			<form onsubmit={handleAddCheckpoint} class="inline-form">
				<input
					type="text"
					bind:value={cpTitle}
					maxlength="80"
					placeholder="e.g. Week 1: Chapters 1-5"
					aria-label={t("checkpoints_title_label")}
					class="field-input"
					required
				/>
				<input
					type="number"
					min="1"
					max={activeCycle.book.pageCount || 1000}
					bind:value={cpPage}
					class="field-input small"
					aria-label={t("checkpoints_target_page_label")}
					required
				/>
				<input
					type="date"
					bind:value={cpDueDate}
					class="field-input"
					aria-label={t("checkpoints_due_date_label")}
					required
				/>
				<Button type="submit" variant="green" size="sm" disabled={isSavingCp}>
					{t("checkpoints_add_btn")}
				</Button>
			</form>

			{#if checkpoints.length > 0}
				<ul class="item-list">
					{#each checkpoints as cp (cp.id)}
						<li class="item-row">
							<span>
								<strong>{cp.title}</strong> - {t("discussions_page_tag", { page: cp.targetPage })} ({new Date(cp.dueDate).toLocaleDateString()})
							</span>
							{#if confirmDeleteCpId === cp.id}
								<div class="inline-confirm">
									<Button
										variant="red"
										size="sm"
										ariaLabel={t("checkpoints_delete_aria", { title: cp.title })}
										onclick={() => {
											confirmDeleteCpId = null;
											handleDeleteCheckpoint(cp.id);
										}}
									>
										{t("common_confirm")}
									</Button>
									<Button
										variant="neutral"
										size="sm"
										onclick={() => {
											confirmDeleteCpId = null;
										}}
									>
										{t("common_cancel")}
									</Button>
								</div>
							{:else}
								<Button
									variant="red"
									size="sm"
									ariaLabel={t("checkpoints_delete_aria", { title: cp.title })}
									onclick={() => {
										confirmDeleteCpId = cp.id;
									}}
								>
									&times;
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	{#if isAdmin}
		<section class="settings-card">
			<h3 class="settings-heading">{t("webhooks_title")}</h3>
			<p class="settings-desc">{t("webhooks_desc")}</p>

			<form onsubmit={handleAddWebhook} class="inline-form">
				<select bind:value={hookProvider} class="field-input" aria-label={t("webhooks_provider_label")}>
					<option value="discord">Discord</option>
					<option value="slack">Slack</option>
					<option value="telegram">Telegram</option>
					<option value="generic">Generic JSON</option>
				</select>
				<input
					type="url"
					bind:value={hookUrl}
					placeholder="https://discord.com/api/webhooks/…"
					aria-label={t("webhooks_url_label")}
					spellcheck={false}
					class="field-input wide"
					required
				/>
				<Button type="submit" variant="purple" size="sm" disabled={isSavingHook}>
					{t("webhooks_add_btn")}
				</Button>
			</form>

			{#if hookError}
				<div class="status-error" role="alert">{hookError}</div>
			{/if}

			{#if webhooks.length > 0}
				<ul class="item-list">
					{#each webhooks as hook (hook.id)}
						<li class="item-row">
							<span>
								<strong class="provider-pill">{hook.provider}</strong>
								<code>{hook.maskedUrl}</code>
							</span>
							{#if confirmDeleteHookId === hook.id}
								<div class="inline-confirm">
									<Button
										variant="red"
										size="sm"
										ariaLabel={`Delete ${hook.provider} webhook`}
										onclick={() => {
											confirmDeleteHookId = null;
											handleDeleteWebhook(hook.id);
										}}
									>
										{t("common_confirm")}
									</Button>
									<Button
										variant="neutral"
										size="sm"
										onclick={() => {
											confirmDeleteHookId = null;
										}}
									>
										{t("common_cancel")}
									</Button>
								</div>
							{:else}
								<Button
									variant="red"
									size="sm"
									ariaLabel={`Delete ${hook.provider} webhook`}
									onclick={() => {
										confirmDeleteHookId = hook.id;
									}}
								>
									&times;
								</Button>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
</div>

<style>
	.integrations-stack {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.settings-card {
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-md);
		padding: 18px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.settings-heading {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 800;
		color: var(--text-primary);
	}

	.inline-confirm {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.settings-desc {
		margin: 0;
		font-size: 0.9rem;
		color: var(--text-muted);
	}

	.actions-row,
	.inline-form {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}

	.ics-link-btn {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 6px 14px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-weight: 800;
		font-size: 0.85rem;
		text-decoration: none;
	}

	.field-input {
		min-height: 44px;
		padding: 8px 10px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-weight: 700;
	}

	.field-input.small {
		width: 96px;
	}

	.field-input.wide {
		flex: 1 1 240px;
	}

	.item-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.item-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		padding: 8px 12px;
		background-color: var(--bg-surface);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}

	.provider-pill {
		margin-right: 8px;
		color: var(--brand-primary);
	}

	.status-error {
		padding: 8px 12px;
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-weight: 700;
		font-size: 0.85rem;
	}
</style>
