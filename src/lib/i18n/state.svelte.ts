import {
	DEFAULT_LOCALE,
	LOCALE_COOKIE_MAX_AGE_SECONDS,
	LOCALE_COOKIE_NAME,
	type SupportedLocale,
} from "#lib/constants/i18n.ts";
import { getContext, hasContext, setContext } from "svelte";

const LOCALE_CONTEXT_KEY = Symbol("thebooklub-locale");

export class LocaleStore {
	current = $state<SupportedLocale>(DEFAULT_LOCALE);

	constructor(initialLocale: SupportedLocale = DEFAULT_LOCALE) {
		this.current = initialLocale;
	}

	set(locale: SupportedLocale): void {
		this.current = locale;
		if (typeof document !== "undefined") {
			document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
			document.documentElement.setAttribute("lang", locale);
		}
	}
}

export function createLocaleContext(initialLocale: SupportedLocale = DEFAULT_LOCALE): LocaleStore {
	const store = new LocaleStore(initialLocale);
	setContext(LOCALE_CONTEXT_KEY, store);
	return store;
}

export function getLocaleContext(): LocaleStore | null {
	try {
		if (hasContext(LOCALE_CONTEXT_KEY)) {
			return getContext<LocaleStore>(LOCALE_CONTEXT_KEY);
		}
	} catch {
		return null;
	}
	return null;
}
