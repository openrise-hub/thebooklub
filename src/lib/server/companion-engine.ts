import type { ServerEnv } from "./env";

export type CompanionMode = "recap" | "prompts" | "recommend";

export interface CompanionRecommendation {
	title: string;
	authors: string[];
	pageCount: number;
	reason: string;
}

export interface CompanionContext {
	clubName: string;
	bookTitle: string;
	bookAuthors: string[];
	bookDescription: string;
	memberPage: number;
	totalPages: number;
	safeDiscussions: Array<{ username: string; page: number; content: string }>;
	safeHighlights: Array<{ username: string; page: number; quote: string; note: string | null }>;
	safeWikiEntries: Array<{ title: string; category: string; page: number; content: string }>;
	pastFavorites: Array<{ title: string; authors: string[]; averageRating: number }>;
	dominantAxis: string | null;
}

export interface CompanionResult {
	mode: CompanionMode;
	provider: "gemini" | "local";
	safeMaxPage: number;
	headline: string;
	summary: string;
	bullets: string[];
	recommendations: CompanionRecommendation[];
}

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

const CURATED_CATALOG: Array<CompanionRecommendation & { axis: string }> = [
	{
		title: "Piranesi",
		authors: ["Susanna Clarke"],
		pageCount: 272,
		axis: "writing",
		reason: "Atmospheric mystery with lyrical prose and endless club discussion potential.",
	},
	{
		title: "Project Hail Mary",
		authors: ["Andy Weir"],
		pageCount: 496,
		axis: "pacing",
		reason:
			"Propulsive page-turner with high-stakes problem solving and huge crowd-pleaser energy.",
	},
	{
		title: "Pachinko",
		authors: ["Min Jin Lee"],
		pageCount: 490,
		axis: "emotion",
		reason:
			"Sweeping multigenerational saga rich with unforgettable characters and emotional weight.",
	},
	{
		title: "The Seven Husbands of Evelyn Hugo",
		authors: ["Taylor Jenkins Reid"],
		pageCount: 400,
		axis: "characters",
		reason: "Magnetic character study packed with secrets and debates over ambition.",
	},
	{
		title: "Dark Matter",
		authors: ["Blake Crouch"],
		pageCount: 352,
		axis: "plot",
		reason: "Twist-heavy thriller that keeps every reader racing to the next checkpoint.",
	},
	{
		title: "Station Eleven",
		authors: ["Emily St. John Mandel"],
		pageCount: 352,
		axis: "writing",
		reason: "Interlocking timelines and hopeful storytelling tailored for thoughtful club nights.",
	},
];

function buildLocalRecap(ctx: CompanionContext): CompanionResult {
	const percent = ctx.totalPages > 0 ? Math.round((ctx.memberPage / ctx.totalPages) * 100) : 0;
	const bullets: string[] = [];

	for (const entry of ctx.safeWikiEntries.slice(0, 3)) {
		bullets.push(
			`[${entry.category}] ${entry.title} (p. ${entry.page}): ${entry.content.slice(0, 140)}`,
		);
	}
	for (const hl of ctx.safeHighlights.slice(0, 3)) {
		bullets.push(`p. ${hl.page} highlight by ${hl.username}: "${hl.quote.slice(0, 120)}"`);
	}
	for (const msg of ctx.safeDiscussions.slice(0, 3)) {
		bullets.push(`p. ${msg.page} note from ${msg.username}: ${msg.content.slice(0, 130)}`);
	}

	if (bullets.length === 0) {
		bullets.push(
			`No club notes, highlights, or wiki entries are unlocked through page ${ctx.memberPage} yet.`,
			"Pin characters to the Club Wiki or add margin highlights as you read to enrich spoiler-safe recaps.",
		);
	}

	return {
		mode: "recap",
		provider: "local",
		safeMaxPage: ctx.memberPage,
		headline: `Spoiler-Safe Catch-Up through Page ${ctx.memberPage}`,
		summary: `You are ${percent}% through "${ctx.bookTitle}" (page ${ctx.memberPage} of ${ctx.totalPages}). Every detail below is strictly bounded to page ${ctx.memberPage} or earlier.`,
		bullets: bullets.slice(0, 6),
		recommendations: [],
	};
}

function buildLocalPrompts(ctx: CompanionContext): CompanionResult {
	const bullets = [
		`Through page ${ctx.memberPage} of "${ctx.bookTitle}", which character decision felt most surprising or revealing?`,
		"Which scene so far would you nominate as the defining turning point of the first half?",
		ctx.dominantAxis
			? `Your club scores highest on ${ctx.dominantAxis}. How well is "${ctx.bookTitle}" delivering on ${ctx.dominantAxis} so far?`
			: `How is the pacing of "${ctx.bookTitle}" landing compared to the club's last pick?`,
		"Without spoiling later chapters, what is your boldest prediction for how the central conflict resolves?",
	];

	if (ctx.safeHighlights.length > 0) {
		const featured = ctx.safeHighlights[0];
		bullets.unshift(
			`React to ${featured.username}'s highlight on page ${featured.page}: "${featured.quote.slice(0, 110)}" - why does this line stand out?`,
		);
	}

	return {
		mode: "prompts",
		provider: "local",
		safeMaxPage: ctx.memberPage,
		headline: `Spoiler-Safe Discussion Prompts (Up to Page ${ctx.memberPage})`,
		summary: `Tailored meeting questions for ${ctx.clubName} grounded in your reading progress and club rubric habits.`,
		bullets: bullets.slice(0, 5),
		recommendations: [],
	};
}

function buildLocalRecommendations(ctx: CompanionContext): CompanionResult {
	const existingTitles = new Set([
		ctx.bookTitle.toLowerCase(),
		...ctx.pastFavorites.map((b) => b.title.toLowerCase()),
	]);

	const filtered = CURATED_CATALOG.filter((item) => !existingTitles.has(item.title.toLowerCase()));
	const prioritized = [...filtered].sort((a, b) => {
		const aMatch = ctx.dominantAxis && a.axis === ctx.dominantAxis ? 1 : 0;
		const bMatch = ctx.dominantAxis && b.axis === ctx.dominantAxis ? 1 : 0;
		return bMatch - aMatch;
	});

	const picks = prioritized.slice(0, 3).map(({ title, authors, pageCount, reason }) => ({
		title,
		authors,
		pageCount,
		reason,
	}));

	const favLine =
		ctx.pastFavorites.length > 0
			? `Based on club favorites like "${ctx.pastFavorites[0].title}"`
			: `Curated for ${ctx.clubName}`;

	return {
		mode: "recommend",
		provider: "local",
		safeMaxPage: ctx.memberPage,
		headline: "Next-Book Matches for Your Club",
		summary: `${favLine}${ctx.dominantAxis ? ` and your club's love for ${ctx.dominantAxis}` : ""}. Nominate any pick straight into your selection queue.`,
		bullets: picks.map(
			(p) => `${p.title} by ${p.authors.join(", ")} (${p.pageCount}p): ${p.reason}`,
		),
		recommendations: picks,
	};
}

function buildLocalCompanion(mode: CompanionMode, ctx: CompanionContext): CompanionResult {
	if (mode === "recap") return buildLocalRecap(ctx);
	if (mode === "prompts") return buildLocalPrompts(ctx);
	return buildLocalRecommendations(ctx);
}

function buildGeminiPrompt(mode: CompanionMode, ctx: CompanionContext): string {
	const safeContext = JSON.stringify({
		clubName: ctx.clubName,
		bookTitle: ctx.bookTitle,
		bookAuthors: ctx.bookAuthors,
		memberPage: ctx.memberPage,
		totalPages: ctx.totalPages,
		safeDiscussions: ctx.safeDiscussions.slice(0, 10),
		safeHighlights: ctx.safeHighlights.slice(0, 10),
		safeWikiEntries: ctx.safeWikiEntries.slice(0, 10),
		pastFavorites: ctx.pastFavorites.slice(0, 5),
		dominantAxis: ctx.dominantAxis,
	});

	const instructions =
		mode === "recap"
			? `Write a spoiler-safe recap STRICTLY bounded to page ${ctx.memberPage} of ${ctx.totalPages}. NEVER reveal events after page ${ctx.memberPage}.`
			: mode === "prompts"
				? `Generate 4-5 insightful, spoiler-safe book club discussion questions strictly bounded to page ${ctx.memberPage} of ${ctx.totalPages}.`
				: "Recommend 3 next book club picks matching the club's favorites and dominant rubric axis. Fill the recommendations array with title, authors, pageCount, and reason.";

	return [
		"You are a spoiler-safe book club reading companion.",
		instructions,
		'Return ONLY valid JSON matching: {"headline": string, "summary": string, "bullets": string[], "recommendations": [{"title": string, "authors": string[], "pageCount": number, "reason": string}]}.',
		`Context JSON: ${safeContext}`,
	].join("\n");
}

async function callGeminiCompanion(
	env: ServerEnv,
	mode: CompanionMode,
	ctx: CompanionContext,
	customFetch: typeof fetch,
): Promise<CompanionResult | null> {
	const apiKey = env.GEMINI_API_KEY?.trim();
	if (!apiKey) return null;

	const model = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
	const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 12000);

	try {
		const response = await customFetch(endpoint, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"x-goog-api-key": apiKey,
			},
			body: JSON.stringify({
				contents: [{ parts: [{ text: buildGeminiPrompt(mode, ctx) }] }],
				generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
			}),
			signal: controller.signal,
		});
		if (!response.ok) return null;

		const raw = (await response.json()) as {
			candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
		};
		const text = raw.candidates?.[0]?.content?.parts?.[0]?.text;
		if (!text) return null;

		const parsed = JSON.parse(text) as {
			headline?: string;
			summary?: string;
			bullets?: unknown[];
			recommendations?: unknown[];
		};
		if (!parsed.headline || !parsed.summary) return null;

		const bullets = Array.isArray(parsed.bullets)
			? parsed.bullets.filter((b): b is string => typeof b === "string").slice(0, 6)
			: [];
		const recommendations = Array.isArray(parsed.recommendations)
			? parsed.recommendations
					.filter((r): r is CompanionRecommendation =>
						Boolean(r && typeof r === "object" && "title" in r && "reason" in r),
					)
					.slice(0, 3)
			: [];

		return {
			mode,
			provider: "gemini",
			safeMaxPage: ctx.memberPage,
			headline: parsed.headline,
			summary: parsed.summary,
			bullets,
			recommendations,
		};
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}

export async function generateCompanionResponse(
	env: ServerEnv,
	mode: CompanionMode,
	ctx: CompanionContext,
	customFetch: typeof fetch = fetch,
): Promise<CompanionResult> {
	const aiResult = await callGeminiCompanion(env, mode, ctx, customFetch);
	if (aiResult) return aiResult;
	return buildLocalCompanion(mode, ctx);
}
