export function slugifyFilenamePart(input: string, fallback = "club", maxLength = 40): string {
	if (!input) return fallback;
	return (
		input
			.toLowerCase()
			.trim()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "")
			.slice(0, maxLength) || fallback
	);
}

export function triggerDownloadUrl(url: string, filename: string): void {
	if (typeof window === "undefined" || typeof document === "undefined" || !url) return;

	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
}

export function downloadBlobFile(blob: Blob, filename: string): void {
	if (typeof window === "undefined" || typeof document === "undefined") return;

	const url = URL.createObjectURL(blob);
	triggerDownloadUrl(url, filename);
	URL.revokeObjectURL(url);
}
