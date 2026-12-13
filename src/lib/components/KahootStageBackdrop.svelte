<div class="kahoot-stage-backdrop" aria-hidden="true">
	<svg class="stage-shape shape-circle" viewBox="0 0 200 200">
		<circle cx="100" cy="100" r="88" />
	</svg>
	<svg class="stage-shape shape-triangle" viewBox="0 0 200 200">
		<polygon points="100,14 188,176 12,176" />
	</svg>
	<svg class="stage-shape shape-diamond" viewBox="0 0 200 200">
		<polygon points="100,12 188,100 100,188 12,100" />
	</svg>
	<svg class="stage-shape shape-square" viewBox="0 0 200 200">
		<rect x="24" y="24" width="152" height="152" rx="22" />
	</svg>
	<svg class="stage-shape shape-circle-sm" viewBox="0 0 200 200">
		<circle cx="100" cy="100" r="82" />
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

	.shape-circle {
		width: clamp(220px, 28vw, 420px);
		height: clamp(220px, 28vw, 420px);
		top: -6%;
		left: -5%;
		animation: stageFloatA 22s ease-in-out infinite;
	}

	.shape-triangle {
		width: clamp(200px, 24vw, 360px);
		height: clamp(200px, 24vw, 360px);
		top: 12%;
		right: -4%;
		animation: stageFloatB 26s ease-in-out infinite;
	}

	.shape-diamond {
		width: clamp(180px, 22vw, 320px);
		height: clamp(180px, 22vw, 320px);
		bottom: -8%;
		left: 8%;
		animation: stageFloatB 24s ease-in-out infinite;
	}

	.shape-square {
		width: clamp(220px, 26vw, 390px);
		height: clamp(220px, 26vw, 390px);
		bottom: -10%;
		right: 6%;
		animation: stageFloatA 28s ease-in-out infinite;
	}

	.shape-circle-sm {
		width: clamp(120px, 14vw, 200px);
		height: clamp(120px, 14vw, 200px);
		top: 52%;
		left: 46%;
		opacity: 0.65;
		animation: stageFloatA 30s ease-in-out infinite reverse;
	}

	@keyframes stageFloatA {
		0%,
		100% {
			transform: translate3d(0, 0, 0) rotate(0deg);
		}
		50% {
			transform: translate3d(16px, -22px, 0) rotate(10deg);
		}
	}

	@keyframes stageFloatB {
		0%,
		100% {
			transform: translate3d(0, 0, 0) rotate(-6deg);
		}
		50% {
			transform: translate3d(-18px, 18px, 0) rotate(8deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.stage-shape {
			animation: none;
		}
	}
</style>
