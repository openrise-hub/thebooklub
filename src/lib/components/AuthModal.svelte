<script lang="ts">
import { page } from "$app/state";
import { useI18n } from "$lib/i18n";
import type { UserSession } from "$lib/server/auth";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/svelte/tabs";
import { SignIn, SignUp, useClerkContext } from "svelte-clerk";
import Button from "./Button.svelte";
import Input from "./Input.svelte";
import Modal from "./Modal.svelte";

interface Props {
	isOpen: boolean;
	pendingCode?: string;
	onclose: () => void;
	onsuccess?: (session: UserSession) => void;
}

let { isOpen = false, pendingCode = "", onclose, onsuccess }: Props = $props();
const { t } = useI18n();

let clerkCtx: ReturnType<typeof useClerkContext> | null = null;
try {
	clerkCtx = useClerkContext();
} catch {
	clerkCtx = null;
}

$effect(() => {
	if (isOpen && page.data?.authProvider === "clerk" && clerkCtx) {
		const userId = clerkCtx.auth?.userId;
		if (userId) {
			handleClose();
			window.location.href = "/";
		}
	}
});

let mode = $state<"login" | "register">("register");
let email = $state("");
let username = $state("");
let password = $state("");
let errorMessage = $state("");
let isLoading = $state(false);

function resetForm() {
	email = "";
	username = "";
	password = "";
	errorMessage = "";
	isLoading = false;
}

function handleClose() {
	resetForm();
	onclose();
}

function handleTabChange(next: string | null) {
	if (next === "login" || next === "register") {
		mode = next;
		errorMessage = "";
	}
}

async function handleSubmit(event: SubmitEvent) {
	event.preventDefault();
	errorMessage = "";

	if (!email || !password || (mode === "register" && !username)) {
		errorMessage = "Please fill in all required fields";
		return;
	}

	isLoading = true;

	try {
		const res = await fetch("/api/auth", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				action: mode,
				email: email.trim(),
				password,
				username: username.trim(),
				pendingCode: pendingCode || undefined,
			}),
		});

		const data = await res.json();

		if (!res.ok) {
			errorMessage = data.error || "Authentication failed. Please try again.";
			isLoading = false;
			return;
		}

		resetForm();
		onsuccess?.(data.user);
		onclose();
	} catch {
		errorMessage = "Network error. Please check your connection.";
		isLoading = false;
	}
}
</script>

<Modal
	{isOpen}
	title={mode === "login" ? t("auth_sign_in_tab") : t("auth_create_account_tab")}
	onclose={handleClose}
>
	<div class="auth-modal-content">
		{#if pendingCode}
			<div class="invite-banner">
				<span class="invite-icon" aria-hidden="true">
					<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M22 10V6c0-1.11-.9-2-2-2H4c-1.1 0-1.99.89-1.99 2v4c1.1 0 1.99.9 1.99 2s-.89 2-2 2v4c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2v-4c-1.1 0-2-.9-2-2s.9-2 2-2zm-2-1.46c-1.19.69-2 1.99-2 3.46s.81 2.77 2 3.46V18H4v-2.54c1.19-.69 2-1.99 2-3.46 0-1.48-.8-2.77-1.99-3.46L4 6h16v2.54z"/></svg>
				</span>
				<span class="invite-text">
					{t("landing_join_button")}: <strong>{pendingCode}</strong>
				</span>
			</div>
		{/if}

		<Tabs value={mode} onValueChange={handleTabChange}>
			<TabsList aria-label="Authentication mode" class="booklub-auth-tabs">
				<TabsTab value="register" class="booklub-auth-tab">
					{t("auth_create_account_tab")}
				</TabsTab>
				<TabsTab value="login" class="booklub-auth-tab">
					{t("auth_sign_in_tab")}
				</TabsTab>
			</TabsList>

			<TabsPanel value={mode} class="booklub-auth-panel">
				{#if page.data?.authProvider === "clerk"}
					<div class="clerk-auth-wrapper">
						{#if mode === "register"}
							<SignUp
								routing="hash"
								fallbackRedirectUrl="/"
								forceRedirectUrl="/"
							/>
						{:else}
							<SignIn
								routing="hash"
								fallbackRedirectUrl="/"
								forceRedirectUrl="/"
							/>
						{/if}
					</div>
				{:else}
					<form onsubmit={handleSubmit} class="auth-form">
						{#if errorMessage}
							<div class="error-alert" role="alert">
								{errorMessage}
							</div>
						{/if}

						{#if mode === "register"}
							<Input
								id="auth-username"
								label={t("auth_username_label")}
								placeholder="reader_hero"
								bind:value={username}
								required
								disabled={isLoading}
							/>
						{/if}

						<Input
							id="auth-email"
							label={t("auth_email_label")}
							type="email"
							placeholder="you@example.com"
							bind:value={email}
							required
							disabled={isLoading}
						/>

						<Input
							id="auth-password"
							label={t("auth_password_label")}
							type="password"
							placeholder="••••••••"
							bind:value={password}
							required
							disabled={isLoading}
						/>

						<Button
							type="submit"
							variant="purple"
							size="lg"
							fullWidth
							disabled={isLoading}
						>
							{isLoading
								? t("common_loading")
								: mode === "register"
									? (pendingCode ? `${t("auth_create_account_tab")} & ${t("common_join")}` : t("auth_create_account_tab"))
									: (pendingCode ? `${t("auth_sign_in_tab")} & ${t("common_join")}` : t("auth_sign_in_tab"))}
						</Button>
					</form>
				{/if}
			</TabsPanel>
		</Tabs>
	</div>
</Modal>

<style>
	.auth-modal-content {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.clerk-auth-wrapper {
		display: flex;
		justify-content: center;
		align-items: center;
		width: 100%;
	}

	.invite-banner {
		display: flex;
		align-items: center;
		gap: 10px;
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		border: 2px solid var(--color-yellow-shadow);
		border-radius: var(--radius-sm);
		padding: 10px 14px;
		font-family: var(--font-sans);
		font-size: 0.95rem;
		font-weight: 700;
	}

	.invite-icon {
		font-size: 1.25rem;
	}

	:global(.booklub-auth-tabs) {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
		background-color: var(--bg-primary);
		padding: 4px;
		border-radius: var(--radius-md);
		border: var(--border-chunky);
	}

	:global(.booklub-auth-tab) {
		min-height: 44px;
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.92rem;
		text-transform: uppercase;
		letter-spacing: 0.03em;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		border: 2px solid transparent;
		background: transparent;
		color: var(--text-muted);
		cursor: pointer;
		transition: background-color 140ms var(--ease-out), color 140ms var(--ease-out);
	}

	:global(.booklub-auth-tab[data-selected]) {
		background-color: var(--bg-surface);
		color: var(--text-primary);
		border-color: var(--border-color);
		box-shadow: 0 2px 0 var(--border-color);
	}

	:global(.booklub-auth-panel) {
		margin-top: 16px;
	}

	.auth-form {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.error-alert {
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		border: 2px solid var(--color-red-shadow);
		border-radius: var(--radius-sm);
		padding: 10px 14px;
		font-family: var(--font-sans);
		font-weight: 700;
		font-size: 0.9rem;
	}
</style>
