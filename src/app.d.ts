declare global {
	namespace App {
		interface Locals {
			user: import("#lib/server/auth.ts").UserSession | null;
			env: import("#lib/server/env.ts").ServerEnv;
			locale: import("#lib/constants/i18n.ts").SupportedLocale;
		}
		interface PageData {
			user?: import("#lib/server/auth.ts").UserSession | null;
			locale?: import("#lib/constants/i18n.ts").SupportedLocale;
		}
	}
}

export {};
