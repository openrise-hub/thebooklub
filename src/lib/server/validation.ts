export function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function parseJsonObjectBody(
	request: Request,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
	try {
		const raw: unknown = await request.json();
		if (!isPlainObject(raw)) {
			return { ok: false, error: "Request body must be a JSON object" };
		}
		return { ok: true, data: raw };
	} catch {
		return { ok: false, error: "Invalid JSON request body" };
	}
}

export function readString(value: unknown): string | undefined {
	return typeof value === "string" ? value : undefined;
}

export function readFiniteNumber(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function readBoolean(value: unknown): boolean | undefined {
	return typeof value === "boolean" ? value : undefined;
}
