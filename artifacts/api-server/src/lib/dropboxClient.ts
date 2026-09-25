import type { Request } from "express";
import { db, einstellungenTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { decryptSecret, encryptSecret } from "./appSecurity";

const keys = {
  appKey: "dropbox_app_key_encrypted",
  appSecret: "dropbox_app_secret_encrypted",
  accessToken: "dropbox_access_token_encrypted",
  refreshToken: "dropbox_refresh_token_encrypted",
  expiresAt: "dropbox_expires_at",
  name: "dropbox_account_name",
  email: "dropbox_account_email",
} as const;

type Saved = Record<string, string>;

export async function getDropboxSettings(): Promise<Saved> {
  const rows = await db.select().from(einstellungenTable);
  return Object.fromEntries(rows.map((row) => [row.schluessel, row.wert]));
}

async function saveSetting(key: string, value: string): Promise<void> {
  await db.insert(einstellungenTable)
    .values({ schluessel: key, wert: value })
    .onConflictDoUpdate({ target: einstellungenTable.schluessel, set: { wert: value } });
}

async function clearConnection(): Promise<void> {
  await db.delete(einstellungenTable).where(inArray(einstellungenTable.schluessel, [
    keys.accessToken, keys.refreshToken, keys.expiresAt, keys.name, keys.email,
  ]));
}

export function getDropboxRedirectUri(req: Request): string {
  // The browser and the API share the same origin through the app proxy.
  return `${req.protocol}://${req.get("host")}/api/dropbox/oauth/callback`;
}

export function publicDropboxConfig(req: Request, saved: Saved) {
  return {
    appKeyConfigured: Boolean(saved[keys.appKey]),
    appSecretConfigured: Boolean(saved[keys.appSecret]),
    connected: Boolean(saved[keys.refreshToken]),
    redirectUri: getDropboxRedirectUri(req),
    name: saved[keys.name] ?? null,
    email: saved[keys.email] ?? null,
  };
}

export async function saveDropboxCredentials(appKey?: string, appSecret?: string): Promise<void> {
  if (!appKey && !appSecret) return;
  if (appKey) await saveSetting(keys.appKey, encryptSecret(appKey));
  if (appSecret) await saveSetting(keys.appSecret, encryptSecret(appSecret));
  // Tokens from the previous Dropbox app must not remain usable after a change.
  await clearConnection();
}

export function getDropboxApp(saved: Saved): { appKey: string; appSecret: string } | null {
  const key = saved[keys.appKey];
  const secret = saved[keys.appSecret];
  if (!key || !secret) return null;
  return { appKey: decryptSecret(key), appSecret: decryptSecret(secret) };
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
};

async function requestToken(params: URLSearchParams): Promise<TokenResponse> {
  const response = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });
  if (!response.ok) throw new Error("Dropbox hat die Freigabe abgelehnt. App Key, App Secret und Berechtigungen prüfen.");
  const data = await response.json() as TokenResponse;
  if (!data.access_token || !Number.isFinite(data.expires_in)) {
    throw new Error("Dropbox hat keinen gültigen Zugriffsschlüssel zurückgegeben.");
  }
  return data;
}

async function saveTokens(data: TokenResponse, refreshToken: string): Promise<void> {
  await saveSetting(keys.accessToken, encryptSecret(data.access_token));
  await saveSetting(keys.refreshToken, encryptSecret(refreshToken));
  await saveSetting(keys.expiresAt, String(Date.now() + data.expires_in * 1000));
}

export async function connectDropbox(req: Request, code: string): Promise<void> {
  const saved = await getDropboxSettings();
  const app = getDropboxApp(saved);
  if (!app) throw new Error("Dropbox App Key und App Secret fehlen.");
  const params = new URLSearchParams({
    code,
    grant_type: "authorization_code",
    client_id: app.appKey,
    client_secret: app.appSecret,
    redirect_uri: getDropboxRedirectUri(req),
  });
  const token = await requestToken(params);
  if (!token.refresh_token) throw new Error("Dropbox hat keinen dauerhaften Zugriff erteilt.");
  const account = await dropboxRequest<{ name?: { display_name?: string }; email?: string }>(
    "/2/users/get_current_account", null, token.access_token,
  );
  await saveTokens(token, token.refresh_token);
  await saveSetting(keys.name, account.name?.display_name ?? "");
  await saveSetting(keys.email, account.email ?? "");
}

export async function getDropboxAccessToken(): Promise<string> {
  const saved = await getDropboxSettings();
  const app = getDropboxApp(saved);
  const refreshToken = saved[keys.refreshToken];
  if (!app || !refreshToken) throw new Error("Dropbox ist noch nicht über die Freigabe verbunden.");

  const expiresAt = Number(saved[keys.expiresAt] ?? "0");
  if (saved[keys.accessToken] && expiresAt > Date.now() + 60_000) {
    return decryptSecret(saved[keys.accessToken]);
  }

  const params = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: decryptSecret(refreshToken),
    client_id: app.appKey,
    client_secret: app.appSecret,
  });
  const token = await requestToken(params);
  await saveTokens(token, decryptSecret(refreshToken));
  return token.access_token;
}

export async function dropboxRequest<T>(
  endpoint: string, body?: object | null, providedToken?: string,
): Promise<T> {
  const token = providedToken ?? await getDropboxAccessToken();
  const response = await fetch(`https://api.dropboxapi.com${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body == null ? {} : { "Content-Type": "application/json" }),
    },
    body: body == null ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Dropbox-Anfrage fehlgeschlagen (HTTP ${response.status}). Berechtigungen und Ordner prüfen.`);
  }
  return await response.json() as T;
}