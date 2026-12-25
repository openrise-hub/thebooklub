import { requireClubMember } from "#lib/server/club-auth.ts";
import { getDb } from "#lib/server/db/index.ts";
import { loadClubNightState, loadClubSprintState } from "#lib/server/live-state.ts";
import type { RequestHandler } from "@sveltejs/kit";

const MAX_STREAM_TICKS = 12;
const STREAM_INTERVAL_MS = 3000;

export const GET: RequestHandler = async ({ params, url, locals, request }) => {
	const user = locals.user;
	const clubId = params.id;
	if (!clubId) return new Response("Missing club ID", { status: 400 });
	if (!user) return new Response("Unauthorized", { status: 401 });

	const db = await getDb();
	const access = await requireClubMember(db, clubId, user.id);
	if (!access.ok) return new Response(access.error, { status: access.status });

	const topic = url.searchParams.get("topic") ?? "all";
	const encoder = new TextEncoder();

	const stream = new ReadableStream<Uint8Array>({
		async start(controller) {
			let ticks = 0;
			let closed = false;
			let intervalId: ReturnType<typeof setInterval> | null = null;

			const closeStream = () => {
				if (intervalId) {
					clearInterval(intervalId);
					intervalId = null;
				}
				if (closed) return;
				closed = true;
				try {
					controller.close();
				} catch {
					return;
				}
			};

			const pushSnapshot = async () => {
				if (closed || request.signal.aborted) return;
				const payload: Record<string, unknown> = { timestamp: Date.now() };
				if (topic === "all" || topic === "sprint") {
					payload.sprint = await loadClubSprintState(db, clubId);
				}
				if (topic === "all" || topic === "night") {
					payload.night = await loadClubNightState(db, clubId, user.id);
				}
				controller.enqueue(encoder.encode(`event: update\ndata: ${JSON.stringify(payload)}\n\n`));
			};

			const handleTick = async () => {
				ticks++;
				if (closed || request.signal.aborted || ticks >= MAX_STREAM_TICKS) {
					closeStream();
					return;
				}
				try {
					await pushSnapshot();
				} catch {
					closeStream();
				}
			};

			try {
				await pushSnapshot();
			} catch {
				closeStream();
				return;
			}

			intervalId = setInterval(() => {
				handleTick();
			}, STREAM_INTERVAL_MS);

			request.signal.addEventListener("abort", closeStream);
		},
	});

	return new Response(stream, {
		headers: {
			"Content-Type": "text/event-stream",
			"Cache-Control": "no-cache, no-transform",
			Connection: "keep-alive",
		},
	});
};
