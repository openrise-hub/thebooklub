import { createHash, timingSafeEqual } from "node:crypto";

export function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
	if (a.byteLength !== b.byteLength) {
		return false;
	}
	return timingSafeEqual(a, b);
}

export function constantTimeEqualStrings(a: string, b: string): boolean {
	const digestA = createHash("sha256").update(a, "utf8").digest();
	const digestB = createHash("sha256").update(b, "utf8").digest();
	return timingSafeEqual(digestA, digestB);
}
