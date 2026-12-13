export type AmbientPreset = "off" | "rain" | "fireplace" | "cafe";

interface PresetProfile {
	filterType: BiquadFilterType;
	frequency: number;
	q: number;
	gainScale: number;
}

const PRESET_PROFILES: Record<Exclude<AmbientPreset, "off">, PresetProfile> = {
	rain: { filterType: "bandpass", frequency: 1200, q: 0.7, gainScale: 0.22 },
	fireplace: { filterType: "lowpass", frequency: 320, q: 1.4, gainScale: 0.32 },
	cafe: { filterType: "bandpass", frequency: 650, q: 1.2, gainScale: 0.16 },
};

function createPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
	const sampleRate = ctx.sampleRate;
	const length = sampleRate * 2;
	const buffer = ctx.createBuffer(1, length, sampleRate);
	const data = buffer.getChannelData(0);

	let b0 = 0;
	let b1 = 0;
	let b2 = 0;
	for (let i = 0; i < length; i++) {
		const white = Math.random() * 2 - 1;
		b0 = 0.99765 * b0 + white * 0.099046;
		b1 = 0.963 * b1 + white * 0.2965164;
		b2 = 0.57 * b2 + white * 1.0526913;
		data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.15;
	}
	return buffer;
}

export class AmbientSoundscapeController {
	private ctx: AudioContext | null = null;
	private source: AudioBufferSourceNode | null = null;
	private filter: BiquadFilterNode | null = null;
	private gain: GainNode | null = null;
	private preset: AmbientPreset = "off";
	private volume = 0.45;

	get currentPreset(): AmbientPreset {
		return this.preset;
	}

	setVolume(nextVolume: number): void {
		this.volume = Math.max(0, Math.min(1, nextVolume));
		if (this.gain && this.preset !== "off") {
			const profile = PRESET_PROFILES[this.preset];
			this.gain.gain.value = this.volume * profile.gainScale;
		}
	}

	async setPreset(nextPreset: AmbientPreset): Promise<void> {
		this.preset = nextPreset;
		if (nextPreset === "off") {
			await this.stop();
			return;
		}

		if (typeof window === "undefined") return;
		const AudioCtx =
			window.AudioContext ||
			(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AudioCtx) return;

		if (!this.ctx) {
			this.ctx = new AudioCtx();
		}
		if (this.ctx.state === "suspended") {
			await this.ctx.resume();
		}

		const profile = PRESET_PROFILES[nextPreset];
		if (!this.source) {
			const source = this.ctx.createBufferSource();
			source.buffer = createPinkNoiseBuffer(this.ctx);
			source.loop = true;

			const filter = this.ctx.createBiquadFilter();
			const gain = this.ctx.createGain();
			source.connect(filter);
			filter.connect(gain);
			gain.connect(this.ctx.destination);
			source.start();

			this.source = source;
			this.filter = filter;
			this.gain = gain;
		}

		if (this.filter && this.gain) {
			this.filter.type = profile.filterType;
			this.filter.frequency.value = profile.frequency;
			this.filter.Q.value = profile.q;
			this.gain.gain.value = this.volume * profile.gainScale;
		}
	}

	async stop(): Promise<void> {
		this.preset = "off";
		if (this.source) {
			try {
				this.source.stop();
				this.source.disconnect();
			} catch {
				this.source = null;
			}
			this.source = null;
		}
		this.filter?.disconnect();
		this.gain?.disconnect();
		this.filter = null;
		this.gain = null;
		if (this.ctx) {
			await this.ctx.close().catch(() => {});
			this.ctx = null;
		}
	}
}
