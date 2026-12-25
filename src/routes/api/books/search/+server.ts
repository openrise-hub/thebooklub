import * as env from "$app/env/private";
import { MIN_SEARCH_QUERY_LENGTH } from "#lib/constants/books.ts";
import { searchBooks } from "#lib/server/books/search.ts";
import { type RequestHandler, json } from "@sveltejs/kit";

const MAX_SEARCH_QUERY_LENGTH = 200;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const searchHits = new Map<string, number[]>();

function isSearchRateLimited(clientKey: string): boolean {
	const now = Date.now();
	const cutoff = now - RATE_LIMIT_WINDOW_MS;
	const recent = (searchHits.get(clientKey) ?? []).filter((ts) => ts > cutoff);
	if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
		searchHits.set(clientKey, recent);
		return true;
	}
	recent.push(now);
	searchHits.set(clientKey, recent);
	return false;
}

export const GET: RequestHandler = async ({ url, fetch: customFetch, request }) => {
	const query = url.searchParams.get("q") || "";
	const trimmed = query.trim();

	if (trimmed.length < MIN_SEARCH_QUERY_LENGTH) {
		return json(
			{
				error: `Query parameter 'q' must be at least ${MIN_SEARCH_QUERY_LENGTH} characters`,
			},
			{ status: 400 },
		);
	}

	if (trimmed.length > MAX_SEARCH_QUERY_LENGTH) {
		return json(
			{
				error: `Query parameter 'q' cannot exceed ${MAX_SEARCH_QUERY_LENGTH} characters`,
			},
			{ status: 400 },
		);
	}

	const clientKey =
		request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ||
		request?.headers?.get("cf-connecting-ip") ||
		"local";
	if (isSearchRateLimited(clientKey)) {
		return json({ error: "Too many search requests. Please wait a moment." }, { status: 429 });
	}

	const response = await searchBooks(trimmed, env.GOOGLE_BOOKS_API_KEY, customFetch);

	return json(response);
};
