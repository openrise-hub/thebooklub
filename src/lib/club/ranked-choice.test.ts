import { tallyRankedChoice } from "#lib/club/ranked-choice.ts";
import { createCandidateBook } from "#lib/club/selection.ts";
import { describe, expect, it } from "vitest";

const candidates = [
	createCandidateBook({ id: "a", title: "Dune", author: "Frank Herbert", totalPages: 412 }, 0),
	createCandidateBook({ id: "b", title: "Foundation", author: "Isaac Asimov", totalPages: 255 }, 1),
	createCandidateBook({ id: "c", title: "Hyperion", author: "Dan Simmons", totalPages: 482 }, 2),
];

describe("Instant-Runoff Ranked-Choice Voting", () => {
	it("declares an immediate Round 1 winner when a book holds a strict majority", () => {
		const tally = tallyRankedChoice(candidates, [
			["a", "b", "c"],
			["a", "c"],
			["b", "c"],
		]);

		expect(tally.rounds).toHaveLength(1);
		expect(tally.winner?.id).toBe("a");
		expect(tally.isTie).toBe(false);
		expect(tally.totalBallots).toBe(3);
	});

	it("eliminates the lowest-vote candidate and transfers second preferences to elect a winner", () => {
		const tally = tallyRankedChoice(candidates, [
			["a", "b", "c"],
			["a", "b", "c"],
			["b", "c", "a"],
			["b", "c", "a"],
			["c", "b", "a"],
		]);

		expect(tally.rounds).toHaveLength(2);
		expect(tally.rounds[0].eliminatedIds).toEqual(["c"]);
		expect(tally.winner?.id).toBe("b");
		expect(tally.rounds[1].standings[0]).toMatchObject({ candidateId: "b", votes: 3, percent: 60 });
	});

	it("detects an exact unbreakable tie so the club can trigger a tie-breaker roulette", () => {
		const tally = tallyRankedChoice(candidates.slice(0, 2), [
			["a", "b"],
			["b", "a"],
		]);

		expect(tally.winner).toBeNull();
		expect(tally.isTie).toBe(true);
		expect(tally.tiedCandidates.map((c) => c.id).sort()).toEqual(["a", "b"]);
	});
});
