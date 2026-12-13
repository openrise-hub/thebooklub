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
		y="16"
		width="54"
		height="38"
		rx="7"
		fill="#2b0c5c"
		stroke="#1c1033"
		stroke-width="3"
	/>
	<path
		d="M8 20 C8 15 19 14 32 18 L32 49 C19 46 8 47 8 50 Z"
		fill="#1368ce"
		stroke="#1c1033"
		stroke-width="2.5"
		stroke-linejoin="round"
	/>
	<path
		d="M56 20 C56 15 45 14 32 18 L32 49 C45 46 56 47 56 50 Z"
		fill="#26890c"
		stroke="#1c1033"
		stroke-width="2.5"
		stroke-linejoin="round"
	/>
	<path
		d="M11 16 C11 12 21 11 32 16 L32 46 C21 42 11 43 11 46 Z"
		fill="#fffaf3"
		stroke="#1c1033"
		stroke-width="2.5"
		stroke-linejoin="round"
	/>
	<path
		d="M53 16 C53 12 43 11 32 16 L32 46 C43 42 53 43 53 46 Z"
		fill="#ffffff"
		stroke="#1c1033"
		stroke-width="2.5"
		stroke-linejoin="round"
	/>
	<line x1="16" y1="22" x2="27" y2="23.5" stroke="#c6b8eb" stroke-width="2.4" stroke-linecap="round" />
	<line x1="16" y1="29" x2="26" y2="30.2" stroke="#c6b8eb" stroke-width="2.4" stroke-linecap="round" />
	<line x1="37" y1="23.5" x2="48" y2="22" stroke="#c6b8eb" stroke-width="2.4" stroke-linecap="round" />
	<line x1="38" y1="30.2" x2="48" y2="29" stroke="#c6b8eb" stroke-width="2.4" stroke-linecap="round" />
	<path
		d="M27.5 16 H36.5 V55 L32 50.5 L27.5 55 Z"
		fill="#e21b3c"
		stroke="#1c1033"
		stroke-width="2.5"
		stroke-linejoin="round"
	/>
	<path
		d="M47 4 L49.4 10.6 L56 13 L49.4 15.4 L47 22 L44.6 15.4 L38 13 L44.6 10.6 Z"
		fill="#ffa602"
		stroke="#1c1033"
		stroke-width="2.4"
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
