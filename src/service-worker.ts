import { build, files, version } from "$service-worker";

interface ExtendableEventLike extends Event {
	waitUntil(promise: Promise<unknown>): void;
}

interface FetchEventLike extends Event {
	request: Request;
	respondWith(response: Promise<Response> | Response): void;
}

interface ServiceWorkerScopeLike {
	location: Location;
	skipWaiting(): Promise<void>;
	clients: { claim(): Promise<void> };
	addEventListener(
		type: "install" | "activate",
		listener: (event: ExtendableEventLike) => void,
	): void;
	addEventListener(type: "fetch", listener: (event: FetchEventLike) => void): void;
}

const sw = globalThis as unknown as ServiceWorkerScopeLike;
const CACHE_NAME = `thebooklub-cache-${version}`;
const PRECACHE_ASSETS = [...build, ...files];

sw.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open(CACHE_NAME)
			.then((cache) => cache.addAll(PRECACHE_ASSETS))
			.then(() => sw.skipWaiting()),
	);
});

sw.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
			)
			.then(() => sw.clients.claim()),
	);
});

sw.addEventListener("fetch", (event) => {
	if (event.request.method !== "GET") return;
	const url = new URL(event.request.url);
	if (url.origin !== sw.location.origin || url.pathname.startsWith("/api/")) return;

	if (PRECACHE_ASSETS.includes(url.pathname)) {
		event.respondWith(caches.match(event.request).then((cached) => cached ?? fetch(event.request)));
		return;
	}

	event.respondWith(
		fetch(event.request).catch(async () => {
			const cached = await caches.match(event.request);
			return cached ?? new Response("Offline", { status: 503 });
		}),
	);
});
