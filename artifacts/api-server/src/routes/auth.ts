import { Router } from "express";
import { endSession, hasSession, startSession, verifyPassword } from "../lib/appSecurity";

const router = Router();
const attempts = new Map<string, { failures: number; until: number }>();
const windowMs = 15 * 60 * 1000;

router.get("/status", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ authenticated: hasSession(req) });
});

router.post("/login", (req, res) => {
  res.set("Cache-Control", "no-store");
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  let attempt = attempts.get(ip);
  if (!attempt || attempt.until < now) {
    attempt = { failures: 0, until: now + windowMs };
    attempts.set(ip, attempt);
  }
  if (attempt.failures >= 10) {
    res.status(429).json({ error: "Zu viele Versuche. Bitte in 15 Minuten erneut versuchen." });
    return;
  }
  if (typeof req.body?.password !== "string" || !verifyPassword(req.body.password)) {
    attempt.failures += 1;
    res.status(401).json({ error: "Passwort nicht erkannt." });
    return;
  }
  attempts.delete(ip);
  startSession(req, res);
  res.json({ authenticated: true });
});

router.post("/logout", (req, res) => {
  endSession(req, res);
  res.sendStatus(204);
});

export default router;