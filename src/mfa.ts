import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

/**
 * Time-based one-time passwords (RFC 6238, as used by Google/Microsoft
 * Authenticator): SHA-1, 6 digits, 30-second steps, ±1 step tolerance.
 * Secrets are stored encrypted with AES-256-GCM using APP_KEY.
 */

const STEP_SECONDS = 30;
const DIGITS = 6;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

// ---------- Base32 ----------

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    value = (value << 5) | BASE32.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

// ---------- TOTP ----------

export function generateSecret(): string {
  return base32Encode(randomBytes(20)); // 160-bit secret, RFC 4226 recommendation
}

export function hotp(secret: Buffer, counter: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", secret).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(binary % 10 ** DIGITS).padStart(DIGITS, "0");
}

export function currentStep(now = Date.now()): number {
  return Math.floor(now / 1000 / STEP_SECONDS);
}

/**
 * Verify a 6-digit code. Returns the matching time step (for replay
 * protection) or null.
 */
export function verifyTotp(base32Secret: string, code: string, now = Date.now()): number | null {
  const digits = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(digits)) return null;

  const secret = base32Decode(base32Secret);
  const step = currentStep(now);
  for (const candidate of [step - 1, step, step + 1]) {
    const expected = Buffer.from(hotp(secret, candidate));
    const given = Buffer.from(digits);
    if (expected.length === given.length && timingSafeEqual(expected, given)) return candidate;
  }
  return null;
}

export function otpauthUri(base32Secret: string, accountName: string, issuer = "Aroma Hub"): string {
  const label = encodeURIComponent(`${issuer}:${accountName}`);
  const params = new URLSearchParams({
    secret: base32Secret,
    issuer,
    algorithm: "SHA1",
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

// ---------- Secret encryption (AES-256-GCM) ----------

function encryptionKey(): Buffer {
  const raw = process.env.APP_KEY;
  if (!raw) throw new Error("Set APP_KEY (base64 of 32 random bytes)");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("APP_KEY must be base64 of exactly 32 bytes");
  return key;
}

/**
 * Encrypt a TOTP secret. The user id is bound in as additional authenticated
 * data, so a ciphertext copied onto another user's row will not decrypt.
 */
export function encryptSecret(plain: string, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(`nocturne:${userId}`));
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(stored: string, userId: string): string {
  const [version, iv, tag, data] = stored.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unrecognised MFA secret format");
  const tagBytes = Buffer.from(tag, "base64url");
  if (tagBytes.length !== 16) throw new Error("Invalid MFA secret");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"), {
    authTagLength: 16,
  });
  decipher.setAAD(Buffer.from(`nocturne:${userId}`));
  decipher.setAuthTag(tagBytes);
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

// ---------- Recovery codes ----------

/** Ten single-use recovery codes like "7KQ4-M2XD-9PRT". Returns plain + hashed. */
export function generateRecoveryCodes(count = 10): { plain: string[]; hashed: string[] } {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
  const plain = Array.from({ length: count }, () => {
    const bytes = randomBytes(12);
    const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
    return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
  });
  return { plain, hashed: plain.map(hashRecoveryCode) };
}

/** Keyed hash (HMAC with the server-side MFA key), so leaked hashes can't be brute-forced offline. */
export function hashRecoveryCode(code: string): string {
  const normalised = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return createHmac("sha256", encryptionKey()).update(`libotech-recovery:${normalised}`).digest("hex");
}

/** True when the input looks like a recovery code rather than a 6-digit TOTP code. */
export function looksLikeRecoveryCode(input: string): boolean {
  return input.replace(/[^A-Za-z0-9]/g, "").length === 12;
}
