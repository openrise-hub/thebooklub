import { strFromU8, unzipSync } from "fflate";

export interface EpubChapter {
	id: string;
	title: string;
	paragraphs: string[];
}

export interface ParsedEpub {
	title: string;
	chapters: EpubChapter[];
}

function decodeHtmlEntities(text: string): string {
	return text
		.replace(/&nbsp;/gi, " ")
		.replace(/&amp;/gi, "&")
		.replace(/&lt;/gi, "<")
		.replace(/&gt;/gi, ">")
		.replace(/&quot;/gi, '"')
		.replace(/&#39;/gi, "'")
		.replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number.parseInt(num, 10)));
}

function stripTagsToText(html: string): string {
	return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
		.replace(/\s+/g, " ")
		.trim();
}

function extractChapterContent(
	xhtml: string,
	fallbackTitle: string,
): {
	title: string;
	paragraphs: string[];
} {
	const cleaned = xhtml
		.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
		.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");

	const headingMatch = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(cleaned);
	const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(cleaned);
	const title = stripTagsToText(headingMatch?.[1] ?? titleMatch?.[1] ?? "") || fallbackTitle;

	const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(cleaned);
	const bodyContent = bodyMatch ? bodyMatch[1] : cleaned;

	const blockMatches = bodyContent.match(/<(p|h[1-6]|blockquote|li)[^>]*>[\s\S]*?<\/\1>/gi) ?? [];
	const paragraphs = blockMatches
		.map((block) => stripTagsToText(block))
		.filter((text) => text.length > 0);

	if (paragraphs.length === 0) {
		const fallbackText = stripTagsToText(bodyContent);
		if (fallbackText) paragraphs.push(fallbackText);
	}

	return { title, paragraphs };
}

function resolveRelativePath(baseDir: string, href: string): string {
	const cleanHref = href.split("#")[0].replace(/^\/+/, "");
	if (!baseDir) return cleanHref;
	const combined = `${baseDir}/${cleanHref}`.split("/");
	const stack: string[] = [];
	for (const seg of combined) {
		if (!seg || seg === ".") continue;
		if (seg === "..") {
			stack.pop();
		} else {
			stack.push(seg);
		}
	}
	return stack.join("/");
}

function findOpfPath(entries: Record<string, Uint8Array>): string | null {
	const containerBytes = entries["META-INF/container.xml"];
	if (containerBytes) {
		const xml = strFromU8(containerBytes);
		const match = /full-path="([^"]+)"/i.exec(xml);
		if (match?.[1]) return match[1];
	}
	return Object.keys(entries).find((name) => name.toLowerCase().endsWith(".opf")) ?? null;
}

function parseOpfManifestAndSpine(opfXml: string): {
	bookTitle: string;
	manifest: Map<string, string>;
	spineIds: string[];
} {
	const titleMatch = /<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i.exec(opfXml);
	const bookTitle = stripTagsToText(titleMatch?.[1] ?? "") || "Untitled EPUB";

	const manifest = new Map<string, string>();
	const itemPattern = /<item\s+([^>]+?)\/?>/gi;
	let itemMatch: RegExpExecArray | null = itemPattern.exec(opfXml);
	while (itemMatch) {
		const attrs = itemMatch[1];
		const id = /id="([^"]+)"/i.exec(attrs)?.[1];
		const href = /href="([^"]+)"/i.exec(attrs)?.[1];
		if (id && href) manifest.set(id, href);
		itemMatch = itemPattern.exec(opfXml);
	}

	const spineIds: string[] = [];
	const itemrefPattern = /<itemref\s+[^>]*idref="([^"]+)"[^>]*\/?>/gi;
	let refMatch: RegExpExecArray | null = itemrefPattern.exec(opfXml);
	while (refMatch) {
		spineIds.push(refMatch[1]);
		refMatch = itemrefPattern.exec(opfXml);
	}

	return { bookTitle, manifest, spineIds };
}

export function parseEpubArchive(bytes: Uint8Array): ParsedEpub {
	const entries = unzipSync(bytes);
	const opfPath = findOpfPath(entries);
	if (!opfPath || !entries[opfPath]) {
		throw new Error("Invalid EPUB archive: OPF package document not found");
	}

	const opfDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/")) : "";
	const { bookTitle, manifest, spineIds } = parseOpfManifestAndSpine(strFromU8(entries[opfPath]));

	const chapters: EpubChapter[] = [];
	for (let i = 0; i < spineIds.length; i++) {
		const idref = spineIds[i];
		const href = manifest.get(idref);
		if (!href) continue;

		const fullPath = resolveRelativePath(opfDir, decodeURIComponent(href));
		const chapterBytes = entries[fullPath];
		if (!chapterBytes) continue;

		const { title, paragraphs } = extractChapterContent(
			strFromU8(chapterBytes),
			`Chapter ${chapters.length + 1}`,
		);
		if (paragraphs.length > 0) {
			chapters.push({ id: idref, title, paragraphs });
		}
	}

	return { title: bookTitle, chapters };
}
