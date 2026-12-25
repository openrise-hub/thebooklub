<script lang="ts">
import { useI18n } from "#lib/i18n/index.ts";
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
const { t } = useI18n();
</script>

<div class="manual-form-grid">
	<Input
		id="manual-title"
		label={t("manual_book_title")}
		placeholder={t("manual_book_title_placeholder")}
		bind:value={title}
		required
	/>

	<Input
		id="manual-author"
		label={t("manual_author_label")}
		placeholder={t("manual_author_placeholder")}
		bind:value={author}
		required
	/>

	<Input
		id="manual-pages"
		label={t("manual_pages_label")}
		type="number"
		placeholder={t("manual_pages_placeholder")}
		bind:value={pages}
		required
	/>

	<Input
		id="manual-cover"
		label={t("manual_cover_label")}
		placeholder="https://example.com/cover.jpg"
		bind:value={coverUrl}
	/>

	<button type="button" class="manual-switch-link" onclick={onback}>
		&larr; {t("manual_back_to_search")}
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
