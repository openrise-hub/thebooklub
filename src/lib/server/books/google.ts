import { DEFAULT_SEARCH_RESULTS_LIMIT, GOOGLE_BOOKS_API_URL } from "#lib/constants/books.ts";
import type { NormalizedBook } from "#lib/types/book.ts";
import { sanitizeHttpUrl } from "#lib/utils/url.ts";

const BOOK_FETCH_TIMEOUT_MS = 8000;

interface GoogleVolumeInfo {
	title?: string;
	authors?: string[];
	description?: string;
	pageCount?: number;
	imageLinks?: {
		thumbnail?: string;
		smallThumbnail?: string;
	};
	infoLink?: string;
	industryIdentifiers?: Array<{
		type: string;
		identifier: string;
	}>;
}

interface GoogleVolumeItem {
	id: string;
	volumeInfo?: GoogleVolumeInfo;
	saleInfo?: {
		buyLink?: string;
	};
}

interface GoogleBooksApiResponse {
	totalItems?: number;
	items?: GoogleVolumeItem[];
}

function normalizeGoogleVolume(item: GoogleVolumeItem): NormalizedBook {
	const info = item.volumeInfo || {};
	const pageCount = info.pageCount && info.pageCount > 0 ? info.pageCount : null;
	const rawCover = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || null;
	const safeCover = sanitizeHttpUrl(rawCover);
	const coverUrl = safeCover ? safeCover.replace(/^http:\/\//i, "https://") : null;
	const infoUrl = sanitizeHttpUrl(info.infoLink) ?? undefined;
	const buyUrl = sanitizeHttpUrl(item.saleInfo?.buyLink) ?? infoUrl;
	const isbn = info.industryIdentifiers?.find((id) => id.type.includes("ISBN"))?.identifier;
	const authors = info.authors && info.authors.length > 0 ? info.authors : ["Unknown Author"];

	return {
		id: item.id,
		title: info.title || "Untitled",
		authors,
		description: info.description,
		pageCount,
		requiresManualPages: pageCount === null,
		coverUrl,
		infoUrl,
		buyUrl,
		isbn,
		sourceProvider: "google_books",
	};
}

export async function fetchGoogleBooks(
	query: string,
	apiKey?: string,
	customFetch: typeof fetch = fetch,
): Promise<NormalizedBook[]> {
	const trimmed = query.trim();
	if (!trimmed) return [];

	const params = new URLSearchParams({
		q: trimmed,
		maxResults: String(DEFAULT_SEARCH_RESULTS_LIMIT),
		printType: "books",
	});

	if (apiKey) {
		params.set("key", apiKey);
	}

	try {
		const res = await customFetch(`${GOOGLE_BOOKS_API_URL}?${params.toString()}`, {
			signal: AbortSignal.timeout(BOOK_FETCH_TIMEOUT_MS),
		});
		if (!res.ok) return [];

		const data: GoogleBooksApiResponse = await res.json();
		if (!data.items || data.items.length === 0) return [];

		return data.items.map(normalizeGoogleVolume);
	} catch {
		return [];
	}
}
