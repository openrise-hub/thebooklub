<script lang="ts">
import type { Snippet } from "svelte";
import LanguageSwitch from "./LanguageSwitch.svelte";
import ThemeSwitch from "./ThemeSwitch.svelte";

interface Props {
	clubName: string;
	stackedTitle?: boolean;
	leading?: Snippet;
	badges?: Snippet;
	actions?: Snippet;
}

const { clubName, stackedTitle = true, leading, badges, actions }: Props = $props();
</script>

<header class="club-page-header">
	<div class="header-container">
		<div class="header-left">
			{#if leading}
				{@render leading()}
			{/if}
			<div class="club-title-group" class:inline-title={!stackedTitle}>
				<h1 class="club-name">{clubName}</h1>
				{#if badges}
					<div class="club-badges">
						{@render badges()}
					</div>
				{/if}
			</div>
		</div>

		<div class="header-right">
			{#if actions}
				{@render actions()}
			{/if}
			<LanguageSwitch />
			<ThemeSwitch />
		</div>
	</div>
</header>

<style>
	.club-page-header {
		position: sticky;
		top: 0;
		z-index: 50;
		width: 100%;
		padding: 12px 18px 16px;
		background-color: var(--bg-surface);
		border-bottom: var(--border-chunky);
		box-shadow: 0 6px 20px rgba(0, 0, 0, 0.22);
	}

	.club-page-header::after {
		content: "";
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 5px;
		background: var(--kahoot-ribbon);
	}

	.header-container {
		max-width: 1140px;
		margin: 0 auto;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
	}

	.header-left {
		display: flex;
		align-items: center;
		gap: 14px;
		min-width: 0;
	}

	.club-title-group {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.club-title-group.inline-title {
		flex-direction: row;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.club-name {
		font-family: var(--font-display);
		font-size: 1.3rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: -0.01em;
		color: var(--text-primary);
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.club-badges {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.header-right {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		max-width: 100%;
		flex-wrap: wrap;
	}
</style>
