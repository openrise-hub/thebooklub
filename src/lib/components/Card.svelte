<script lang="ts">
import type { Snippet } from "svelte";

interface Props {
	elevated?: boolean;
	ribbon?: boolean;
	padding?: "none" | "sm" | "md" | "lg";
	class?: string;
	children?: Snippet;
	id?: string;
}

const {
	elevated = false,
	ribbon = false,
	padding = "md",
	class: customClass = "",
	children,
	id,
}: Props = $props();
</script>

<div
	{id}
	class="chunky-card padding-{padding} {customClass}"
	class:elevated
	class:with-ribbon={ribbon}
>
	{#if ribbon}
		<div class="kahoot-card-ribbon" aria-hidden="true"></div>
	{/if}
	{#if children}
		{@render children()}
	{/if}
</div>

<style>
	.chunky-card {
		position: relative;
		overflow: hidden;
		background-color: var(--bg-surface);
		border: var(--border-chunky);
		border-radius: var(--radius-lg);
		box-shadow: var(--depth-card);
		color: var(--text-primary);
		transition:
			background-color 150ms var(--ease-out),
			border-color 150ms var(--ease-out),
			box-shadow 150ms var(--ease-out);
	}

	.kahoot-card-ribbon {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		height: 7px;
		background: var(--kahoot-ribbon);
	}

	.with-ribbon.padding-md {
		padding-top: 28px;
	}

	.with-ribbon.padding-lg {
		padding-top: 40px;
	}

	.elevated {
		background-color: var(--bg-surface-elevated);
	}

	.padding-none {
		padding: 0;
	}

	.padding-sm {
		padding: 12px;
	}

	.padding-md {
		padding: 24px;
	}

	.padding-lg {
		padding: 36px;
	}
</style>
