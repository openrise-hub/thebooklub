<script lang="ts">
import "@fontsource-variable/nunito";
import "@fontsource/poppins/700.css";
import "@fontsource/poppins/800.css";
import "../app.css";
import { t } from "$lib/i18n";
import { localeState } from "$lib/i18n/state.svelte";
import { Toast, ToastClose, ToastDescription, ToastRegion, ToastTitle } from "@ui-sdk/svelte/toast";
import type { Snippet } from "svelte";
import { ClerkProvider } from "svelte-clerk";
import type { LayoutData } from "./$types";

interface Props {
	data?: LayoutData;
	children?: Snippet;
}

const { data, children }: Props = $props();

$effect(() => {
	if (data?.locale) {
		localeState.init(data.locale);
	}
});
</script>

<a href="#main-content" class="skip-link">{t("nav_skip_to_content")}</a>

{#if data?.authProvider === "clerk" && data?.clerkPublishableKey}
	<ClerkProvider publishableKey={data.clerkPublishableKey}>
		<div class="app-container">
			{#if children}
				{@render children()}
			{/if}
		</div>
	</ClerkProvider>
{:else}
	<div class="app-container">
		{#if children}
			{@render children()}
		{/if}
	</div>
{/if}

<ToastRegion side="bottom" align="end" aria-label="Notifications">
	<Toast>
		<div class="toast-copy">
			<ToastTitle />
			<ToastDescription />
		</div>
		<ToastClose aria-label="Dismiss notification">✕</ToastClose>
	</Toast>
</ToastRegion>

<style>
	.app-container {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}

	.toast-copy {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
</style>
