<script lang="ts">
import Input from "./Input.svelte";

interface Props {
	title: string;
	author: string;
	pages: string;
	coverUrl: string;
	onback: () => void;
}

let {
	title = $bindable(""),
	author = $bindable(""),
	pages = $bindable(""),
	coverUrl = $bindable(""),
	onback,
}: Props = $props();
</script>

<div class="manual-form-grid">
	<Input
		id="manual-title"
		label="Book Title"
		placeholder="e.g. The Left Hand of Darkness"
		bind:value={title}
		required
	/>

	<Input
		id="manual-author"
		label="Author"
		placeholder="e.g. Ursula K. Le Guin"
		bind:value={author}
		required
	/>

	<Input
		id="manual-pages"
		label="Total Pages"
		type="number"
		placeholder="e.g. 304"
		bind:value={pages}
		required
	/>

	<Input
		id="manual-cover"
		label="Cover Image URL (Optional)"
		placeholder="https://example.com/cover.jpg"
		bind:value={coverUrl}
	/>

	<button type="button" class="manual-switch-link" onclick={onback}>
		&larr; Back to catalog search
	</button>
</div>

<style>
	.manual-form-grid {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.manual-switch-link {
		background: none;
		border: none;
		font-family: var(--font-sans);
		font-size: 0.85rem;
		font-weight: 800;
		color: var(--brand-primary);
		cursor: pointer;
		padding: 6px 10px;
		border-radius: var(--radius-sm);
		transition: background-color 0.1s ease;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
	}

	.manual-switch-link:hover {
		background-color: var(--bg-surface-elevated);
	}
</style>
