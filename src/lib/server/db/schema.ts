import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
	id: text("id").primaryKey(),
	email: text("email").notNull().unique(),
	username: text("username").notNull(),
	passwordHash: text("password_hash").notNull(),
	userType: integer("user_type").notNull().default(2),
	isEmailVerified: integer("is_email_verified", { mode: "boolean" }).notNull().default(true),
	avatarUrl: text("avatar_url").notNull(),
	createdAt: integer("created_at").notNull(),
});

export const clubs = sqliteTable("clubs", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	cadence: text("cadence").notNull(),
	inviteCode: text("invite_code").notNull().unique(),
	advancedReviews: integer("advanced_reviews", { mode: "boolean" }).notNull().default(false),
	requireApproval: integer("require_approval", { mode: "boolean" }).notNull().default(false),
	calendarToken: text("calendar_token"),
	publicSlug: text("public_slug"),
	isPublicShowcase: integer("is_public_showcase", { mode: "boolean" }).notNull().default(false),
	createdBy: text("created_by")
		.notNull()
		.references(() => users.id, { onDelete: "cascade" }),
	createdAt: integer("created_at").notNull(),
});

export const clubMembers = sqliteTable(
	"club_members",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		role: text("role").notNull().default("member"),
		currentPage: integer("current_page").notNull().default(0),
		joinedAt: integer("joined_at").notNull(),
	},
	(table) => [
		uniqueIndex("club_members_club_user_unique").on(table.clubId, table.userId),
		index("club_members_club_idx").on(table.clubId),
	],
);

export const clubJoinRequests = sqliteTable(
	"club_join_requests",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		message: text("message"),
		status: text("status").notNull().default("pending"),
		reviewedBy: text("reviewed_by"),
		createdAt: integer("created_at").notNull(),
		reviewedAt: integer("reviewed_at"),
	},
	(table) => [
		uniqueIndex("club_join_requests_club_user_unique").on(table.clubId, table.userId),
		index("club_join_requests_club_status_idx").on(table.clubId, table.status),
	],
);

export const readingCycles = sqliteTable(
	"reading_cycles",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		bookId: text("book_id").notNull(),
		bookTitle: text("book_title").notNull(),
		bookAuthors: text("book_authors").notNull(),
		bookDescription: text("book_description"),
		bookPageCount: integer("book_page_count").notNull(),
		bookCoverUrl: text("book_cover_url"),
		bookInfoUrl: text("book_info_url"),
		bookBuyUrl: text("book_buy_url"),
		bookSourceProvider: text("book_source_provider"),
		startDate: integer("start_date").notNull(),
		endDate: integer("end_date").notNull(),
		cadence: text("cadence").notNull(),
		status: text("status").notNull().default("active"),
		pdfKey: text("pdf_key"),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [index("reading_cycles_club_status_idx").on(table.clubId, table.status)],
);

export const discussions = sqliteTable(
	"discussions",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		cycleId: text("cycle_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		username: text("username").notNull(),
		avatarUrl: text("avatar_url").notNull(),
		content: text("content").notNull(),
		pageReference: integer("page_reference").notNull().default(0),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [index("discussions_club_cycle_idx").on(table.clubId, table.cycleId)],
);

export const reviews = sqliteTable(
	"reviews",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		cycleId: text("cycle_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		username: text("username").notNull(),
		avatarUrl: text("avatar_url").notNull(),
		rating: real("rating").notNull(),
		criteria: text("criteria"),
		comment: text("comment"),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [
		uniqueIndex("reviews_club_cycle_user_unique").on(table.clubId, table.cycleId, table.userId),
		index("reviews_club_cycle_idx").on(table.clubId, table.cycleId),
	],
);

export const selectionNominations = sqliteTable(
	"selection_nominations",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		bookData: text("book_data").notNull(),
		colorIndex: integer("color_index").notNull().default(0),
		nominatedBy: text("nominated_by")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [index("selection_nominations_club_idx").on(table.clubId)],
);

export const selectionPolls = sqliteTable(
	"selection_polls",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		mode: text("mode").notNull().default("poll"),
		status: text("status").notNull().default("active"),
		expiresAt: integer("expires_at").notNull(),
		winnerCandidateId: text("winner_candidate_id"),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [index("selection_polls_club_status_idx").on(table.clubId, table.status)],
);

export const pollVotes = sqliteTable(
	"poll_votes",
	{
		id: text("id").primaryKey(),
		pollId: text("poll_id")
			.notNull()
			.references(() => selectionPolls.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		candidateId: text("candidate_id").notNull(),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [uniqueIndex("poll_votes_poll_user_unique").on(table.pollId, table.userId)],
);

export const rankedBallots = sqliteTable(
	"ranked_ballots",
	{
		id: text("id").primaryKey(),
		pollId: text("poll_id")
			.notNull()
			.references(() => selectionPolls.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		rankings: text("rankings").notNull(),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [uniqueIndex("ranked_ballots_poll_user_unique").on(table.pollId, table.userId)],
);

export const cycleCheckpoints = sqliteTable(
	"cycle_checkpoints",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		cycleId: text("cycle_id")
			.notNull()
			.references(() => readingCycles.id, { onDelete: "cascade" }),
		title: text("title").notNull(),
		targetPage: integer("target_page").notNull(),
		dueDate: integer("due_date").notNull(),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [index("cycle_checkpoints_club_cycle_idx").on(table.clubId, table.cycleId)],
);

export const cycleWikiEntries = sqliteTable(
	"cycle_wiki_entries",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		cycleId: text("cycle_id")
			.notNull()
			.references(() => readingCycles.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		username: text("username").notNull(),
		category: text("category").notNull(),
		title: text("title").notNull(),
		content: text("content").notNull(),
		pageReference: integer("page_reference").notNull().default(0),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [index("cycle_wiki_entries_club_cycle_idx").on(table.clubId, table.cycleId)],
);

export const clubWebhooks = sqliteTable(
	"club_webhooks",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		provider: text("provider").notNull(),
		url: text("url").notNull(),
		enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
		createdBy: text("created_by")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [index("club_webhooks_club_idx").on(table.clubId)],
);

export const readingHighlights = sqliteTable(
	"reading_highlights",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		cycleId: text("cycle_id")
			.notNull()
			.references(() => readingCycles.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		username: text("username").notNull(),
		avatarUrl: text("avatar_url").notNull(),
		pageNumber: integer("page_number").notNull(),
		quote: text("quote").notNull(),
		note: text("note"),
		color: text("color").notNull().default("yellow"),
		reactionsJson: text("reactions_json").notNull().default("{}"),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [
		index("reading_highlights_club_cycle_page_idx").on(
			table.clubId,
			table.cycleId,
			table.pageNumber,
		),
	],
);

export const readingSprints = sqliteTable(
	"reading_sprints",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		cycleId: text("cycle_id").references(() => readingCycles.id, { onDelete: "set null" }),
		hostUserId: text("host_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		hostUsername: text("host_username").notNull(),
		durationMinutes: integer("duration_minutes").notNull(),
		startedAt: integer("started_at").notNull(),
		endsAt: integer("ends_at").notNull(),
		status: text("status").notNull().default("active"),
	},
	(table) => [index("reading_sprints_club_status_idx").on(table.clubId, table.status)],
);

export const sprintParticipants = sqliteTable(
	"sprint_participants",
	{
		id: text("id").primaryKey(),
		sprintId: text("sprint_id")
			.notNull()
			.references(() => readingSprints.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		username: text("username").notNull(),
		avatarUrl: text("avatar_url").notNull(),
		startPage: integer("start_page").notNull().default(0),
		currentPage: integer("current_page").notNull().default(0),
		joinedAt: integer("joined_at").notNull(),
		updatedAt: integer("updated_at").notNull(),
	},
	(table) => [
		uniqueIndex("sprint_participants_sprint_user_unique").on(table.sprintId, table.userId),
	],
);

export const clubNightSessions = sqliteTable(
	"club_night_sessions",
	{
		id: text("id").primaryKey(),
		clubId: text("club_id")
			.notNull()
			.references(() => clubs.id, { onDelete: "cascade" }),
		cycleId: text("cycle_id").references(() => readingCycles.id, { onDelete: "set null" }),
		hostUserId: text("host_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		status: text("status").notNull().default("collecting"),
		revealAt: integer("reveal_at"),
		reactionsJson: text("reactions_json").notNull().default("{}"),
		createdAt: integer("created_at").notNull(),
		updatedAt: integer("updated_at").notNull(),
	},
	(table) => [index("club_night_sessions_club_idx").on(table.clubId)],
);

export const clubNightBallots = sqliteTable(
	"club_night_ballots",
	{
		id: text("id").primaryKey(),
		sessionId: text("session_id")
			.notNull()
			.references(() => clubNightSessions.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		username: text("username").notNull(),
		avatarUrl: text("avatar_url").notNull(),
		rating: integer("rating").notNull(),
		criteriaJson: text("criteria_json").notNull().default("{}"),
		hotTake: text("hot_take"),
		lockedAt: integer("locked_at").notNull(),
	},
	(table) => [
		uniqueIndex("club_night_ballots_session_user_unique").on(table.sessionId, table.userId),
	],
);

export const clubNightQueue = sqliteTable(
	"club_night_queue",
	{
		id: text("id").primaryKey(),
		sessionId: text("session_id")
			.notNull()
			.references(() => clubNightSessions.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		username: text("username").notNull(),
		avatarUrl: text("avatar_url").notNull(),
		topic: text("topic"),
		status: text("status").notNull().default("waiting"),
		createdAt: integer("created_at").notNull(),
	},
	(table) => [index("club_night_queue_session_idx").on(table.sessionId)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Club = typeof clubs.$inferSelect;
export type NewClub = typeof clubs.$inferInsert;
export type ClubMember = typeof clubMembers.$inferSelect;
export type NewClubMember = typeof clubMembers.$inferInsert;
export type ClubJoinRequestRecord = typeof clubJoinRequests.$inferSelect;
export type NewClubJoinRequest = typeof clubJoinRequests.$inferInsert;
export type ReadingCycleRecord = typeof readingCycles.$inferSelect;
export type NewReadingCycle = typeof readingCycles.$inferInsert;
export type DiscussionRecord = typeof discussions.$inferSelect;
export type NewDiscussion = typeof discussions.$inferInsert;
export type ReviewRecord = typeof reviews.$inferSelect;
export type NewReview = typeof reviews.$inferInsert;
export type SelectionNominationRecord = typeof selectionNominations.$inferSelect;
export type NewSelectionNomination = typeof selectionNominations.$inferInsert;
export type SelectionPollRecord = typeof selectionPolls.$inferSelect;
export type NewSelectionPoll = typeof selectionPolls.$inferInsert;
export type PollVoteRecord = typeof pollVotes.$inferSelect;
export type NewPollVote = typeof pollVotes.$inferInsert;
export type RankedBallotRecord = typeof rankedBallots.$inferSelect;
export type NewRankedBallot = typeof rankedBallots.$inferInsert;
export type CycleCheckpointRecord = typeof cycleCheckpoints.$inferSelect;
export type NewCycleCheckpoint = typeof cycleCheckpoints.$inferInsert;
export type CycleWikiEntryRecord = typeof cycleWikiEntries.$inferSelect;
export type NewCycleWikiEntry = typeof cycleWikiEntries.$inferInsert;
export type ClubWebhookRecord = typeof clubWebhooks.$inferSelect;
export type NewClubWebhook = typeof clubWebhooks.$inferInsert;
export type ReadingHighlightRecord = typeof readingHighlights.$inferSelect;
export type NewReadingHighlight = typeof readingHighlights.$inferInsert;
