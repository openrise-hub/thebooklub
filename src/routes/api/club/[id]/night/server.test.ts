import type { UserSession } from "#lib/server/auth.ts";
import {
	seedTestClub,
	seedTestCycle,
	seedTestMember,
	seedTestUser,
} from "#lib/server/test-fixtures.ts";
import { describe, expect, it } from "vitest";
import { GET, PATCH, POST } from "./+server";

function makeUser(id: string, username: string): UserSession {
	return {
		id,
		email: `${username}@example.com`,
		username,
		userType: 1,
		isEmailVerified: true,
		avatarUrl: "",
		createdAt: Math.floor(Date.now() / 1000),
	};
}

describe("Club Night Reveal Mode API", () => {
	it("masks secret ballots until reveal, advances talking-stick speakers, and counts live reactions", async () => {
		const suffix = crypto.randomUUID().slice(0, 8);
		const host = makeUser(`cn-host-${suffix}`, `cnhost_${suffix}`);
		const guest = makeUser(`cn-guest-${suffix}`, `cnguest_${suffix}`);
		const clubId = `club-cn-${suffix}`;

		await seedTestUser(host);
		await seedTestUser(guest);
		await seedTestClub({ clubId, inviteCode: `CN-${suffix}`, createdBy: host.id });
		await seedTestMember({ clubId, userId: host.id, role: "admin" });
		await seedTestMember({ clubId, userId: guest.id, role: "member" });
		await seedTestCycle({ id: `cy-cn-${suffix}`, clubId, pageCount: 280 });

		const launchRes = await POST({
			params: { id: clubId },
			locals: { user: host, env: {} },
		} as Parameters<typeof POST>[0]);
		expect(launchRes.status).toBe(201);

		await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/night", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					action: "lock_ballot",
					rating: 5,
					criteria: { plot: 5, pacing: 5, writing: 4 },
					hotTake: "Best twist of the year!",
				}),
			}),
			locals: { user: host, env: {} },
		} as Parameters<typeof PATCH>[0]);

		const preRevealGet = await GET({
			params: { id: clubId },
			locals: { user: guest, env: {} },
		} as Parameters<typeof GET>[0]);
		const preRevealBody = await preRevealGet.json();
		expect(preRevealBody.session.lockedParticipants).toHaveLength(1);
		expect(preRevealBody.session.revealedBallots).toHaveLength(0);

		await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/night", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					action: "lock_ballot",
					rating: 3,
					criteria: { plot: 5, pacing: 1, writing: 4 },
					hotTake: "Loved the plot, pacing dragged.",
				}),
			}),
			locals: { user: guest, env: {} },
		} as Parameters<typeof PATCH>[0]);

		const revealRes = await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/night", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "trigger_reveal", delayMs: 0 }),
			}),
			locals: { user: host, env: {} },
		} as Parameters<typeof PATCH>[0]);
		const revealBody = await revealRes.json();
		expect(revealBody.session.status).toBe("revealed");
		expect(revealBody.session.revealedBallots).toHaveLength(2);
		expect(revealBody.session.summary.mostAgreedCriterion).toBe("plot");
		expect(revealBody.session.summary.mostControversialCriterion).toBe("pacing");

		await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/night", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "raise_hand", topic: "The ending symbolism" }),
			}),
			locals: { user: guest, env: {} },
		} as Parameters<typeof PATCH>[0]);

		const advanceRes = await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/night", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "advance_speaker" }),
			}),
			locals: { user: host, env: {} },
		} as Parameters<typeof PATCH>[0]);
		const advanceBody = await advanceRes.json();
		expect(advanceBody.session.queue[0].status).toBe("speaking");

		const reactRes = await PATCH({
			params: { id: clubId },
			request: new Request("http://localhost/api/club/night", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "react", emoji: "🔥" }),
			}),
			locals: { user: guest, env: {} },
		} as Parameters<typeof PATCH>[0]);
		const reactBody = await reactRes.json();
		expect(reactBody.session.reactions["🔥"]).toBe(1);
	});
});
