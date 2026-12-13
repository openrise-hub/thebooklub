<div class="kahoot-stage-backdrop" aria-hidden="true">
	<svg class="stage-shape shape-open-book" viewBox="0 0 200 200">
		<path d="M22 48 C22 36 62 34 96 50 L96 154 C62 138 22 140 22 152 Z M178 48 C178 36 138 34 104 50 L104 154 C138 138 178 140 178 152 Z" />
	</svg>
	<svg class="stage-shape shape-bookmark" viewBox="0 0 200 200">
		<path fill-rule="evenodd" d="M58 20 H142 A12 12 0 0 1 154 32 V182 L100 144 L46 182 V32 A12 12 0 0 1 58 20 Z M100 44 A12 12 0 1 0 100 68 A12 12 0 1 0 100 44 Z" />
	</svg>
	<svg class="stage-shape shape-quote" viewBox="0 0 200 200">
		<path d="M36 92 C36 58 58 36 86 32 L92 54 C74 58 66 70 66 86 H90 V142 H36 Z M112 92 C112 58 134 36 162 32 L168 54 C150 58 142 70 142 86 H166 V142 H112 Z" />
	</svg>
	<svg class="stage-shape shape-stack" viewBox="0 0 200 200">
		<rect x="28" y="34" width="136" height="34" rx="10" />
		<rect x="42" y="78" width="136" height="34" rx="10" />
		<rect x="24" y="122" width="144" height="36" rx="10" />
	</svg>
	<svg class="stage-shape shape-glasses" viewBox="0 0 200 200">
		<path fill-rule="evenodd" d="M56 64 A36 36 0 1 0 56 136 A36 36 0 1 0 56 64 Z M56 80 A20 20 0 1 1 56 120 A20 20 0 1 1 56 80 Z M144 64 A36 36 0 1 0 144 136 A36 36 0 1 0 144 64 Z M144 80 A20 20 0 1 1 144 120 A20 20 0 1 1 144 80 Z M86 92 H114 V104 H86 Z" />
	</svg>
</div>

<style>
	.kahoot-stage-backdrop {
		position: fixed;
		inset: 0;
		z-index: 0;
		pointer-events: none;
		overflow: hidden;
	}

	.stage-shape {
		position: absolute;
		fill: var(--stage-shape-fill);
		will-change: transform;
	}

	.shape-open-book {
		width: clamp(220px, 28vw, 400px);
		height: clamp(220px, 28vw, 400px);
		top: -6%;
		left: -5%;
		animation: stageFloatA 22s ease-in-out infinite;
	}

	.shape-bookmark {
		width: clamp(190px, 22vw, 330px);
		height: clamp(190px, 22vw, 330px);
		top: 10%;
		right: -3%;
		animation: stageFloatB 26s ease-in-out infinite;
	}

	.shape-quote {
		width: clamp(180px, 22vw, 310px);
		height: clamp(180px, 22vw, 310px);
		bottom: -6%;
		left: 6%;
		animation: stageFloatB 24s ease-in-out infinite;
	}

	.shape-stack {
		width: clamp(210px, 25vw, 360px);
		height: clamp(210px, 25vw, 360px);
		bottom: -8%;
		right: 4%;
		animation: stageFloatA 28s ease-in-out infinite;
	}

	.shape-glasses {
		width: clamp(130px, 15vw, 220px);
		height: clamp(130px, 15vw, 220px);
		top: 50%;
		left: 44%;
		opacity: 0.55;
		animation: stageFloatA 30s ease-in-out infinite reverse;
	}

	@keyframes stageFloatA {
		0%,
		100% {
			transform: translate3d(0, 0, 0) rotate(-4deg);
		}
		50% {
			transform: translate3d(14px, -20px, 0) rotate(6deg);
		}
	}

	@keyframes stageFloatB {
		0%,
		100% {
			transform: translate3d(0, 0, 0) rotate(6deg);
		}
		50% {
			transform: translate3d(-16px, 16px, 0) rotate(-5deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.stage-shape {
			animation: none;
		}
	}
</style>
