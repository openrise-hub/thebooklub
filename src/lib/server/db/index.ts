import { env } from "$env/dynamic/private";
import { type Client, createClient } from "@libsql/client";
import { type LibSQLDatabase, drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

let clientInstance: Client | null = null;
let dbInstance: LibSQLDatabase<typeof schema> | null = null;
let initPromise: Promise<void> | null = null;

const INIT_DDL = `
CREATE TABLE IF NOT EXISTS users (
	id TEXT PRIMARY KEY,
	email TEXT NOT NULL UNIQUE,
	username TEXT NOT NULL,
	password_hash TEXT NOT NULL,
	user_type INTEGER NOT NULL DEFAULT 2,
	is_email_verified INTEGER NOT NULL DEFAULT 1,
	avatar_url TEXT NOT NULL,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS clubs (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	cadence TEXT NOT NULL,
	invite_code TEXT NOT NULL UNIQUE,
	advanced_reviews INTEGER NOT NULL DEFAULT 0,
	require_approval INTEGER NOT NULL DEFAULT 0,
	calendar_token TEXT,
	public_slug TEXT,
	is_public_showcase INTEGER NOT NULL DEFAULT 0,
	created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS club_members (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	role TEXT NOT NULL DEFAULT 'member',
	current_page INTEGER NOT NULL DEFAULT 0,
	joined_at INTEGER NOT NULL,
	UNIQUE(club_id, user_id)
);

CREATE TABLE IF NOT EXISTS club_join_requests (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	message TEXT,
	status TEXT NOT NULL DEFAULT 'pending',
	reviewed_by TEXT,
	created_at INTEGER NOT NULL,
	reviewed_at INTEGER,
	UNIQUE(club_id, user_id)
);

CREATE TABLE IF NOT EXISTS reading_cycles (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	book_id TEXT NOT NULL,
	book_title TEXT NOT NULL,
	book_authors TEXT NOT NULL,
	book_description TEXT,
	book_page_count INTEGER NOT NULL,
	book_cover_url TEXT,
	book_info_url TEXT,
	book_buy_url TEXT,
	book_source_provider TEXT,
	start_date INTEGER NOT NULL,
	end_date INTEGER NOT NULL,
	cadence TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'active',
	pdf_key TEXT,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS discussions (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	cycle_id TEXT NOT NULL,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	username TEXT NOT NULL,
	avatar_url TEXT NOT NULL,
	content TEXT NOT NULL,
	page_reference INTEGER NOT NULL DEFAULT 0,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	cycle_id TEXT NOT NULL,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	username TEXT NOT NULL,
	avatar_url TEXT NOT NULL,
	rating REAL NOT NULL,
	criteria TEXT,
	comment TEXT,
	created_at INTEGER NOT NULL,
	UNIQUE(club_id, cycle_id, user_id)
);

CREATE TABLE IF NOT EXISTS selection_nominations (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	book_data TEXT NOT NULL,
	color_index INTEGER NOT NULL DEFAULT 0,
	nominated_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS selection_polls (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	mode TEXT NOT NULL DEFAULT 'poll',
	status TEXT NOT NULL DEFAULT 'active',
	expires_at INTEGER NOT NULL,
	winner_candidate_id TEXT,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS poll_votes (
	id TEXT PRIMARY KEY,
	poll_id TEXT NOT NULL REFERENCES selection_polls(id) ON DELETE CASCADE,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	candidate_id TEXT NOT NULL,
	created_at INTEGER NOT NULL,
	UNIQUE(poll_id, user_id)
);

CREATE TABLE IF NOT EXISTS ranked_ballots (
	id TEXT PRIMARY KEY,
	poll_id TEXT NOT NULL REFERENCES selection_polls(id) ON DELETE CASCADE,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	rankings TEXT NOT NULL,
	created_at INTEGER NOT NULL,
	UNIQUE(poll_id, user_id)
);

CREATE TABLE IF NOT EXISTS cycle_checkpoints (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	cycle_id TEXT NOT NULL REFERENCES reading_cycles(id) ON DELETE CASCADE,
	title TEXT NOT NULL,
	target_page INTEGER NOT NULL,
	due_date INTEGER NOT NULL,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cycle_wiki_entries (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	cycle_id TEXT NOT NULL REFERENCES reading_cycles(id) ON DELETE CASCADE,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	username TEXT NOT NULL,
	category TEXT NOT NULL,
	title TEXT NOT NULL,
	content TEXT NOT NULL,
	page_reference INTEGER NOT NULL DEFAULT 0,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS club_webhooks (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	provider TEXT NOT NULL,
	url TEXT NOT NULL,
	enabled INTEGER NOT NULL DEFAULT 1,
	created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reading_highlights (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	cycle_id TEXT NOT NULL REFERENCES reading_cycles(id) ON DELETE CASCADE,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	username TEXT NOT NULL,
	avatar_url TEXT NOT NULL,
	page_number INTEGER NOT NULL,
	quote TEXT NOT NULL,
	note TEXT,
	color TEXT NOT NULL DEFAULT 'yellow',
	reactions_json TEXT NOT NULL DEFAULT '{}',
	created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reading_sprints (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	cycle_id TEXT REFERENCES reading_cycles(id) ON DELETE SET NULL,
	host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	host_username TEXT NOT NULL,
	duration_minutes INTEGER NOT NULL,
	started_at INTEGER NOT NULL,
	ends_at INTEGER NOT NULL,
	status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS sprint_participants (
	id TEXT PRIMARY KEY,
	sprint_id TEXT NOT NULL REFERENCES reading_sprints(id) ON DELETE CASCADE,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	username TEXT NOT NULL,
	avatar_url TEXT NOT NULL,
	start_page INTEGER NOT NULL DEFAULT 0,
	current_page INTEGER NOT NULL DEFAULT 0,
	joined_at INTEGER NOT NULL,
	updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS club_night_sessions (
	id TEXT PRIMARY KEY,
	club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
	cycle_id TEXT REFERENCES reading_cycles(id) ON DELETE SET NULL,
	host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	status TEXT NOT NULL DEFAULT 'collecting',
	reveal_at INTEGER,
	reactions_json TEXT NOT NULL DEFAULT '{}',
	created_at INTEGER NOT NULL,
	updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS club_night_ballots (
	id TEXT PRIMARY KEY,
	session_id TEXT NOT NULL REFERENCES club_night_sessions(id) ON DELETE CASCADE,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	username TEXT NOT NULL,
	avatar_url TEXT NOT NULL,
	rating INTEGER NOT NULL,
	criteria_json TEXT NOT NULL DEFAULT '{}',
	hot_take TEXT,
	locked_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS club_night_queue (
	id TEXT PRIMARY KEY,
	session_id TEXT NOT NULL REFERENCES club_night_sessions(id) ON DELETE CASCADE,
	user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	username TEXT NOT NULL,
	avatar_url TEXT NOT NULL,
	topic TEXT,
	status TEXT NOT NULL DEFAULT 'waiting',
	created_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS club_members_club_user_unique ON club_members(club_id, user_id);
CREATE INDEX IF NOT EXISTS club_members_club_idx ON club_members(club_id);
CREATE UNIQUE INDEX IF NOT EXISTS club_join_requests_club_user_unique ON club_join_requests(club_id, user_id);
CREATE INDEX IF NOT EXISTS club_join_requests_club_status_idx ON club_join_requests(club_id, status);
CREATE INDEX IF NOT EXISTS reading_cycles_club_status_idx ON reading_cycles(club_id, status);
CREATE INDEX IF NOT EXISTS discussions_club_cycle_idx ON discussions(club_id, cycle_id);
CREATE UNIQUE INDEX IF NOT EXISTS reviews_club_cycle_user_unique ON reviews(club_id, cycle_id, user_id);
CREATE INDEX IF NOT EXISTS reviews_club_cycle_idx ON reviews(club_id, cycle_id);
CREATE INDEX IF NOT EXISTS selection_nominations_club_idx ON selection_nominations(club_id);
CREATE INDEX IF NOT EXISTS selection_polls_club_status_idx ON selection_polls(club_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS poll_votes_poll_user_unique ON poll_votes(poll_id, user_id);
CREATE UNIQUE INDEX IF NOT EXISTS ranked_ballots_poll_user_unique ON ranked_ballots(poll_id, user_id);
CREATE INDEX IF NOT EXISTS cycle_checkpoints_club_cycle_idx ON cycle_checkpoints(club_id, cycle_id);
CREATE INDEX IF NOT EXISTS cycle_wiki_entries_club_cycle_idx ON cycle_wiki_entries(club_id, cycle_id);
CREATE INDEX IF NOT EXISTS club_webhooks_club_idx ON club_webhooks(club_id);
CREATE INDEX IF NOT EXISTS reading_highlights_club_cycle_page_idx ON reading_highlights(club_id, cycle_id, page_number);
CREATE INDEX IF NOT EXISTS reading_sprints_club_status_idx ON reading_sprints(club_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS sprint_participants_sprint_user_unique ON sprint_participants(sprint_id, user_id);
CREATE INDEX IF NOT EXISTS club_night_sessions_club_idx ON club_night_sessions(club_id);
CREATE UNIQUE INDEX IF NOT EXISTS club_night_ballots_session_user_unique ON club_night_ballots(session_id, user_id);
CREATE INDEX IF NOT EXISTS club_night_queue_session_idx ON club_night_queue(session_id);
`;

async function ensureColumn(
	client: Client,
	tableName: string,
	columnName: string,
	columnDef: string,
): Promise<void> {
	const info = await client.execute(`PRAGMA table_info(${tableName});`);
	const exists = info.rows.some((row) => String(row.name) === columnName);
	if (!exists) {
		await client.execute(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef};`);
	}
}

async function initDatabaseSchema(client: Client, dbUrl: string): Promise<void> {
	await client.execute("PRAGMA foreign_keys = ON;");
	await client.execute("PRAGMA busy_timeout = 10000;");
	if (dbUrl.startsWith("file:")) {
		await client.execute("PRAGMA journal_mode = WAL;");
	}
	await client.executeMultiple(INIT_DDL);
	await ensureColumn(client, "clubs", "require_approval", "INTEGER NOT NULL DEFAULT 0");
	await ensureColumn(client, "clubs", "calendar_token", "TEXT");
	await ensureColumn(client, "clubs", "public_slug", "TEXT");
	await ensureColumn(client, "clubs", "is_public_showcase", "INTEGER NOT NULL DEFAULT 0");
	await client.execute(
		"CREATE UNIQUE INDEX IF NOT EXISTS clubs_public_slug_unique ON clubs(public_slug);",
	);
	await ensureColumn(client, "selection_polls", "mode", "TEXT NOT NULL DEFAULT 'poll'");
}

export async function getDb(): Promise<LibSQLDatabase<typeof schema>> {
	const isTest = typeof process !== "undefined" && Boolean(process.env.VITEST);
	const dbUrl = env.DATABASE_URL || (isTest ? ":memory:" : "file:local.db");

	if (!clientInstance) {
		const authToken = env.DATABASE_AUTH_TOKEN || undefined;

		clientInstance = createClient({
			url: dbUrl,
			authToken,
		});

		dbInstance = drizzle(clientInstance, { schema });
	}

	if (!initPromise) {
		const currentClient = clientInstance;
		initPromise = initDatabaseSchema(currentClient, dbUrl).catch((err) => {
			initPromise = null;
			throw err;
		});
	}

	await initPromise;
	return dbInstance as LibSQLDatabase<typeof schema>;
}

export { schema };
