import type { SupportedLocale } from "#lib/constants/i18n.ts";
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
	locale?: SupportedLocale;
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

const CURATED_CATALOG: Array<
	Omit<CompanionRecommendation, "reason"> & {
		axis: string;
		reasons: Record<SupportedLocale, string>;
	}
> = [
	{
		title: "Piranesi",
		authors: ["Susanna Clarke"],
		pageCount: 272,
		axis: "writing",
		reasons: {
			en: "Atmospheric mystery with lyrical prose and endless club discussion potential.",
			es: "Misterio atmosférico de prosa lírica con muchísimo juego para debatir en club.",
		},
	},
	{
		title: "Project Hail Mary",
		authors: ["Andy Weir"],
		pageCount: 496,
		axis: "pacing",
		reasons: {
			en: "Propulsive page-turner with high-stakes problem solving and huge crowd-pleaser energy.",
			es: "Lectura adictiva de ritmo veloz, ingenio científico y entusiasmo asegurado.",
		},
	},
	{
		title: "Pachinko",
		authors: ["Min Jin Lee"],
		pageCount: 490,
		axis: "emotion",
		reasons: {
			en: "Sweeping multigenerational saga rich with unforgettable characters and emotional weight.",
			es: "Saga multigeneracional inolvidable repleta de personajes profundos y carga emocional.",
		},
	},
	{
		title: "The Seven Husbands of Evelyn Hugo",
		authors: ["Taylor Jenkins Reid"],
		pageCount: 400,
		axis: "characters",
		reasons: {
			en: "Magnetic character study packed with secrets and debates over ambition.",
			es: "Retrato magnético de personaje lleno de secretos y debates sobre la ambición.",
		},
	},
	{
		title: "Dark Matter",
		authors: ["Blake Crouch"],
		pageCount: 352,
		axis: "plot",
		reasons: {
			en: "Twist-heavy thriller that keeps every reader racing to the next checkpoint.",
			es: "Thriller repleto de giros que mantiene a todo el club avanzando sin parar.",
		},
	},
	{
		title: "Station Eleven",
		authors: ["Emily St. John Mandel"],
		pageCount: 352,
		axis: "writing",
		reasons: {
			en: "Interlocking timelines and hopeful storytelling tailored for thoughtful club nights.",
			es: "Líneas temporales entrelazadas y narrativa luminosa ideal para comentar en reunión.",
		},
	},
];

const AXIS_LABELS_ES: Record<string, string> = {
	plot: "trama",
	characters: "personajes",
	pacing: "ritmo",
	writing: "escritura",
	emotion: "emoción",
};

function localizedAxis(axis: string | null, locale: SupportedLocale): string | null {
	if (!axis) return null;
	return locale === "es" ? (AXIS_LABELS_ES[axis] ?? axis) : axis;
}

function formatRecapBullets(ctx: CompanionContext, isEs: boolean): string[] {
	const bullets: string[] = [];
	for (const entry of ctx.safeWikiEntries.slice(0, 3)) {
		bullets.push(
			`[${entry.category}] ${entry.title} (p. ${entry.page}): ${entry.content.slice(0, 140)}`,
		);
	}
	for (const hl of ctx.safeHighlights.slice(0, 3)) {
		const prefix = isEs
			? `p. ${hl.page} destacado de ${hl.username}`
			: `p. ${hl.page} highlight by ${hl.username}`;
		bullets.push(`${prefix}: "${hl.quote.slice(0, 120)}"`);
	}
	for (const msg of ctx.safeDiscussions.slice(0, 3)) {
		const prefix = isEs
			? `p. ${msg.page} nota de ${msg.username}`
			: `p. ${msg.page} note from ${msg.username}`;
		bullets.push(`${prefix}: ${msg.content.slice(0, 130)}`);
	}
	return bullets;
}

function buildLocalRecap(ctx: CompanionContext): CompanionResult {
	const isEs = ctx.locale === "es";
	const percent = ctx.totalPages > 0 ? Math.round((ctx.memberPage / ctx.totalPages) * 100) : 0;
	const bullets = formatRecapBullets(ctx, isEs);

	if (bullets.length === 0) {
		bullets.push(
			isEs
				? `Aún no hay notas, destacados ni entradas del wiki desbloqueadas hasta la página ${ctx.memberPage}.`
				: `No club notes, highlights, or wiki entries are unlocked through page ${ctx.memberPage} yet.`,
			isEs
				? "Fija personajes en el Wiki o guarda notas al margen al leer para enriquecer tus resúmenes sin spoilers."
				: "Pin characters to the Club Wiki or add margin highlights as you read to enrich spoiler-safe recaps.",
		);
	}

	return {
		mode: "recap",
		provider: "local",
		safeMaxPage: ctx.memberPage,
		headline: isEs
			? `Resumen Sin Spoilers hasta la Página ${ctx.memberPage}`
			: `Spoiler-Safe Catch-Up through Page ${ctx.memberPage}`,
		summary: isEs
			? `Llevas un ${percent}% de "${ctx.bookTitle}" (página ${ctx.memberPage} de ${ctx.totalPages}). Todo lo mostrado respeta tu página ${ctx.memberPage}.`
			: `You are ${percent}% through "${ctx.bookTitle}" (page ${ctx.memberPage} of ${ctx.totalPages}). Every detail below is strictly bounded to page ${ctx.memberPage} or earlier.`,
		bullets: bullets.slice(0, 6),
		recommendations: [],
	};
}

function buildLocalPrompts(ctx: CompanionContext): CompanionResult {
	const locale = ctx.locale === "es" ? "es" : "en";
	const isEs = locale === "es";
	const axis = localizedAxis(ctx.dominantAxis, locale);

	const bullets = isEs
		? [
				`Hasta la página ${ctx.memberPage} de "${ctx.bookTitle}", ¿qué decisión de personaje te sorprendió o reveló más?`,
				"¿Qué escena hasta ahora elegirías como el punto de giro clave de esta primera parte?",
				axis
					? `Tu club puntúa más alto en ${axis}. ¿Qué tan bien está cumpliendo "${ctx.bookTitle}" en ${axis}?`
					: `¿Cómo sientes el ritmo de "${ctx.bookTitle}" frente a la lectura anterior del club?`,
				"Sin revelar capítulos futuros, ¿cuál es tu teoría más atrevida sobre cómo se resolverá el conflicto?",
			]
		: [
				`Through page ${ctx.memberPage} of "${ctx.bookTitle}", which character decision felt most surprising or revealing?`,
				"Which scene so far would you nominate as the defining turning point of the first half?",
				axis
					? `Your club scores highest on ${axis}. How well is "${ctx.bookTitle}" delivering on ${axis} so far?`
					: `How is the pacing of "${ctx.bookTitle}" landing compared to the club's last pick?`,
				"Without spoiling later chapters, what is your boldest prediction for how the central conflict resolves?",
			];

	if (ctx.safeHighlights.length > 0) {
		const featured = ctx.safeHighlights[0];
		bullets.unshift(
			isEs
				? `Reacciona al destacado de ${featured.username} en la pág. ${featured.page}: "${featured.quote.slice(0, 110)}" - ¿por qué destaca esta línea?`
				: `React to ${featured.username}'s highlight on page ${featured.page}: "${featured.quote.slice(0, 110)}" - why does this line stand out?`,
		);
	}

	return {
		mode: "prompts",
		provider: "local",
		safeMaxPage: ctx.memberPage,
		headline: isEs
			? `Preguntas de Debate Sin Spoilers (Hasta Pág. ${ctx.memberPage})`
			: `Spoiler-Safe Discussion Prompts (Up to Page ${ctx.memberPage})`,
		summary: isEs
			? `Preguntas para la reunión de ${ctx.clubName} adaptadas a tu avance y a las preferencias del club.`
			: `Tailored meeting questions for ${ctx.clubName} grounded in your reading progress and club rubric habits.`,
		bullets: bullets.slice(0, 5),
		recommendations: [],
	};
}

function buildRecommendationSummary(
	ctx: CompanionContext,
	axis: string | null,
	isEs: boolean,
): string {
	if (isEs) {
		const base =
			ctx.pastFavorites.length > 0
				? `Basado en favoritos del club como "${ctx.pastFavorites[0].title}"`
				: `Seleccionado para ${ctx.clubName}`;
		const axisClause = axis ? ` y su preferencia por ${axis}` : "";
		return `${base}${axisClause}. Nomina cualquier título directo a la lista de votación.`;
	}
	const favLine =
		ctx.pastFavorites.length > 0
			? `Based on club favorites like "${ctx.pastFavorites[0].title}"`
			: `Curated for ${ctx.clubName}`;
	const axisClause = axis ? ` and your club's love for ${axis}` : "";
	return `${favLine}${axisClause}. Nominate any pick straight into your selection queue.`;
}

function buildLocalRecommendations(ctx: CompanionContext): CompanionResult {
	const locale: SupportedLocale = ctx.locale === "es" ? "es" : "en";
	const isEs = locale === "es";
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

	const picks = prioritized.slice(0, 3).map(({ title, authors, pageCount, reasons }) => ({
		title,
		authors,
		pageCount,
		reason: reasons[locale],
	}));

	const axis = localizedAxis(ctx.dominantAxis, locale);
	const byWord = isEs ? "por" : "by";

	return {
		mode: "recommend",
		provider: "local",
		safeMaxPage: ctx.memberPage,
		headline: isEs ? "Próximos Libros Ideales para tu Club" : "Next-Book Matches for Your Club",
		summary: buildRecommendationSummary(ctx, axis, isEs),
		bullets: picks.map(
			(p) => `${p.title} ${byWord} ${p.authors.join(", ")} (${p.pageCount}p): ${p.reason}`,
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

	const languageRule =
		ctx.locale === "es"
			? "Respond in natural Spanish for all headline, summary, bullets, and reason fields."
			: "Respond in natural English for all headline, summary, bullets, and reason fields.";

	return [
		"You are a spoiler-safe book club reading companion.",
		languageRule,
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
