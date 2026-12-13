<script lang="ts">
import { goto, invalidateAll } from "$app/navigation";
import { page } from "$app/state";
import { resolvePendingClubJoin, setPendingClubCode } from "$lib/club/join";
import { normalizeInviteCode, validateInviteCode } from "$lib/club/validation";
import AuthModal from "$lib/components/AuthModal.svelte";
import Button from "$lib/components/Button.svelte";
import Card from "$lib/components/Card.svelte";
import Input from "$lib/components/Input.svelte";
import LanguageSwitch from "$lib/components/LanguageSwitch.svelte";
import MultiClubHub from "$lib/components/MultiClubHub.svelte";
import ThemeSwitch from "$lib/components/ThemeSwitch.svelte";
import { ROUTES } from "$lib/constants/routes";
import { useI18n } from "$lib/i18n";
import type { PageData } from "./$types";

let { data }: { data: PageData } = $props();
const { t } = useI18n();

let clubCode = $state("");
let errorMessage = $state("");
let noticeMessage = $state("");
let isSubmitting = $state(false);
let isAuthModalOpen = $state(false);
let pendingInviteCode = $state("");
let pendingRedirectPath = $state("");
let handledRedirectParam = $state(false);

function sanitizeLocalRedirect(raw: string | null): string {
	if (!raw?.startsWith("/") || raw.startsWith("//")) {
		return "";
	}
	return raw;
}

$effect(() => {
	const joinParam = page.url.searchParams.get("join");
	if (joinParam && clubCode === "") {
		const normalized = normalizeInviteCode(joinParam);
		clubCode = normalized;
		const validation = validateInviteCode(normalized);
		if (validation.valid) {
			pendingInviteCode = validation.normalized;
			setPendingClubCode(validation.normalized);
			if (!data.user) {
				isAuthModalOpen = true;
			}
		}
	}

	const redirectParam = sanitizeLocalRedirect(page.url.searchParams.get("redirect"));
	if (redirectParam && !handledRedirectParam) {
		handledRedirectParam = true;
		pendingRedirectPath = redirectParam;
		if (!data.user) {
			isAuthModalOpen = true;
		}
	}

	if (page.url.searchParams.get("unverified") === "true") {
		noticeMessage = t("landing_unverified_desc");
	}
});

function handleCodeInput(event: Event) {
	const target = event.target as HTMLInputElement;
	clubCode = normalizeInviteCode(target.value);
	if (errorMessage) {
		errorMessage = "";
	}
}

async function handleJoinSubmit(event?: SubmitEvent) {
	event?.preventDefault();

	const result = validateInviteCode(clubCode);
	if (!result.valid) {
		errorMessage = result.error || t("landing_error_invalid_code");
		return;
	}

	errorMessage = "";
	pendingInviteCode = result.normalized;
	setPendingClubCode(result.normalized);

	if (!data.user) {
		isAuthModalOpen = true;
		return;
	}

	isSubmitting = true;
	const joinRes = await resolvePendingClubJoin();
	isSubmitting = false;

	if (joinRes?.success && joinRes.status === "pending") {
		clubCode = "";
		noticeMessage = t("hub_join_request_sent", { clubName: joinRes.clubName || "club" });
		await invalidateAll();
	} else if (joinRes?.success && joinRes.redirectUrl) {
		await goto(joinRes.redirectUrl);
	} else {
		errorMessage = joinRes?.error || t("landing_error_club_not_found");
	}
}

async function handleAuthSuccess() {
	isAuthModalOpen = false;
	noticeMessage = "";
	await invalidateAll();

	const joinRes = await resolvePendingClubJoin();
	if (joinRes?.success && joinRes.status === "pending") {
		noticeMessage = t("hub_join_request_sent", { clubName: joinRes.clubName || "club" });
		await invalidateAll();
		return;
	}
	if (joinRes?.success && joinRes.redirectUrl) {
		await goto(joinRes.redirectUrl);
		return;
	}
	if (joinRes && !joinRes.success && joinRes.error) {
		errorMessage = joinRes.error;
		return;
	}
	if (pendingRedirectPath) {
		const target = pendingRedirectPath;
		pendingRedirectPath = "";
		await goto(target);
		return;
	}
}

async function handleSignOut() {
	await fetch(ROUTES.API_AUTH, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ action: "logout" }),
	});
	await invalidateAll();
}
</script>

<svelte:head>
	<title>{t("app_name")} - {t("landing_join_button")}</title>
</svelte:head>

<div class="landing-page">
	<header class="landing-header">
		<div class="header-container">
			<div class="brand">
				<span class="brand-badge" aria-hidden="true">
					<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>
				</span>
				<span class="brand-title">{t("app_name")}</span>
			</div>
			<div class="header-actions">
				{#if data.user}
					<div class="user-greeting">
						<img
							src={data.user.avatarUrl}
							alt={data.user.username}
							class="user-avatar"
						/>
						<span class="user-name">{data.user.username}</span>
					</div>
					<Button variant="neutral" size="sm" onclick={handleSignOut}>
						{t("common_sign_out")}
					</Button>
				{:else}
					<Button
						variant="neutral"
						size="sm"
						onclick={() => {
							pendingInviteCode = "";
							isAuthModalOpen = true;
						}}
					>
						{t("common_sign_in")}
					</Button>
				{/if}
				<LanguageSwitch />
				<ThemeSwitch />
			</div>
		</div>
	</header>

	<main id="main-content" class="landing-main" tabindex="-1">
		{#if data.user}
			<MultiClubHub
				myClubs={data.myClubs ?? []}
				pendingJoinRequests={data.pendingJoinRequests ?? []}
			/>
		{/if}
		<div class="landing-hero-container">
			<div class="hero-brand-block">
				<div class="hero-shapes-crest" aria-hidden="true">
					<span class="crest-tile tile-red">
						<svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor"><polygon points="10,2 19,18 1,18" /></svg>
					</span>
					<span class="crest-tile tile-blue">
						<svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor"><polygon points="10,1 19,10 10,19 1,10" /></svg>
					</span>
					<span class="crest-tile tile-yellow">
						<svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor"><circle cx="10" cy="10" r="8" /></svg>
					</span>
					<span class="crest-tile tile-green">
						<svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor"><rect x="3" y="3" width="14" height="14" rx="2.5" /></svg>
					</span>
				</div>
				<h1 class="hero-title">{t("app_name")}!</h1>
				<p class="hero-tagline">
					{t("landing_hero_tagline")}
				</p>
			</div>

			{#if noticeMessage}
				<div class="notice-banner" role="alert">
					{noticeMessage}
				</div>
			{/if}

			<Card padding="lg" ribbon={true} class="landing-card">
				<form onsubmit={handleJoinSubmit} class="join-form">
					<div class="form-header">
						<h2 class="form-title">{t("landing_welcome_title")}</h2>
						<p class="form-subtitle">{t("landing_join_box_desc")}</p>
					</div>

					<div class="pin-input-shell">
						<Input
							id="club-code-input"
							label={t("landing_welcome_title")}
							placeholder={t("landing_code_placeholder")}
							maxlength={9}
							bind:value={clubCode}
							oninput={handleCodeInput}
							error={errorMessage}
							required
						/>
					</div>

					<Button
						type="submit"
						variant="purple"
						shape="diamond"
						size="lg"
						fullWidth
						disabled={isSubmitting}
					>
						{isSubmitting ? t("landing_joining") : t("landing_join_button")}
					</Button>
				</form>
			</Card>

			<div class="secondary-actions">
				<a href={ROUTES.CLUB_NEW} class="create-club-link">
					{t("landing_create_prompt")} {t("landing_create_link")} &rarr;
				</a>
			</div>
		</div>
	</main>

	<AuthModal
		isOpen={isAuthModalOpen}
		pendingCode={pendingInviteCode}
		onclose={() => (isAuthModalOpen = false)}
		onsuccess={handleAuthSuccess}
	/>
</div>

<style>
	.landing-page {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		background: transparent;
		color: var(--text-on-stage);
	}

	.landing-header {
		background: rgba(15, 6, 36, 0.28);
		backdrop-filter: blur(12px);
		border-bottom: 2px solid rgba(255, 255, 255, 0.16);
		padding: 14px 24px;
	}

	.header-container {
		max-width: 1080px;
		margin: 0 auto;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	.user-greeting {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 4px 12px 4px 6px;
		border-radius: 999px;
		background-color: var(--bg-surface);
		border: 2px solid var(--border-color);
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.user-avatar {
		width: 30px;
		height: 30px;
		border-radius: 50%;
		border: 2px solid var(--border-color);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 12px;
		color: var(--text-on-stage);
	}

	.brand-badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 38px;
		height: 38px;
		border-radius: 10px;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border: 2px solid var(--border-color);
		box-shadow: 0 3px 0 var(--border-color);
	}

	.brand-title {
		font-family: var(--font-display);
		font-size: 1.4rem;
		font-weight: 800;
		letter-spacing: -0.02em;
		text-transform: uppercase;
		color: var(--text-on-stage);
	}

	.landing-main {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 32px;
		padding: 36px 20px 56px;
	}

	.landing-hero-container {
		width: 100%;
		max-width: 500px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 22px;
	}

	.notice-banner {
		width: 100%;
		padding: 12px 16px;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		box-shadow: 0 4px 0 var(--border-color);
		font-weight: 800;
		font-size: 0.92rem;
		text-align: center;
	}

	.hero-brand-block {
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
	}

	.hero-shapes-crest {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.crest-tile {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		border-radius: 10px;
		border: 2.5px solid var(--border-color);
		box-shadow: 0 4px 0 rgba(0, 0, 0, 0.35);
	}

	.tile-red {
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		transform: rotate(-5deg);
	}

	.tile-blue {
		background-color: var(--color-blue-base);
		color: var(--color-blue-text);
		transform: translateY(-4px) rotate(3deg);
	}

	.tile-yellow {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		transform: translateY(-4px) rotate(-3deg);
	}

	.tile-green {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
		transform: rotate(5deg);
	}

	.hero-title {
		font-family: var(--font-display);
		font-size: clamp(2.4rem, 5vw, 3.25rem);
		font-weight: 800;
		letter-spacing: -0.03em;
		color: var(--text-on-stage);
		text-shadow: 0 5px 0 rgba(0, 0, 0, 0.35);
		line-height: 1.05;
		margin: 0;
		transform: rotate(-1.5deg);
	}

	.hero-tagline {
		font-family: var(--font-sans);
		font-size: 1.08rem;
		font-weight: 700;
		color: var(--text-on-stage-muted);
		margin: 0;
		max-width: 460px;
		line-height: 1.45;
	}

	:global(.landing-card) {
		width: 100%;
	}

	.join-form {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.pin-input-shell :global(input) {
		text-align: center;
		font-family: var(--font-display);
		font-size: 1.35rem;
		font-weight: 800;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		min-height: 54px;
	}

	.form-header {
		display: flex;
		flex-direction: column;
		gap: 6px;
		text-align: center;
	}

	.form-title {
		font-family: var(--font-display);
		font-size: 1.45rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-primary);
		margin: 0;
		letter-spacing: -0.01em;
	}

	.form-subtitle {
		font-family: var(--font-sans);
		font-size: 0.95rem;
		font-weight: 600;
		color: var(--text-muted);
		margin: 0;
		line-height: 1.4;
	}

	.secondary-actions {
		display: flex;
		justify-content: center;
		width: 100%;
	}

	.create-club-link {
		font-family: var(--font-display);
		font-size: 0.98rem;
		font-weight: 800;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		text-decoration: none;
		padding: 11px 22px;
		border-radius: 999px;
		border: var(--border-chunky);
		box-shadow: var(--bevel-highlight), 0 5px 0 var(--color-yellow-shadow);
		transition:
			transform 110ms var(--ease-out),
			box-shadow 110ms var(--ease-out),
			filter 140ms var(--ease-out);
	}

	.create-club-link:hover {
		transform: translateY(-2px);
		filter: brightness(1.04);
	}

	.create-club-link:focus-visible {
		outline: 3px solid var(--brand-primary);
		outline-offset: 2px;
	}

	@media (max-width: 600px) {
		.hero-title {
			font-size: 2rem;
		}

		.landing-main {
			padding: 24px 16px;
		}
	}
</style>
