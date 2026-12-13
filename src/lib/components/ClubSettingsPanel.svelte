<script lang="ts">
import { invalidateAll } from "$app/navigation";
import type { ReadingCheckpoint } from "$lib/club/checkpoints";
import { USER_TYPE_PDF_UPLOADER } from "$lib/constants/auth";
import { CADENCE_TYPES, type CadenceType } from "$lib/constants/cadence";
import { ROUTES } from "$lib/constants/routes";
import { useI18n } from "$lib/i18n";
import type { ClubMemberRole, UserSession } from "$lib/server/auth";
import type { ReadingCycle } from "$lib/types/cycle";
import Button from "./Button.svelte";
import ClubGatekeepingPanel from "./ClubGatekeepingPanel.svelte";
import ClubIntegrationsPanel from "./ClubIntegrationsPanel.svelte";

interface Props {
	clubId: string;
	clubName: string;
	inviteCode: string;
	cadence: CadenceType;
	userRole: ClubMemberRole;
	requireApproval?: boolean;
	publicSlug?: string | null;
	isPublicShowcase?: boolean;
	calendarToken?: string;
	checkpoints?: ReadingCheckpoint[];
	currentUser: UserSession | null;
	activeCycle: ReadingCycle | null;
	onopenqr: () => void;
	onopenexport: () => void;
	onopensocial?: () => void;
}

const {
	clubId,
	clubName,
	inviteCode,
	cadence,
	userRole,
	requireApproval = false,
	publicSlug = null,
	isPublicShowcase = false,
	calendarToken = "",
	checkpoints = [],
	currentUser,
	activeCycle,
	onopenqr,
	onopenexport,
	onopensocial,
}: Props = $props();

const { t } = useI18n();

let selectedCadence = $state<CadenceType>("weekly");
let extendDays = $state(7);
let isSavingCadence = $state(false);
let cadenceFeedback = $state<string | null>(null);
let cadenceError = $state<string | null>(null);

let isUploadingPdf = $state(false);
let isDeletingPdf = $state(false);
let pdfFeedback = $state<string | null>(null);
let pdfError = $state<string | null>(null);

let showcaseEnabled = $state(false);
let showcaseSlug = $state("");
let isSavingShowcase = $state(false);
let showcaseFeedback = $state<string | null>(null);
let showcaseError = $state<string | null>(null);

$effect(() => {
	selectedCadence = cadence;
	showcaseEnabled = isPublicShowcase;
	showcaseSlug = publicSlug ?? "";
});

async function handleSaveShowcase(event: SubmitEvent) {
	event.preventDefault();
	if (!isAdmin || isSavingShowcase) return;
	isSavingShowcase = true;
	showcaseFeedback = null;
	showcaseError = null;
	try {
		const res = await fetch(ROUTES.API_CLUB_SHOWCASE(clubId), {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				isPublicShowcase: showcaseEnabled,
				publicSlug: showcaseSlug,
			}),
		});
		const body = await res.json();
		if (!res.ok || !body.success) {
			showcaseError = body.error || t("showcase_save_error");
			return;
		}
		showcaseEnabled = Boolean(body.isPublicShowcase);
		showcaseSlug = body.publicSlug ?? "";
		showcaseFeedback = t("showcase_saved");
		await invalidateAll();
	} catch {
		showcaseError = t("showcase_save_error");
	} finally {
		isSavingShowcase = false;
	}
}

const isAdmin = $derived(userRole === "admin");
const isStaff = $derived(userRole === "admin" || userRole === "moderator");
const canUploadPdf = $derived(currentUser?.userType === USER_TYPE_PDF_UPLOADER);
const canDeletePdf = $derived(isAdmin || canUploadPdf);

async function handleSaveCadence(event: SubmitEvent) {
	event.preventDefault();
	if (!isAdmin || isSavingCadence) return;

	isSavingCadence = true;
	cadenceFeedback = null;
	cadenceError = null;

	try {
		const baseEnd = Math.max(Date.now(), activeCycle?.endDate ?? Date.now());
		const newEndDate = baseEnd + Math.max(1, extendDays) * 24 * 60 * 60 * 1000;
		const res = await fetch(ROUTES.API_CLUB_CADENCE(clubId), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				endDate: newEndDate,
				cadence: selectedCadence,
			}),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			cadenceError = data.error || "Failed to update reading cadence";
			return;
		}
		cadenceFeedback = "Reading deadline extended and cadence updated.";
		await invalidateAll();
	} catch {
		cadenceError = "Network error updating cadence.";
	} finally {
		isSavingCadence = false;
	}
}

function resolveUploadMimeType(file: File): string {
	if (file.type === "application/epub+zip" || file.name.toLowerCase().endsWith(".epub")) {
		return "application/epub+zip";
	}
	return file.type || "application/pdf";
}

async function uploadFileToPresignedUrl(
	uploadUrl: string,
	file: File,
	contentType: string,
): Promise<string | null> {
	if (uploadUrl.startsWith("https://mock-r2.local/")) {
		return null;
	}
	const putRes = await fetch(uploadUrl, {
		method: "PUT",
		headers: { "Content-Type": contentType },
		body: file,
	});
	return putRes.ok ? null : "Upload to object storage failed.";
}

async function confirmPdfAttachment(cycleId: string, fileKey: string): Promise<string | null> {
	const confirmRes = await fetch(ROUTES.API_CLUB_PDF(clubId), {
		method: "PATCH",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ cycleId, fileKey }),
	});
	const confirmData = await confirmRes.json();
	if (!confirmRes.ok || !confirmData.success) {
		return confirmData.error || "Failed to attach uploaded PDF";
	}
	return null;
}

async function handlePdfFileSelect(event: Event) {
	const input = event.currentTarget as HTMLInputElement;
	const file = input.files?.[0];
	if (!file || !activeCycle) return;

	isUploadingPdf = true;
	pdfFeedback = null;
	pdfError = null;

	try {
		const contentType = resolveUploadMimeType(file);
		const presignRes = await fetch(ROUTES.API_CLUB_PDF(clubId), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				cycleId: activeCycle.id,
				contentType,
				fileSize: file.size,
				fileName: file.name,
			}),
		});
		const presignData = await presignRes.json();
		if (!presignRes.ok || !presignData.success) {
			pdfError = presignData.error || "Unable to prepare document upload";
			return;
		}

		const uploadErr = await uploadFileToPresignedUrl(
			String(presignData.uploadUrl),
			file,
			contentType,
		);
		if (uploadErr) {
			pdfError = uploadErr;
			return;
		}

		const confirmErr = await confirmPdfAttachment(activeCycle.id, presignData.fileKey);
		if (confirmErr) {
			pdfError = confirmErr;
			return;
		}

		pdfFeedback = "PDF attached to the active reading cycle.";
		input.value = "";
		await invalidateAll();
	} catch {
		pdfError = "Network error uploading PDF.";
	} finally {
		isUploadingPdf = false;
	}
}

async function handleDeletePdf() {
	if (!activeCycle?.pdfKey || isDeletingPdf) return;
	isDeletingPdf = true;
	pdfFeedback = null;
	pdfError = null;

	try {
		const res = await fetch(ROUTES.API_CLUB_PDF(clubId), {
			method: "DELETE",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ fileKey: activeCycle.pdfKey }),
		});
		const data = await res.json();
		if (!res.ok || !data.success) {
			pdfError = data.error || "Failed to remove PDF";
			return;
		}
		pdfFeedback = "PDF removed from reading cycle.";
		await invalidateAll();
	} catch {
		pdfError = "Network error removing PDF.";
	} finally {
		isDeletingPdf = false;
	}
}
</script>

<div class="settings-panel">
	<section class="settings-card">
		<h3 class="settings-heading">{t("settings_share_title")} ({clubName})</h3>
		<p class="settings-desc">
			{t("settings_share_desc")} (<strong>{inviteCode}</strong>)
		</p>
		<div class="settings-actions-row">
			<Button variant="blue" size="md" onclick={onopenqr}>
				{t("nav_invite")}
			</Button>
			<Button variant="purple" size="md" onclick={onopenexport}>
				{t("dashboard_export_club_data")}
			</Button>
			{#if activeCycle && onopensocial}
				<Button variant="yellow" size="md" onclick={onopensocial}>
					{t("dashboard_share_book_card")}
				</Button>
			{/if}
		</div>
	</section>

	{#if isStaff}
		<ClubGatekeepingPanel
			{clubId}
			{userRole}
			currentUserId={currentUser?.id ?? null}
			initialRequireApproval={requireApproval}
		/>
	{/if}

	{#if isAdmin}
		<section class="settings-card">
			<h3 class="settings-heading">{t("settings_cadence_title")}</h3>
			<p class="settings-desc">
				{t("settings_cadence_desc")}
			</p>
			<form onsubmit={handleSaveCadence} class="cadence-form">
				<div class="cadence-row">
					<label class="field-group">
						<span class="field-label">{t("settings_cadence_label")}</span>
						<select bind:value={selectedCadence} class="field-input">
							{#each CADENCE_TYPES as type (type)}
								<option value={type}>
									{type === "weekly" ? t("cadence_weekly") : type === "monthly" ? t("cadence_monthly") : t("cadence_custom")}
								</option>
							{/each}
						</select>
					</label>
					<label class="field-group">
						<span class="field-label">{t("settings_extend_days_label")}</span>
						<input
							type="number"
							min="1"
							max="90"
							bind:value={extendDays}
							class="field-input"
						/>
					</label>
				</div>
				{#if cadenceError}
					<div class="status-error" role="alert">{cadenceError}</div>
				{/if}
				{#if cadenceFeedback}
					<div class="status-success" role="status">{cadenceFeedback}</div>
				{/if}
				<div>
					<Button type="submit" variant="green" size="md" disabled={isSavingCadence}>
						{isSavingCadence ? t("settings_saving_cadence") : t("settings_update_cadence_btn")}
					</Button>
				</div>
			</form>
		</section>
		<section class="settings-card">
			<h3 class="settings-heading">{t("showcase_settings_title")}</h3>
			<p class="settings-desc">{t("showcase_settings_desc")}</p>
			<form onsubmit={handleSaveShowcase} class="cadence-form">
				<label class="showcase-toggle-row">
					<input type="checkbox" bind:checked={showcaseEnabled} />
					<span>{t("showcase_enable_label")}</span>
				</label>
				<label class="field-group">
					<span class="field-label">{t("showcase_slug_label")}</span>
					<input
						type="text"
						placeholder="midnight-readers"
						bind:value={showcaseSlug}
						class="field-input"
					/>
				</label>
				{#if showcaseError}
					<div class="status-error" role="alert">{showcaseError}</div>
				{/if}
				{#if showcaseFeedback}
					<div class="status-success" role="status">{showcaseFeedback}</div>
				{/if}
				<div class="settings-actions-row">
					<Button type="submit" variant="purple" size="md" disabled={isSavingShowcase}>
						{isSavingShowcase ? t("showcase_saving") : t("showcase_save_btn")}
					</Button>
					{#if showcaseEnabled && showcaseSlug}
						<a href={ROUTES.SHOWCASE(showcaseSlug)} target="_blank" rel="noopener noreferrer" class="showcase-preview-link">
							{t("showcase_open_link")} &rarr;
						</a>
					{/if}
				</div>
			</form>
		</section>
	{/if}

	<section class="settings-card">
		<h3 class="settings-heading">{t("settings_pdf_title")}</h3>
		{#if !activeCycle}
			<p class="settings-desc">
				{t("settings_pdf_no_active_cycle")}
			</p>
		{:else if activeCycle.pdfKey}
			<p class="settings-desc">
				{t("settings_pdf_desc")} (<strong>{activeCycle.book.title}</strong>)
			</p>
			{#if canDeletePdf}
				<div class="settings-actions-row">
					<Button variant="red" size="md" disabled={isDeletingPdf} onclick={handleDeletePdf}>
						{isDeletingPdf ? t("settings_pdf_removing") : t("settings_pdf_remove_btn")}
					</Button>
				</div>
			{/if}
		{:else if canUploadPdf}
			<p class="settings-desc">
				{t("settings_pdf_desc")} (<strong>{activeCycle.book.title}</strong>)
			</p>
			<label class="upload-label">
				<input
					type="file"
					accept="application/pdf,application/epub+zip,.epub"
					onchange={handlePdfFileSelect}
					disabled={isUploadingPdf}
					class="file-input"
				/>
			</label>
		{:else}
			<p class="settings-desc">
				{t("settings_pdf_uploader_only")}
			</p>
		{/if}
		{#if pdfError}
			<div class="status-error" role="alert">{pdfError}</div>
		{/if}
		{#if pdfFeedback}
			<div class="status-success" role="status">{pdfFeedback}</div>
		{/if}
	</section>

	{#if calendarToken}
		<ClubIntegrationsPanel
			{clubId}
			{calendarToken}
			{userRole}
			{activeCycle}
			initialCheckpoints={checkpoints}
		/>
	{/if}
</div>

<style>
	.settings-panel {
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
		font-weight: 900;
		text-transform: uppercase;
		color: var(--text-primary);
	}

	.settings-desc {
		margin: 0;
		font-size: 0.9rem;
		color: var(--text-muted);
		line-height: 1.45;
	}

	.settings-actions-row {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.cadence-form {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.cadence-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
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

	.field-input {
		padding: 10px 12px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-weight: 700;
	}

	.file-input {
		font-family: var(--font-sans);
		font-size: 0.9rem;
		color: var(--text-primary);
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

	.status-success {
		padding: 8px 12px;
		background-color: var(--color-green-base);
		color: var(--color-green-text);
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-weight: 700;
		font-size: 0.85rem;
	}

	.showcase-toggle-row {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-weight: 800;
		font-size: 0.9rem;
	}

	.showcase-preview-link {
		display: inline-flex;
		align-items: center;
		padding: 8px 14px;
		border: 2px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--brand-primary);
		font-weight: 900;
		text-decoration: none;
	}
</style>
