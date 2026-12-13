export interface ImportedTbrBook {
	title: string;
	author: string;
	totalPages: number;
	shelf: string;
	sourceFormat: "goodreads" | "storygraph" | "generic";
}

export interface TbrImportOptions {
	onlyToRead?: boolean;
	maxBooks?: number;
}

export interface TbrImportResult {
	books: ImportedTbrBook[];
	sourceFormat: "goodreads" | "storygraph" | "generic";
	totalRowsParsed: number;
	skippedRows: number;
}

const DEFAULT_MAX_BOOKS = 50;
const DEFAULT_PAGE_COUNT = 250;
const MAX_FIELD_LENGTH = 200;

function removeControlChars(input: string): string {
	let output = "";
	for (let i = 0; i < input.length; i++) {
		const code = input.charCodeAt(i);
		if (code >= 32 && code !== 127) {
			output += input[i];
		}
	}
	return output;
}

function stripUnsafePrefix(value: string): string {
	return removeControlChars(value)
		.replace(/^[=+\-@]+/, "")
		.trim()
		.slice(0, MAX_FIELD_LENGTH);
}

interface CsvParserState {
	rows: string[][];
	row: string[];
	cell: string;
	inQuotes: boolean;
}

function flushCsvRow(state: CsvParserState): void {
	state.row.push(state.cell);
	if (state.row.some((value) => value.trim().length > 0)) {
		state.rows.push(state.row);
	}
	state.row = [];
	state.cell = "";
}

function stepCsvQuoted(state: CsvParserState, raw: string, index: number): number {
	const ch = raw[index];
	if (ch === '"' && raw[index + 1] === '"') {
		state.cell += '"';
		return index + 1;
	}
	if (ch === '"') {
		state.inQuotes = false;
		return index;
	}
	state.cell += ch;
	return index;
}

function stepCsvUnquoted(state: CsvParserState, raw: string, index: number): number {
	const ch = raw[index];
	if (ch === '"') {
		state.inQuotes = true;
		return index;
	}
	if (ch === ",") {
		state.row.push(state.cell);
		state.cell = "";
		return index;
	}
	if (ch === "\n" || ch === "\r") {
		flushCsvRow(state);
		return ch === "\r" && raw[index + 1] === "\n" ? index + 1 : index;
	}
	state.cell += ch;
	return index;
}

function parseCsvMatrix(raw: string): string[][] {
	const state: CsvParserState = { rows: [], row: [], cell: "", inQuotes: false };
	for (let i = 0; i < raw.length; i++) {
		i = state.inQuotes ? stepCsvQuoted(state, raw, i) : stepCsvUnquoted(state, raw, i);
	}
	if (state.cell.length > 0 || state.row.length > 0) {
		flushCsvRow(state);
	}
	return state.rows;
}

function detectFormat(headers: string[]): "goodreads" | "storygraph" | "generic" {
	if (headers.includes("exclusive shelf") || headers.includes("book id")) {
		return "goodreads";
	}
	if (headers.includes("read status") || headers.includes("authors")) {
		return "storygraph";
	}
	return "generic";
}

function findColumnIndex(headers: string[], candidates: string[]): number {
	for (const candidate of candidates) {
		const idx = headers.indexOf(candidate);
		if (idx >= 0) return idx;
	}
	return -1;
}

function isToReadShelf(shelf: string): boolean {
	const normalized = shelf.trim().toLowerCase();
	return (
		normalized === "" ||
		normalized === "to-read" ||
		normalized === "to read" ||
		normalized === "tbr" ||
		normalized === "want to read"
	);
}

function parsePageNumber(raw: string | undefined): number {
	if (!raw) return DEFAULT_PAGE_COUNT;
	const parsed = Number.parseInt(raw.replace(/[^0-9]/g, ""), 10);
	if (Number.isNaN(parsed) || parsed < 10 || parsed > 10000) {
		return DEFAULT_PAGE_COUNT;
	}
	return parsed;
}

interface ColumnMap {
	titleIdx: number;
	authorIdx: number;
	pagesIdx: number;
	shelfIdx: number;
	sourceFormat: "goodreads" | "storygraph" | "generic";
}

function mapColumns(headers: string[]): ColumnMap {
	return {
		titleIdx: findColumnIndex(headers, ["title", "book title", "book"]),
		authorIdx: findColumnIndex(headers, ["author", "authors", "author l-f"]),
		pagesIdx: findColumnIndex(headers, ["number of pages", "pages", "page count", "total pages"]),
		shelfIdx: findColumnIndex(headers, ["exclusive shelf", "read status", "shelf", "status"]),
		sourceFormat: detectFormat(headers),
	};
}

function extractBookRow(
	cols: string[],
	columns: ColumnMap,
	onlyToRead: boolean,
): ImportedTbrBook | null {
	const title = stripUnsafePrefix(cols[columns.titleIdx] ?? "");
	const shelf = stripUnsafePrefix(columns.shelfIdx >= 0 ? (cols[columns.shelfIdx] ?? "") : "");
	if (!title || (onlyToRead && columns.shelfIdx >= 0 && !isToReadShelf(shelf))) {
		return null;
	}

	const rawAuthor = columns.authorIdx >= 0 ? (cols[columns.authorIdx] ?? "") : "";
	const author = stripUnsafePrefix(rawAuthor) || "Unknown Author";
	const totalPages = parsePageNumber(columns.pagesIdx >= 0 ? cols[columns.pagesIdx] : undefined);

	return {
		title,
		author,
		totalPages,
		shelf: shelf || "to-read",
		sourceFormat: columns.sourceFormat,
	};
}

function collectUniqueBooks(
	dataRows: string[][],
	columns: ColumnMap,
	onlyToRead: boolean,
	maxBooks: number,
): { books: ImportedTbrBook[]; skippedRows: number } {
	const seenKeys = new Set<string>();
	const books: ImportedTbrBook[] = [];
	let skippedRows = 0;

	for (const cols of dataRows) {
		const book = extractBookRow(cols, columns, onlyToRead);
		const dedupeKey = book ? `${book.title.toLowerCase()}::${book.author.toLowerCase()}` : "";
		if (!book || seenKeys.has(dedupeKey)) {
			skippedRows++;
			continue;
		}
		seenKeys.add(dedupeKey);
		books.push(book);
		if (books.length >= maxBooks) break;
	}

	return { books, skippedRows };
}

export function parseTbrCsv(csvText: string, options: TbrImportOptions = {}): TbrImportResult {
	const onlyToRead = options.onlyToRead ?? true;
	const maxBooks = Math.min(100, Math.max(1, options.maxBooks ?? DEFAULT_MAX_BOOKS));
	const cleaned = csvText.replace(/^\uFEFF/, "").trim();
	const matrix = cleaned ? parseCsvMatrix(cleaned) : [];

	if (matrix.length < 2) {
		return { books: [], sourceFormat: "generic", totalRowsParsed: 0, skippedRows: 0 };
	}

	const headers = matrix[0].map((h) => h.trim().toLowerCase());
	const columns = mapColumns(headers);
	const dataRows = matrix.slice(1);

	if (columns.titleIdx < 0) {
		return {
			books: [],
			sourceFormat: columns.sourceFormat,
			totalRowsParsed: dataRows.length,
			skippedRows: dataRows.length,
		};
	}

	const { books, skippedRows } = collectUniqueBooks(dataRows, columns, onlyToRead, maxBooks);
	return {
		books,
		sourceFormat: columns.sourceFormat,
		totalRowsParsed: dataRows.length,
		skippedRows,
	};
}
