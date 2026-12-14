<script lang="ts">
import { invalidateAll } from "$app/navigation";
import { ROUTES } from "$lib/constants/routes";
import { useI18n } from "$lib/i18n";
import type { ClubMemberRole } from "$lib/server/auth";
import { toast } from "@ui-sdk/svelte/toast";
import { onMount } from "svelte";
import Avatar from "./Avatar.svelte";
import Button from "./Button.svelte";

interface StaffMemberRow {
	userId: string;
	username: string;
	avatarUrl: string;
	role: ClubMemberRole;
	joinedAt: number;
	isCreator: boolean;
}

interface PendingJoinRequestRow {
	id: string;
	userId: string;
	username: string;
	avatarUrl: string;
	message: string | null;
	createdAt: number;
}

interface Props {
	clubId: string;
	userRole: ClubMemberRole;
	currentUserId: string | null;
	initialRequireApproval: boolean;
}

const { clubId, userRole, currentUserId, initialRequireApproval }: Props = $props();
const { t } = useI18n();

let requireApproval = $state(false);
let members = $state<StaffMemberRow[]>([]);
let pendingRequests = $state<PendingJoinRequestRow[]>([]);
let isLoading = $state(true);
let busyKey = $state<string | null>(null);
let errorMessage = $state<string | null>(null);

const isAdmin = $derived(userRole === "admin");

$effect(() => {
	requireApproval = initialRequireApproval;
});

async function loadRoster() {
	isLoading = true;
	errorMessage = null;
	try {
		const res = await fetch(ROUTES.API_CLUB_MEMBERS(clubId));
		const data = await res.json();
		if (!res.ok || !data.success) {
			errorMessage = data.error || "Unable to load club members";
			return;
		}
		requireApproval = Boolean(data.requireApproval);
		members = data.members ?? [];
		pendingRequests = data.pendingRequests ?? [];
	} catch {
		errorMessage = "Network error loading club members.";
	} finally {
		isLoading = false;
	}
}

async function handleToggleApproval() {
	if (!isAdmin || busyKey) return;
	const next = !requireApproval;
	busyKey = "approval";
	try {
		const res = await fetch(ROUTES.API_CLUB_MEMBERS(clubId), {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ action: "set_approval", requireApproval: next }),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			toast.error(data.error || t("common_error"));
			return;
		}
		requireApproval = next;
		toast.success(t("gatekeeping_saved"));
		await invalidateAll();
	} finally {
		busyKey = null;
	}
}

async function handleReviewRequest(requestId: string, approve: boolean) {
	if (busyKey) return;
	busyKey = requestId;
	try {
		const res = await fetch(ROUTES.API_CLUB_MEMBERS(clubId), {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				action: approve ? "approve_request" : "decline_request",
				requestId,
			}),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			toast.error(data.error || t("common_error"));
			return;
		}
		toast.success(approve ? t("gatekeeping_approved") : t("gatekeeping_declined"));
		await loadRoster();
		await invalidateAll();
	} finally {
		busyKey = null;
	}
}

async function handleRoleChange(userId: string, nextRole: "member" | "moderator") {
	if (!isAdmin || busyKey) return;
	busyKey = userId;
	try {
		const res = await fetch(ROUTES.API_CLUB_MEMBERS(clubId), {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ action: "set_role", userId, role: nextRole }),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			toast.error(data.error || t("common_error"));
			return;
		}
		toast.success(t("gatekeeping_role_updated"));
		await loadRoster();
		await invalidateAll();
	} finally {
		busyKey = null;
	}
}

onMount(() => {
	loadRoster();
});
</script>

<section class="gatekeeping-card">
	<div class="gatekeeping-header">
		<div>
			<h3 class="settings-heading">{t("gatekeeping_title")}</h3>
			<p class="settings-desc">{t("gatekeeping_desc")}</p>
		</div>
		{#if isAdmin}
			<Button
				variant={requireApproval ? "purple" : "neutral"}
				size="sm"
				disabled={busyKey === "approval"}
				onclick={handleToggleApproval}
			>
				{requireApproval ? t("gatekeeping_approval_on") : t("gatekeeping_approval_off")}
			</Button>
		{/if}
	</div>

	{#if errorMessage}
		<div class="status-error" role="alert">{errorMessage}</div>
	{:else if isLoading}
		<p class="settings-desc">{t("common_loading")}</p>
	{:else}
		<div class="subsection">
			<h4 class="sub-heading">
				{t("gatekeeping_pending_heading")} ({pendingRequests.length})
			</h4>
			{#if pendingRequests.length === 0}
				<p class="settings-desc">{t("gatekeeping_no_pending")}</p>
			{:else}
				<div class="rows-stack">
					{#each pendingRequests as req (req.id)}
						<div class="roster-row">
							<div class="person-info">
								<Avatar src={req.avatarUrl} username={req.username} alt={req.username} size="sm" />
								<div>
									<strong class="person-name">{req.username}</strong>
									{#if req.message}
										<p class="request-note">{req.message}</p>
									{/if}
								</div>
							</div>
							<div class="row-actions">
								<Button
									variant="green"
									size="sm"
									disabled={busyKey === req.id}
									onclick={() => handleReviewRequest(req.id, true)}
								>
									{t("gatekeeping_approve")}
								</Button>
								<Button
									variant="red"
									size="sm"
									disabled={busyKey === req.id}
									onclick={() => handleReviewRequest(req.id, false)}
								>
									{t("gatekeeping_decline")}
								</Button>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>

		<div class="subsection">
			<h4 class="sub-heading">{t("gatekeeping_roster_heading")} ({members.length})</h4>
			<div class="rows-stack">
				{#each members as member (member.userId)}
					<div class="roster-row">
						<div class="person-info">
							<Avatar src={member.avatarUrl} username={member.username} alt={member.username} size="sm" />
							<div>
								<strong class="person-name">{member.username}</strong>
								<span class="role-pill role-{member.role}">{member.role}</span>
							</div>
						</div>
						{#if isAdmin && !member.isCreator && member.userId !== currentUserId}
							<Button
								variant="neutral"
								size="sm"
								disabled={busyKey === member.userId}
								onclick={() =>
									handleRoleChange(
										member.userId,
										member.role === "moderator" ? "member" : "moderator",
									)}
							>
								{member.role === "moderator"
									? t("gatekeeping_demote_member")
									: t("gatekeeping_promote_mod")}
							</Button>
						{/if}
					</div>
				{/each}
			</div>
		</div>
	{/if}
</section>

<style>
	.gatekeeping-card {
		background-color: var(--bg-surface-elevated);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-md);
		padding: 18px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.gatekeeping-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 12px;
		flex-wrap: wrap;
	}

	.settings-heading {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-primary);
	}

	.settings-desc {
		margin: 4px 0 0;
		font-size: 0.9rem;
		color: var(--text-muted);
	}

	.subsection {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.sub-heading {
		margin: 0;
		font-size: 0.85rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.rows-stack {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.roster-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		padding: 10px 12px;
		background-color: var(--bg-surface);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
	}

	.person-info {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.person-name {
		font-size: 0.9rem;
		color: var(--text-primary);
		margin-right: 8px;
	}

	.request-note {
		margin: 2px 0 0;
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.role-pill {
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

	.role-member {
		background-color: var(--bg-surface-elevated);
		color: var(--text-muted);
	}

	.row-actions {
		display: flex;
		gap: 8px;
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
