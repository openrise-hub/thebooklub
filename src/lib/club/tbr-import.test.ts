import { parseTbrCsv } from "#lib/club/tbr-import.ts";
import { describe, expect, it } from "vitest";

describe("TBR CSV Importer", () => {
	it("parses Goodreads export CSV and filters to the to-read shelf by default", () => {
		const goodreadsCsv = [
			"Book Id,Title,Author,Number of Pages,Exclusive Shelf",
			'1,"Dune, Illustrated Edition",Frank Herbert,412,to-read',
			'2,"The Hobbit",J.R.R. Tolkien,310,read',
			'3,"Project Hail Mary",Andy Weir,496,to-read',
		].join("\n");

		const result = parseTbrCsv(goodreadsCsv);
		expect(result.sourceFormat).toBe("goodreads");
		expect(result.books).toHaveLength(2);
		expect(result.books[0]).toMatchObject({
			title: "Dune, Illustrated Edition",
			author: "Frank Herbert",
			totalPages: 412,
			shelf: "to-read",
		});
		expect(result.books[1].title).toBe("Project Hail Mary");
		expect(result.skippedRows).toBe(1);
	});

	it("parses StoryGraph export CSV with Authors and Read Status columns", () => {
		const storygraphCsv = [
			"Title,Authors,Number of Pages,Read Status",
			'"Piranesi","Susanna Clarke",272,to-read',
			'"Circe","Madeline Miller",393,currently-reading',
		].join("\n");

		const onlyTbr = parseTbrCsv(storygraphCsv);
		expect(onlyTbr.sourceFormat).toBe("storygraph");
		expect(onlyTbr.books).toHaveLength(1);
		expect(onlyTbr.books[0].title).toBe("Piranesi");

		const allRows = parseTbrCsv(storygraphCsv, { onlyToRead: false });
		expect(allRows.books).toHaveLength(2);
	});

	it("deduplicates entries and neutralizes leading formula prefixes", () => {
		const rawCsv = [
			"Title,Author,Pages",
			"=HYPERLINK(evil),+AuthorOne,300",
			"=HYPERLINK(evil),+AuthorOne,300",
			'"Clean Book","Good Author",invalid',
		].join("\r\n");

		const result = parseTbrCsv(rawCsv);
		expect(result.books).toHaveLength(2);
		expect(result.books[0].title).toBe("HYPERLINK(evil)");
		expect(result.books[0].author).toBe("AuthorOne");
		expect(result.books[1].totalPages).toBe(250);
	});
});
