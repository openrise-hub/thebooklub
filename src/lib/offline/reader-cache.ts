export interface QueuedOfflineAction {
	id: string;
	endpoint: string;
	method: "POST" | "PATCH";
	body: Record<string, unknown>;
	createdAt: number;
}

const DB_NAME = "thebooklub_offline_v1";
const STORE_BOOKS = "books";
const STORE_QUEUE = "sync_queue";

function hasIndexedDb(): boolean {
	return typeof indexedDB !== "undefined";
}

function openOfflineDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, 1);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(STORE_BOOKS)) {
				db.createObjectStore(STORE_BOOKS, { keyPath: "key" });
			}
			if (!db.objectStoreNames.contains(STORE_QUEUE)) {
				db.createObjectStore(STORE_QUEUE, { keyPath: "id" });
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

export async function saveCachedBook(
	key: string,
	data: ArrayBuffer,
	mimeType: string,
): Promise<boolean> {
	if (!hasIndexedDb()) return false;
	const db = await openOfflineDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_BOOKS, "readwrite");
		tx.objectStore(STORE_BOOKS).put({ key, data, mimeType, savedAt: Date.now() });
		tx.oncomplete = () => resolve(true);
		tx.onerror = () => reject(tx.error);
	});
}

export async function getCachedBook(
	key: string,
): Promise<{ data: ArrayBuffer; mimeType: string } | null> {
	if (!hasIndexedDb()) return null;
	const db = await openOfflineDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_BOOKS, "readonly");
		const req = tx.objectStore(STORE_BOOKS).get(key);
		req.onsuccess = () => {
			const result = req.result as { data?: ArrayBuffer; mimeType?: string } | undefined;
			resolve(
				result?.data ? { data: result.data, mimeType: result.mimeType ?? "application/pdf" } : null,
			);
		};
		req.onerror = () => reject(req.error);
	});
}

export async function enqueueOfflineAction(
	endpoint: string,
	method: "POST" | "PATCH",
	body: Record<string, unknown>,
): Promise<QueuedOfflineAction | null> {
	if (!hasIndexedDb()) return null;
	const item: QueuedOfflineAction = {
		id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
		endpoint,
		method,
		body,
		createdAt: Date.now(),
	};
	const db = await openOfflineDb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(STORE_QUEUE, "readwrite");
		tx.objectStore(STORE_QUEUE).put(item);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
	return item;
}

export async function listQueuedOfflineActions(): Promise<QueuedOfflineAction[]> {
	if (!hasIndexedDb()) return [];
	const db = await openOfflineDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_QUEUE, "readonly");
		const req = tx.objectStore(STORE_QUEUE).getAll();
		req.onsuccess = () => resolve((req.result as QueuedOfflineAction[]) ?? []);
		req.onerror = () => reject(req.error);
	});
}

export async function removeQueuedOfflineAction(id: string): Promise<void> {
	if (!hasIndexedDb()) return;
	const db = await openOfflineDb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(STORE_QUEUE, "readwrite");
		tx.objectStore(STORE_QUEUE).delete(id);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

export async function flushOfflineQueue(customFetch: typeof fetch = fetch): Promise<number> {
	const items = await listQueuedOfflineActions();
	let synced = 0;

	for (const item of items) {
		try {
			const res = await customFetch(item.endpoint, {
				method: item.method,
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(item.body),
			});
			if (res.ok || (res.status >= 400 && res.status < 500)) {
				await removeQueuedOfflineAction(item.id);
				if (res.ok) synced++;
			}
		} catch {
			break;
		}
	}

	return synced;
}
