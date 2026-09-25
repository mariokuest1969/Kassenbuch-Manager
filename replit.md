# Kassenbuch

Private Buchhaltung mit Buchungen, Auswertungen und Importen aus Dropbox und SumUp.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- Required Replit Secrets: `SESSION_SECRET`, `KASSENBUCH_LOGIN_PASSWORD` — gemeinsamer Passwort-Login und Verschlüsselung der Dropbox-Verbindung

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Ohne beide Login-Secrets startet die API absichtlich nicht; es gibt keinen ungeschützten Fallback.
- Das Dropbox App Secret und die OAuth-Tokens werden vor dem Speichern mit einem aus `SESSION_SECRET` abgeleiteten Schlüssel verschlüsselt. Eine Rotation von `SESSION_SECRET` erfordert deshalb eine erneute Eingabe der Dropbox-App-Daten und Freigabe bei Dropbox.
- Die in Einstellungen angezeigte Callback-URL muss in der Dropbox-App als Redirect URI hinterlegt sein; benötigt werden `account_info.read`, `files.metadata.read` und `files.content.read`.
- Eine Änderung von `KASSENBUCH_LOGIN_PASSWORD` widerruft bestehende Sitzungen spätestens beim nächsten Neustart des API-Servers.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
