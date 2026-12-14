<script lang="ts">
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/svelte/dialog";
import type { Snippet } from "svelte";

interface Props {
	isOpen: boolean;
	title?: string;
	ariaLabel?: string;
	id?: string;
	ribbon?: boolean;
	onclose?: () => void;
	children?: Snippet;
	footer?: Snippet;
}

const {
	isOpen = false,
	title = "",
	ariaLabel,
	id,
	ribbon = false,
	onclose,
	children,
	footer,
}: Props = $props();

function handleOpenChange(next: boolean) {
	if (!next) {
		onclose?.();
	}
}
</script>

<Dialog open={isOpen} onOpenChange={handleOpenChange}>
	<DialogBackdrop class="booklub-modal-backdrop" />
	<DialogContent
		{id}
		class="booklub-modal-dialog"
		aria-label={!title ? (ariaLabel || "Dialog") : undefined}
	>
		{#if ribbon}
			<div class="modal-ribbon" aria-hidden="true"></div>
		{/if}
		<div class="modal-header">
			{#if title}
				<DialogTitle class="booklub-modal-title">{title}</DialogTitle>
			{/if}
			{#if onclose}
				<DialogClose class="booklub-modal-close" aria-label="Close modal">
					✕
				</DialogClose>
			{/if}
		</div>

		<div class="modal-body">
			{#if children}
				{@render children()}
			{/if}
		</div>

		{#if footer}
			<div class="modal-footer">
				{@render footer()}
			</div>
		{/if}
	</DialogContent>
</Dialog>

<style>
	:global(.booklub-modal-backdrop) {
		position: fixed;
		inset: 0;
		background-color: rgba(0, 0, 0, 0.65);
		transition: opacity 180ms var(--ease-out);
	}

	:global(.booklub-modal-backdrop[data-starting-style]),
	:global(.booklub-modal-backdrop[data-ending-style]) {
		opacity: 0;
	}

	:global(.booklub-modal-dialog) {
		position: fixed;
		inset: 0;
		margin: auto;
		background-color: var(--bg-surface);
		color: var(--text-primary);
		border: var(--border-chunky);
		border-radius: var(--radius-lg);
		box-shadow: var(--depth-card);
		width: min(440px, calc(100vw - 24px));
		max-height: min(90vh, var(--available-height, 90vh));
		height: fit-content;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		overscroll-behavior: contain;
		padding: 0;
		transition: opacity 200ms var(--ease-out), transform 200ms var(--ease-out);
	}

	:global(.booklub-modal-dialog[data-starting-style]),
	:global(.booklub-modal-dialog[data-ending-style]) {
		opacity: 0;
		transform: scale(0.95) translateY(8px);
	}

	:global(.booklub-modal-dialog[data-ending-style]) {
		transition-duration: 150ms;
	}

	.modal-ribbon {
		height: 5px;
		width: 100%;
		flex-shrink: 0;
		background: var(--kahoot-ribbon);
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 12px 16px;
		border-bottom: var(--border-chunky);
		background-color: var(--bg-surface-elevated);
	}

	:global(.booklub-modal-title) {
		font-family: var(--font-display);
		font-weight: 800;
		font-size: 1rem;
		text-transform: uppercase;
		letter-spacing: 0.02em;
		color: var(--text-primary);
		margin: 0;
	}

	:global(.booklub-modal-close) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 34px;
		min-height: 34px;
		padding: 4px 8px;
		background-color: var(--color-red-base);
		color: var(--color-red-text);
		border: var(--border-chunky);
		border-radius: var(--radius-sm);
		box-shadow: 0 2px 0 var(--color-red-shadow);
		font-weight: 800;
		font-size: 0.85rem;
		cursor: pointer;
		flex-shrink: 0;
		transition: transform 140ms var(--ease-out), box-shadow 140ms var(--ease-out);
	}

	:global(.booklub-modal-close:active) {
		transform: translateY(2px) scale(0.97);
		box-shadow: 0 1px 0 var(--color-red-shadow);
	}

	.modal-body {
		padding: 16px;
		overflow-y: auto;
		overscroll-behavior: contain;
		color: var(--text-primary);
	}

	.modal-footer {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 10px;
		padding: 12px 16px;
		border-top: var(--border-chunky);
		background-color: var(--bg-surface-elevated);
	}
</style>
