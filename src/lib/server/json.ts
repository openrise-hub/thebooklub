export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
	if (!raw) {
		return fallback;
	}
	try {
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
}

export function safeParseStringArray(raw: string | null | undefined): string[] {
	const parsed = safeJsonParse<unknown>(raw, []);
	if (!Array.isArray(parsed)) {
		return [];
	}
	return parsed.filter((item): item is string => typeof item === "string");
}
