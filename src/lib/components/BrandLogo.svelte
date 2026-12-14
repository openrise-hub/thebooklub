<script lang="ts">
interface Props {
	size?: number;
	class?: string;
}

const { size = 32, class: className = "" }: Props = $props();
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	viewBox="0 0 64 64"
	width={size}
	height={size}
	class="brand-logo {className}"
	aria-hidden="true"
>
	<rect
		x="5"
		y="13"
		width="50"
		height="39"
		rx="6"
		fill="#2b0c5c"
		stroke="#1c1033"
		stroke-width="2.8"
	/>
	<rect
		x="52"
		y="16"
		width="7"
		height="9"
		rx="2.5"
		fill="#1368ce"
		stroke="#1c1033"
		stroke-width="2.4"
	/>
	<rect
		x="52"
		y="27.5"
		width="8"
		height="9"
		rx="2.5"
		fill="#ffa602"
		stroke="#1c1033"
		stroke-width="2.4"
	/>
	<rect
		x="52"
		y="39"
		width="7"
		height="9"
		rx="2.5"
		fill="#26890c"
		stroke="#1c1033"
		stroke-width="2.4"
	/>
	<path
		d="M9 17 C9 12 19.5 11 30 16 L30 47 C19.5 43 9 44 9 47 Z"
		fill="#fffaf3"
		stroke="#1c1033"
		stroke-width="2.6"
		stroke-linejoin="round"
	/>
	<path
		d="M51 17 C51 12 40.5 11 30 16 L30 47 C40.5 43 51 44 51 47 Z"
		fill="#ffffff"
		stroke="#1c1033"
		stroke-width="2.6"
		stroke-linejoin="round"
	/>
	<line x1="14" y1="22" x2="25" y2="23.5" stroke="#c6b8eb" stroke-width="2.4" stroke-linecap="round" />
	<line x1="14" y1="28.5" x2="24" y2="29.8" stroke="#c6b8eb" stroke-width="2.4" stroke-linecap="round" />
	<line x1="14" y1="35" x2="23" y2="36" stroke="#c6b8eb" stroke-width="2.4" stroke-linecap="round" />
	<line x1="35" y1="23.5" x2="46" y2="22" stroke="#c6b8eb" stroke-width="2.4" stroke-linecap="round" />
	<line x1="36" y1="29.8" x2="46" y2="28.5" stroke="#c6b8eb" stroke-width="2.4" stroke-linecap="round" />
	<line x1="37" y1="36" x2="46" y2="35" stroke="#c6b8eb" stroke-width="2.4" stroke-linecap="round" />
	<path
		d="M25.5 15 H34.5 V55.5 L30 50.8 L25.5 55.5 Z"
		fill="#e21b3c"
		stroke="#1c1033"
		stroke-width="2.6"
		stroke-linejoin="round"
	/>
</svg>

<style>
	.brand-logo {
		display: block;
		flex-shrink: 0;
		filter: drop-shadow(0 3px 0 rgba(19, 6, 41, 0.35));
	}
</style>
