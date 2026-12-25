import {
	PASSWORD_HASH_ITERATIONS,
	PASSWORD_LEGACY_ITERATIONS,
	PASSWORD_MAX_LENGTH,
	PASSWORD_SALT_LENGTH_BYTES,
} from "#lib/constants/auth.ts";
import { constantTimeEqualBytes } from "#lib/server/timing-safe.ts";

const MIN_PBKDF2_ITERATIONS = 100000;
const MAX_PBKDF2_ITERATIONS = 1000000;
const HEX_PATTERN = /^[0-9a-f]+$/i;

function bytesToHex(bytes: Uint8Array): string {
	return Array.from(bytes)
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}

function hexToBytes(hex: string): Uint8Array | null {
	if (!hex || hex.length % 2 !== 0 || !HEX_PATTERN.test(hex)) {
		return null;
	}
	const bytes = new Uint8Array(hex.length / 2);
	for (let i = 0; i < bytes.length; i++) {
		bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	}
	return bytes;
}

async function derivePbkdf2Hash(
	password: string,
	salt: Uint8Array,
	iterations: number,
): Promise<Uint8Array> {
	const keyMaterial = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(password),
		"PBKDF2",
		false,
		["deriveBits"],
	);

	const saltCopy = new Uint8Array(salt);
	const derivedKey = await crypto.subtle.deriveBits(
		{
			name: "PBKDF2",
			salt: saltCopy,
			iterations,
			hash: "SHA-256",
		},
		keyMaterial,
		256,
	);

	return new Uint8Array(derivedKey);
}

function parseStoredHash(
	storedHash: string,
): { iterations: number; salt: Uint8Array; hash: Uint8Array } | null {
	const parts = storedHash.split(":");
	let iterations = PASSWORD_LEGACY_ITERATIONS;
	let saltHex = "";
	let hashHex = "";

	if (parts.length === 3) {
		const parsedIterations = Number.parseInt(parts[0], 10);
		if (
			!Number.isInteger(parsedIterations) ||
			parsedIterations < MIN_PBKDF2_ITERATIONS ||
			parsedIterations > MAX_PBKDF2_ITERATIONS
		) {
			return null;
		}
		iterations = parsedIterations;
		saltHex = parts[1];
		hashHex = parts[2];
	} else if (parts.length === 2) {
		saltHex = parts[0];
		hashHex = parts[1];
	} else {
		return null;
	}

	const salt = hexToBytes(saltHex);
	const hash = hexToBytes(hashHex);
	if (!salt || !hash || hash.byteLength !== 32) {
		return null;
	}

	return { iterations, salt, hash };
}

export async function hashPassword(password: string): Promise<string> {
	if (password.length > PASSWORD_MAX_LENGTH) {
		throw new Error(`Password cannot exceed ${PASSWORD_MAX_LENGTH} characters`);
	}

	const salt = crypto.getRandomValues(new Uint8Array(PASSWORD_SALT_LENGTH_BYTES));
	const derived = await derivePbkdf2Hash(password, salt, PASSWORD_HASH_ITERATIONS);

	return `${PASSWORD_HASH_ITERATIONS}:${bytesToHex(salt)}:${bytesToHex(derived)}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
	if (password.length > PASSWORD_MAX_LENGTH) {
		return false;
	}

	try {
		const parsed = parseStoredHash(storedHash);
		if (!parsed) return false;

		const derived = await derivePbkdf2Hash(password, parsed.salt, parsed.iterations);
		return constantTimeEqualBytes(derived, parsed.hash);
	} catch {
		return false;
	}
}
