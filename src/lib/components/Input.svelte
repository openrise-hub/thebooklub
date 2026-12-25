<script lang="ts">
import type { Snippet } from "svelte";
import type { HTMLInputAttributes } from "svelte/elements";

let {
	value = $bindable(""),
	label,
	hideLabel = false,
	error,
	children,
	id,
	name,
	type = "text",
	placeholder = "",
	disabled = false,
	required = false,
	maxlength,
	autocomplete = "off",
	spellcheck,
	oninput,
}: {
	value?: string;
	label?: string;
	hideLabel?: boolean;
	error?: string;
	children?: Snippet;
	id?: string;
	name?: string;
	type?: string;
	placeholder?: string;
	disabled?: boolean;
	required?: boolean;
	maxlength?: number;
	autocomplete?: HTMLInputAttributes["autocomplete"];
	spellcheck?: boolean;
	oninput?: (event: Event) => void;
} = $props();
</script>

<div class="input-wrapper" class:has-error={!!error}>
	{#if label}
		<label for={id} class="input-label" class:sr-only={hideLabel}>
			{label}
			{#if required}
				<span class="required-badge" aria-hidden="true">*</span>
			{/if}
		</label>
	{/if}

	<input
		{id}
		{name}
		{type}
		{placeholder}
		{disabled}
		{required}
		{maxlength}
		{autocomplete}
		spellcheck={spellcheck ?? (type === "email" || type === "url" ? false : undefined)}
		{oninput}
		bind:value
		class="chunky-input"
		aria-invalid={!!error}
		aria-describedby={error && id ? `${id}-error` : undefined}
	/>

	{#if children}
		{@render children()}
	{/if}

	{#if error}
		<div id={id ? `${id}-error` : undefined} class="error-badge" role="alert">
			{error}
		</div>
	{/if}
</div>

<style>
	.input-wrapper {
		display: flex;
		flex-direction: column;
		gap: 6px;
		width: 100%;
	}

	.input-label {
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.78rem;
		color: var(--text-primary);
		letter-spacing: 0.03em;
	}

	.required-badge {
		color: var(--color-red-base);
		margin-left: 2px;
	}

	.chunky-input {
		width: 100%;
		min-height: 40px;
		padding: 9px 12px;
		font-family: var(--font-sans);
		font-weight: 700;
		font-size: 0.92rem;
		background-color: var(--bg-surface);
		color: var(--text-primary);
		border: var(--border-chunky);
		border-radius: var(--radius-md);
		transition: border-color 150ms var(--ease-out), box-shadow 150ms var(--ease-out);
	}

	.chunky-input::placeholder {
		color: var(--text-muted);
		font-weight: 600;
	}

	.chunky-input:focus,
	.chunky-input:focus-visible {
		border-color: var(--brand-primary);
		box-shadow: 0 4px 0 var(--brand-shadow);
		outline: 3px solid var(--border-color);
		outline-offset: 2px;
	}

	.has-error .chunky-input {
		border-color: var(--color-red-base);
		box-shadow: 0 4px 0 var(--color-red-shadow);
	}

	.error-badge {
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		font-family: var(--font-sans);
		font-weight: 800;
		font-size: 0.85rem;
		padding: 6px 12px;
		border-radius: var(--radius-sm);
		border: 2px solid var(--color-red-shadow);
		align-self: flex-start;
		margin-top: 2px;
	}

	.chunky-input:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	@media (max-width: 768px), (pointer: coarse) {
		.chunky-input {
			font-size: 16px;
		}
	}
</style>
