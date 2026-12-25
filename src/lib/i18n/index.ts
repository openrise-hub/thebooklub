import {
	DEFAULT_LOCALE,
	LOCALE_COOKIE_MAX_AGE_SECONDS,
	LOCALE_COOKIE_NAME,
	type SupportedLocale,
} from "#lib/constants/i18n.ts";
import en from "../../../messages/en.json";
import es from "../../../messages/es.json";
import { LocaleStore, createLocaleContext, getLocaleContext } from "./state.svelte";

export type MessageKey = Exclude<keyof typeof en, "$schema">;

export const catalogs: Record<SupportedLocale, Record<string, string>> = {
	en: en as Record<string, string>,
	es: es as Record<string, string>,
};

let standaloneLocale: SupportedLocale = DEFAULT_LOCALE;

export function getLocale(): SupportedLocale {
	return getLocaleContext()?.current ?? standaloneLocale;
}

export function setLocale(locale: SupportedLocale): void {
	const store = getLocaleContext();
	if (store) {
		store.set(locale);
		return;
	}
	standaloneLocale = locale;
	if (typeof document !== "undefined") {
		document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
		document.documentElement.setAttribute("lang", locale);
	}
}

export function translate(
	key: MessageKey,
	params?: Record<string, string | number>,
	locale: SupportedLocale = DEFAULT_LOCALE,
): string {
	const catalog = catalogs[locale] || catalogs[DEFAULT_LOCALE];
	let message = catalog[key] || catalogs[DEFAULT_LOCALE][key] || key;

	if (params) {
		for (const [paramKey, paramValue] of Object.entries(params)) {
			message = message.replaceAll(`{${paramKey}}`, String(paramValue));
		}
	}

	return message;
}

export function t(
	key: MessageKey,
	params?: Record<string, string | number>,
	locale?: SupportedLocale,
): string {
	return translate(key, params, locale ?? getLocale());
}

export interface I18nHandle {
	readonly locale: SupportedLocale;
	setLocale: (locale: SupportedLocale) => void;
	t: (key: MessageKey, params?: Record<string, string | number>) => string;
}

export function useI18n(): I18nHandle {
	const store = getLocaleContext() ?? new LocaleStore(standaloneLocale);
	return {
		get locale() {
			return store.current;
		},
		setLocale(locale: SupportedLocale) {
			store.set(locale);
		},
		t(key: MessageKey, params?: Record<string, string | number>) {
			return translate(key, params, store.current);
		},
	};
}

export { LocaleStore, createLocaleContext, getLocaleContext };
