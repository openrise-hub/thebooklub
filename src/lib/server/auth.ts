import {
	AUTH_COOKIE_NAME,
	PROTECTED_ROUTE_PREFIXES,
	SESSION_CLOCK_SKEW_SECONDS,
	SESSION_MAX_AGE_SECONDS,
} from "#lib/constants/auth.ts";
import { getGravatarUrl } from "#lib/utils/gravatar.ts";
import type { RequestEvent } from "@sveltejs/kit";

export { getGravatarUrl };

export type ClubMemberRole = "admin" | "moderator" | "member";

export interface UserSession {
	id: string;
	email: string;
	username: string;
	userType: number;
	isEmailVerified: boolean;
	avatarUrl: string;
	createdAt: number;
}

const HEX_SIGNATURE_PATTERN = /^[0-9a-f]{64}$/i;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

function bytesToBase64Url(bytes: Uint8Array): string {
	let binary = "";
	for (let i = 0; i < bytes.length; i++) {
		binary += String.fromCharCode(bytes[i]);
	}
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(input: string): Uint8Array | null {
	if (!input || !BASE64URL_PATTERN.test(input)) {
		return null;
	}
	const padded = input.replace(/-/g, "+").replace(/_/g, "/");
	const padLength = (4 - (padded.length % 4)) % 4;
	const base64 = padded + "=".repeat(padLength);
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

function hexToBytes(hex: string): Uint8Array | null {
	if (!HEX_SIGNATURE_PATTERN.test(hex)) {
		return null;
	}
	const bytes = new Uint8Array(32);
	for (let i = 0; i < 32; i++) {
		bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	}
	return bytes;
}

function isValidUserSession(value: unknown): value is UserSession {
	if (!value || typeof value !== "object") {
		return false;
	}
	const candidate = value as Record<string, unknown>;
	return (
		typeof candidate.id === "string" &&
		candidate.id.length > 0 &&
		typeof candidate.email === "string" &&
		typeof candidate.username === "string" &&
		typeof candidate.userType === "number" &&
		Number.isFinite(candidate.userType) &&
		typeof candidate.isEmailVerified === "boolean" &&
		typeof candidate.avatarUrl === "string" &&
		typeof candidate.createdAt === "number" &&
		Number.isFinite(candidate.createdAt)
	);
}

async function importHmacKey(secret: string, usages: KeyUsage[]): Promise<CryptoKey> {
	return crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		usages,
	);
}

export async function createSessionToken(session: UserSession, secret: string): Promise<string> {
	if (!secret) {
		throw new Error("AUTH_SECRET is required to sign session tokens");
	}
	const payloadBytes = new TextEncoder().encode(JSON.stringify(session));
	const key = await importHmacKey(secret, ["sign"]);
	const signatureBuffer = await crypto.subtle.sign("HMAC", key, payloadBytes);
	const signatureHex = Array.from(new Uint8Array(signatureBuffer))
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");

	return `${bytesToBase64Url(payloadBytes)}.${signatureHex}`;
}

export async function verifySessionToken(
	token: string,
	secret: string,
): Promise<UserSession | null> {
	if (!token || !secret) {
		return null;
	}
	try {
		const parts = token.split(".");
		if (parts.length !== 2) return null;

		const [encodedPayload, signatureHex] = parts;
		const signatureBytes = hexToBytes(signatureHex);
		if (!signatureBytes) return null;

		const payloadBytes = base64UrlToBytes(encodedPayload);
		if (!payloadBytes) return null;

		const key = await importHmacKey(secret, ["verify"]);
		const verifyPayload = new Uint8Array(payloadBytes);
		const verifySig = new Uint8Array(signatureBytes);
		const isValid = await crypto.subtle.verify("HMAC", key, verifySig, verifyPayload);
		if (!isValid) return null;

		const payloadText = new TextDecoder("utf-8", { fatal: true }).decode(payloadBytes);
		const parsed: unknown = JSON.parse(payloadText);
		if (!isValidUserSession(parsed)) return null;

		const now = Math.floor(Date.now() / 1000);
		if (parsed.createdAt <= 0) return null;
		if (parsed.createdAt > now + SESSION_CLOCK_SKEW_SECONDS) return null;
		if (now - parsed.createdAt > SESSION_MAX_AGE_SECONDS) return null;

		return parsed;
	} catch {
		return null;
	}
}

export function extractSessionToken(event: RequestEvent): string | null {
	const cookieToken = event.cookies.get(AUTH_COOKIE_NAME);
	if (cookieToken) return cookieToken;

	const authHeader = event.request.headers.get("authorization");
	if (authHeader?.startsWith("Bearer ")) {
		return authHeader.slice(7);
	}

	return null;
}

export function isProtectedRoute(pathname: string): boolean {
	return PROTECTED_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
