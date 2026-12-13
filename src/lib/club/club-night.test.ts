import { describe, expect, it } from "vitest";
import { analyzeRubricReveal } from "./club-night";

describe("analyzeRubricReveal", () => {
	it("computes averages and identifies most agreed vs most controversial criteria", () => {
		const summary = analyzeRubricReveal([
			{
				userId: "u1",
				username: "Alice",
				avatarUrl: "",
				rating: 5,
				criteria: { plot: 5, characters: 5, pacing: 5, writing: 4, emotion: 5 },
				hotTake: "Masterpiece ending.",
				lockedAt: 1000,
			},
			{
				userId: "u2",
				username: "Bob",
				avatarUrl: "",
				rating: 3,
				criteria: { plot: 5, characters: 4, pacing: 1, writing: 4, emotion: 3 },
				hotTake: "Too slow in the middle!",
				lockedAt: 2000,
			},
		]);

		expect(summary.ballotCount).toBe(2);
		expect(summary.averageRating).toBe(4);
		expect(summary.mostAgreedCriterion).toBe("plot");
		expect(summary.mostControversialCriterion).toBe("pacing");
	});

	it("handles empty ballot lists safely", () => {
		const summary = analyzeRubricReveal([]);
		expect(summary.ballotCount).toBe(0);
		expect(summary.mostAgreedCriterion).toBeNull();
		expect(summary.mostControversialCriterion).toBeNull();
	});
});
