<script lang="ts">
import type { ActionColorVariant } from "$lib/constants/ui";
import type { Snippet } from "svelte";

interface Props {
	variant?: ActionColorVariant | "neutral";
	shape?: "triangle" | "diamond" | "circle" | "square";
	type?: "button" | "submit" | "reset";
	disabled?: boolean;
	fullWidth?: boolean;
	size?: "sm" | "md" | "lg";
	onclick?: (event: MouseEvent) => void;
	children?: Snippet;
	ariaLabel?: string;
	id?: string;
	form?: string;
}

const {
	variant = "purple",
	shape,
	type = "button",
	disabled = false,
	fullWidth = false,
	size = "md",
	onclick,
	children,
	ariaLabel,
	id,
	form,
}: Props = $props();
</script>

<button
	{id}
	{form}
	{type}
	{disabled}
	aria-label={ariaLabel}
	class="chunky-button variant-{variant} size-{size}"
	class:full-width={fullWidth}
	{onclick}
>
	{#if shape === "triangle"}
		<svg class="btn-shape" viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
			<polygon points="10,2 19,18 1,18" />
		</svg>
	{:else if shape === "diamond"}
		<svg class="btn-shape" viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
			<polygon points="10,1 19,10 10,19 1,10" />
		</svg>
	{:else if shape === "circle"}
		<svg class="btn-shape" viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
			<circle cx="10" cy="10" r="8" />
		</svg>
	{:else if shape === "square"}
		<svg class="btn-shape" viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
			<rect x="2.5" y="2.5" width="15" height="15" rx="2.5" />
		</svg>
	{/if}
	{#if children}
		{@render children()}
	{/if}
</button>

<style>
	.chunky-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 40px;
		min-width: 40px;
		font-family: var(--font-display);
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		cursor: pointer;
		user-select: none;
		transition:
			transform 110ms var(--ease-out),
			box-shadow 110ms var(--ease-out),
			filter 140ms var(--ease-out);
		box-shadow: var(--bevel-highlight), 0 4px 0 var(--btn-shadow);
	}

	.btn-shape {
		flex-shrink: 0;
	}

	.size-sm {
		padding: 6px 12px;
		font-size: 0.78rem;
		min-height: 36px;
		border-radius: var(--radius-sm);
		box-shadow: var(--bevel-highlight), 0 3px 0 var(--btn-shadow);
	}

	.size-md {
		padding: 9px 16px;
		font-size: 0.88rem;
		min-height: 40px;
		border-radius: var(--radius-md);
		box-shadow: var(--bevel-highlight), 0 4px 0 var(--btn-shadow);
	}

	.size-lg {
		padding: 11px 20px;
		font-size: 0.96rem;
		min-height: 44px;
		border-radius: var(--radius-md);
		box-shadow: var(--bevel-highlight), 0 4px 0 var(--btn-shadow);
	}

	.full-width {
		width: 100%;
	}

	.variant-purple {
		background-color: var(--brand-primary);
		color: var(--brand-text);
		--btn-shadow: var(--brand-shadow);
	}

	.variant-red {
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		--btn-shadow: var(--color-red-shadow);
	}

	.variant-blue {
		background-color: var(--color-blue-base);
		color: var(--color-blue-text);
		--btn-shadow: var(--color-blue-shadow);
	}

	.variant-yellow {
		background-color: var(--color-yellow-base);
		color: var(--color-yellow-text);
		--btn-shadow: var(--color-yellow-shadow);
	}

	.variant-green {
		background-color: var(--color-green-base);
		color: var(--color-green-text);
		--btn-shadow: var(--color-green-shadow);
	}

	.variant-neutral {
		background-color: var(--bg-surface-elevated);
		color: var(--text-primary);
		--btn-shadow: var(--border-color);
	}

	@media (hover: hover) and (pointer: fine) {
		.chunky-button:hover:not(:disabled) {
			transform: translateY(-2px);
			filter: brightness(1.06);
		}
	}

	.chunky-button:active:not(:disabled) {
		transform: translateY(var(--press-offset)) scale(0.985);
		box-shadow: var(--bevel-highlight), 0 2px 0 var(--btn-shadow);
	}

	.size-sm:active:not(:disabled) {
		transform: translateY(2px) scale(0.985);
		box-shadow: var(--bevel-highlight), 0 1px 0 var(--btn-shadow);
	}

	.size-lg:active:not(:disabled) {
		transform: translateY(3px) scale(0.985);
		box-shadow: var(--bevel-highlight), 0 1px 0 var(--btn-shadow);
	}

	.chunky-button:focus-visible {
		outline: 3px solid var(--border-color);
		outline-offset: 3px;
	}

	.chunky-button:disabled {
		opacity: 0.5;
		cursor: not-allowed;
		transform: none;
		filter: none;
	}
</style>
