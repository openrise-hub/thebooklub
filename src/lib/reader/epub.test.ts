import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseEpubArchive } from "./epub";

function buildSampleEpub(): Uint8Array {
	const containerXml = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
	<rootfiles>
		<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
	</rootfiles>
</container>`;

	const opfXml = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
	<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
		<dc:title>Dune Sample Edition</dc:title>
	</metadata>
	<manifest>
		<item id="ch1" href="text/ch1.xhtml" media-type="application/xhtml+xml" />
		<item id="ch2" href="text/ch2.xhtml" media-type="application/xhtml+xml" />
	</manifest>
	<spine>
		<itemref idref="ch1" />
		<itemref idref="ch2" />
	</spine>
</package>`;

	const ch1 = `<html><head><title>Chapter One</title><script>alert("xss")</script></head>
<body>
	<h1>Chapter One: Arrakis</h1>
	<p>Fear is the mind-killer &amp; little-death.</p>
	<script>window.evil = true;</script>
	<p>The desert teaches patience.</p>
</body></html>`;

	const ch2 = `<html><body>
	<h2>Chapter Two: The Gom Jabbar</h2>
	<blockquote>What is in the box? Pain.</blockquote>
</body></html>`;

	return zipSync({
		"META-INF/container.xml": strToU8(containerXml),
		"OEBPS/content.opf": strToU8(opfXml),
		"OEBPS/text/ch1.xhtml": strToU8(ch1),
		"OEBPS/text/ch2.xhtml": strToU8(ch2),
	});
}

describe("parseEpubArchive", () => {
	it("extracts title, chapters, and plain safe paragraphs while stripping scripts", () => {
		const archive = buildSampleEpub();
		const parsed = parseEpubArchive(archive);

		expect(parsed.title).toBe("Dune Sample Edition");
		expect(parsed.chapters).toHaveLength(2);
		expect(parsed.chapters[0].title).toBe("Chapter One: Arrakis");
		expect(parsed.chapters[0].paragraphs).toContain("Fear is the mind-killer & little-death.");
		expect(parsed.chapters[0].paragraphs.join(" ")).not.toContain("alert");
		expect(parsed.chapters[0].paragraphs.join(" ")).not.toContain("evil");
		expect(parsed.chapters[1].title).toBe("Chapter Two: The Gom Jabbar");
		expect(parsed.chapters[1].paragraphs).toContain("What is in the box? Pain.");
	});

	it("throws a clear error when OPF package document is missing", () => {
		const invalidZip = zipSync({ "readme.txt": strToU8("not an epub") });
		expect(() => parseEpubArchive(invalidZip)).toThrow(/OPF package document not found/i);
	});
});
