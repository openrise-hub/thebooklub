<script lang="ts">
import { goto, invalidateAll } from "$app/navigation";
import { page } from "$app/state";
import { resolvePendingClubJoin, setPendingClubCode } from "$lib/club/join";
import { normalizeInviteCode, validateInviteCode } from "$lib/club/validation";
import AuthModal from "$lib/components/AuthModal.svelte";
import BrandLogo from "$lib/components/BrandLogo.svelte";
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
				<BrandLogo size={30} />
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
				<BrandLogo size={54} />
				<h1 class="hero-title">{t("app_name")}</h1>
				<p class="hero-tagline">
					{t("landing_hero_tagline")}
				</p>
			</div>

			{#if noticeMessage}
				<div class="notice-banner" role="alert">
					{noticeMessage}
				</div>
			{/if}

			<Card padding="md" ribbon={true} class="landing-card">
				<form onsubmit={handleJoinSubmit} class="join-form">
					<div class="form-header">
						<h2 class="form-title">{t("landing_welcome_title")}</h2>
						<p class="form-subtitle">{t("landing_join_box_desc")}</p>
					</div>

					<div class="pin-input-shell">
						<Input
							id="club-code-input"
							label={t("landing_welcome_title")}
							hideLabel={true}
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
						shape="enter"
						size="md"
						fullWidth
						disabled={isSubmitting}
					>
						{isSubmitting ? t("landing_joining") : t("landing_join_button")}
					</Button>
				</form>
			</Card>

			<div class="secondary-actions">
				<a href={ROUTES.CLUB_NEW} class="create-club-link">
					<span>{t("landing_create_prompt")} {t("landing_create_link")}</span>
					<svg class="link-arrow" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M4 10 H16" />
						<path d="M11.5 5.5 L16 10 L11.5 14.5" />
					</svg>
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
		padding: 10px 20px;
	}

	.header-container {
		max-width: 1080px;
		margin: 0 auto;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		flex-wrap: wrap;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.user-greeting {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 3px 10px 3px 5px;
		border-radius: 999px;
		background-color: var(--bg-surface);
		border: 2px solid var(--border-color);
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.84rem;
		color: var(--text-primary);
	}

	.user-avatar {
		width: 26px;
		height: 26px;
		border-radius: 50%;
		border: 2px solid var(--border-color);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		color: var(--text-on-stage);
	}

	.brand-title {
		font-family: var(--font-display);
		font-size: 1.08rem;
		font-weight: 800;
		letter-spacing: -0.02em;
		color: var(--text-on-stage);
	}

	.landing-main {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 20px;
		padding: 24px 16px 40px;
	}

	.landing-hero-container {
		width: 100%;
		max-width: 380px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
	}

	.notice-banner {
		width: 100%;
		padding: 10px 14px;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		box-shadow: 0 3px 0 var(--border-color);
		font-weight: 800;
		font-size: 0.85rem;
		text-align: center;
	}

	.hero-brand-block {
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
	}

	.hero-title {
		font-family: var(--font-display);
		font-size: clamp(1.75rem, 3.5vw, 2.2rem);
		font-weight: 800;
		letter-spacing: -0.03em;
		color: var(--text-on-stage);
		text-shadow: 0 3px 0 rgba(0, 0, 0, 0.35);
		line-height: 1.08;
		margin: 0;
	}

	.hero-tagline {
		font-family: var(--font-sans);
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--text-on-stage-muted);
		margin: 0;
		max-width: 340px;
		line-height: 1.4;
	}

	:global(.landing-card) {
		width: 100%;
	}

	.join-form {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.pin-input-shell :global(input) {
		text-align: center;
		font-family: var(--font-display);
		font-size: 1.05rem;
		font-weight: 800;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		min-height: 42px;
	}

	.form-header {
		display: flex;
		flex-direction: column;
		gap: 4px;
		text-align: center;
	}

	.form-title {
		font-family: var(--font-display);
		font-size: 1.08rem;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-primary);
		margin: 0;
		letter-spacing: -0.01em;
	}

	.form-subtitle {
		font-family: var(--font-sans);
		font-size: 0.84rem;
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
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-family: var(--font-display);
		font-size: 0.84rem;
		font-weight: 800;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		text-decoration: none;
		padding: 8px 16px;
		border-radius: 999px;
		border: var(--border-chunky);
		box-shadow: var(--bevel-highlight), 0 3px 0 var(--color-yellow-shadow);
		transition:
			transform 110ms var(--ease-out),
			box-shadow 110ms var(--ease-out),
			filter 140ms var(--ease-out);
	}

	.link-arrow {
		flex-shrink: 0;
		transition: transform 150ms var(--ease-out);
	}

	.create-club-link:hover {
		transform: translateY(-2px);
		filter: brightness(1.04);
	}

	.create-club-link:hover .link-arrow {
		transform: translateX(3px);
	}

	.create-club-link:focus-visible {
		outline: 3px solid var(--brand-primary);
		outline-offset: 2px;
	}

	@media (max-width: 600px) {
		.hero-title {
			font-size: 1.65rem;
		}

		.landing-main {
			padding: 18px 14px 32px;
		}
	}
</style>
