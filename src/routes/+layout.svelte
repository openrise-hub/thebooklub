<script lang="ts">
import "@fontsource-variable/nunito";
import "@fontsource/poppins/700.css";
import "@fontsource/poppins/800.css";
import "../app.css";
import { DEFAULT_LOCALE, LOCALE_COOKIE_NAME, type SupportedLocale } from "#lib/constants/i18n.ts";
import KahootStageBackdrop from "#lib/components/KahootStageBackdrop.svelte";
import { createLocaleContext, translate } from "#lib/i18n/index.ts";
import { flushOfflineQueue } from "#lib/offline/reader-cache.ts";
import { Toast, ToastClose, ToastDescription, ToastRegion, ToastTitle } from "@ui-sdk/svelte/toast";
import { type Snippet, onMount, untrack } from "svelte";
import { ClerkProvider } from "svelte-clerk";
import type { LayoutData } from "./$types";

interface Props {
	data?: LayoutData;
	children?: Snippet;
}

const { data, children }: Props = $props();

const localeStore = createLocaleContext(untrack(() => data?.locale ?? DEFAULT_LOCALE));

$effect(() => {
	if (data?.locale && typeof document === "undefined") {
		localeStore.current = data.locale;
	}
});

function detectBrowserPreferredLocale(): SupportedLocale | null {
	if (typeof navigator === "undefined") return null;
	const candidates =
		Array.isArray(navigator.languages) && navigator.languages.length > 0
			? navigator.languages
			: [navigator.language];
	for (const lang of candidates) {
		const primary = lang?.trim().toLowerCase().split("-")[0];
		if (primary === "es") return "es";
		if (primary === "en") return "en";
	}
	return null;
}

onMount(() => {
	const hasExplicitCookie = document.cookie
		.split(";")
		.some((item) => item.trim().startsWith(`${LOCALE_COOKIE_NAME}=`));
	if (!hasExplicitCookie) {
		const browserLocale = detectBrowserPreferredLocale();
		if (browserLocale && browserLocale !== localeStore.current) {
			localeStore.current = browserLocale;
			document.documentElement.setAttribute("lang", browserLocale);
		}
	}

	const syncQueuedActions = () => {
		flushOfflineQueue().catch(() => {});
	};
	window.addEventListener("online", syncQueuedActions);
	if (navigator.onLine) {
		syncQueuedActions();
	}
	return () => {
		window.removeEventListener("online", syncQueuedActions);
	};
});
</script>

<KahootStageBackdrop />

<a href="#main-content" class="skip-link">
	{translate("nav_skip_to_content", undefined, localeStore.current)}
</a>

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

<ToastRegion
	side="bottom"
	align="end"
	aria-label={translate("common_notifications", undefined, localeStore.current)}
>
	<Toast>
		<div class="toast-copy">
			<ToastTitle />
			<ToastDescription />
		</div>
		<ToastClose aria-label={translate("common_close", undefined, localeStore.current)}>✕</ToastClose>
	</Toast>
</ToastRegion>

<style>
	.app-container {
		position: relative;
		z-index: 1;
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
