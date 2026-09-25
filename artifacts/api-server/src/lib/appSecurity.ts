import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import type { Request, Response, NextFunction } from "express";

const sessionSecret = process.env.SESSION_SECRET;
const loginPassword = process.env.KASSENBUCH_LOGIN_PASSWORD;

// Fail closed: the app must never serve financial data without both secrets.
if (!sessionSecret || !loginPassword) {
  throw new Error("SESSION_SECRET und KASSENBUCH_LOGIN_PASSWORD müssen als Replit Secrets gesetzt sein.");
}

const passwordHash = scryptSync(loginPassword, "kassenbuch-password-v1", 32);
const sessionKey = Buffer.from(
  hkdfSync("sha256", sessionSecret, passwordHash, "kassenbuch-session-v1", 32),
);
const encryptionKey = Buffer.from(
  hkdfSync("sha256", sessionSecret, "kassenbuch-storage-v1", "dropbox-credentials-v1", 32),
);
const sessionCookie = "kassenbuch_session";
const sessionDuration = 12 * 60 * 60 * 1000;

export function verifyPassword(input: string): boolean {
  if (input.length > 1024) return false;
  const candidate = scryptSync(input, "kassenbuch-password-v1", 32);
  return timingSafeEqual(candidate, passwordHash);
}

export function signValue(value: string, purpose: string): string {
  const signature = createHmac("sha256", sessionKey)
    .update(`${purpose}:${value}`)
    .digest("base64url");
  return `${value}.${signature}`;
}

export function verifySignedValue(signed: string | undefined, purpose: string): string | null {
  if (!signed) return null;
  const dot = signed.lastIndexOf(".");
  if (dot < 1) return null;
  const value = signed.slice(0, dot);
  const signature = signed.slice(dot + 1);
  const expected = createHmac("sha256", sessionKey)
    .update(`${purpose}:${value}`)
    .digest("base64url");
  if (signature.length !== expected.length ||
      !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  return value;
}

function isSecure(req: Request): boolean {
  return process.env.NODE_ENV === "production" || req.secure;
}

export function startSession(req: Request, res: Response): void {
  const value = `${Date.now()}-${randomBytes(16).toString("hex")}`;
  res.cookie(sessionCookie, signValue(value, "login"), {
    httpOnly: true,
    secure: isSecure(req),
    sameSite: "lax",
    path: "/",
    maxAge: sessionDuration,
  });
}

export function endSession(req: Request, res: Response): void {
  res.clearCookie(sessionCookie, {
    httpOnly: true,
    secure: isSecure(req),
    sameSite: "lax",
    path: "/",
  });
}

export function hasSession(req: Request): boolean {
  const value = verifySignedValue(req.cookies?.[sessionCookie], "login");
  if (!value) return false;
  const issuedAt = Number(value.split("-")[0]);
  return Number.isFinite(issuedAt) && issuedAt <= Date.now() &&
    Date.now() - issuedAt < sessionDuration;
}

export function requireLogin(req: Request, res: Response, next: NextFunction): void {
  // A Lax session cookie is sent on Dropbox's top-level OAuth redirect too;
  // the callback must have both an active login and its own signed state.
  const publicPaths = new Set([
    "/auth/status", "/auth/login", "/auth/logout", "/healthz",
  ]);
  if (publicPaths.has(req.path) || hasSession(req)) {
    next();
    return;
  }
  res.status(401).json({ error: "Bitte zuerst anmelden." });
}

export function requireSameOriginForWrites(req: Request, res: Response, next: NextFunction): void {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    next();
    return;
  }
  const expectedOrigin = new URL(`${req.protocol}://${req.get("host")}`).origin;
  const origin = req.get("origin");
  const referer = req.get("referer");
  const fetchSite = req.get("sec-fetch-site");
  let refererOrigin: string | null = null;
  if (referer) {
    try { refererOrigin = new URL(referer).origin; } catch { refererOrigin = "invalid"; }
  }
  if (fetchSite === "cross-site" || fetchSite === "same-site" ||
      (origin && origin !== expectedOrigin) ||
      (referer && refererOrigin !== expectedOrigin) ||
      (!origin && !referer && fetchSite !== "same-origin")) {
    res.status(403).json({ error: "Anfrage von einer fremden Webseite abgewiesen." });
    return;
  }
  next();
}

export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url")].join(".");
}

export function decryptSecret(value: string): string {
  const [version, iv, tag, ciphertext] = value.split(".");
  if (version !== "v1" || !iv || !tag || !ciphertext) {
    throw new Error("Gespeicherte Dropbox-Zugangsdaten haben ein ungültiges Format.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}