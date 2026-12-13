export interface ReadingCheckpoint {
	id: string;
	title: string;
	targetPage: number;
	dueDate: number;
}

export interface CheckpointPaceStatus {
	status: "ahead" | "on_track" | "behind" | "completed" | "none";
	pagesDelta: number;
	activeCheckpoint: ReadingCheckpoint | null;
}

export type ProgressInputMode = "page" | "percent" | "chapter";

export function convertProgressToPage(
	mode: ProgressInputMode,
	value: number,
	totalPages: number,
	totalChapters = 20,
): number {
	const safeTotal = Math.max(1, Math.floor(totalPages));
	if (Number.isNaN(value) || !Number.isFinite(value) || value <= 0) {
		return 0;
	}

	if (mode === "percent") {
		const clampedPercent = Math.min(100, Math.max(0, value));
		return Math.round((clampedPercent / 100) * safeTotal);
	}

	if (mode === "chapter") {
		const safeChapters = Math.max(1, Math.floor(totalChapters));
		const clampedChapter = Math.min(safeChapters, Math.max(0, value));
		return Math.round((clampedChapter / safeChapters) * safeTotal);
	}

	return Math.min(safeTotal, Math.max(0, Math.floor(value)));
}

export function evaluateCheckpointPace(
	currentPage: number,
	totalPages: number,
	checkpoints: ReadingCheckpoint[],
	nowMs = Date.now(),
): CheckpointPaceStatus {
	if (checkpoints.length === 0) {
		return { status: "none", pagesDelta: 0, activeCheckpoint: null };
	}

	const sorted = [...checkpoints].sort(
		(a, b) => a.dueDate - b.dueDate || a.targetPage - b.targetPage,
	);
	const safePage = Math.max(0, Math.floor(currentPage));
	const safeTotal = Math.max(1, Math.floor(totalPages));

	if (safePage >= safeTotal) {
		return {
			status: "completed",
			pagesDelta: 0,
			activeCheckpoint: sorted[sorted.length - 1],
		};
	}

	const upcoming = sorted.find((cp) => cp.dueDate >= nowMs) ?? sorted[sorted.length - 1];
	const pagesDelta = safePage - upcoming.targetPage;

	if (pagesDelta > 0) {
		return { status: "ahead", pagesDelta, activeCheckpoint: upcoming };
	}
	if (pagesDelta === 0) {
		return { status: "on_track", pagesDelta: 0, activeCheckpoint: upcoming };
	}
	return { status: "behind", pagesDelta, activeCheckpoint: upcoming };
}
