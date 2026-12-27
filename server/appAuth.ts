import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import type { Request } from "express";
import { getDb } from "./db";
import { appUsers, sessions } from "../drizzle/schema";

export type AppUser = typeof appUsers.$inferSelect;
const COOKIE = "medimate_session";
export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pw, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
export function verifyPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const h = crypto.scryptSync(pw, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(h));
}
export const tokenHash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");
export async function createSession(userId: number) {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const token = crypto.randomBytes(32).toString("hex");
  const exp = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
  await db.insert(sessions).values({ tokenHash: tokenHash(token), userId, expiresAt: exp });
  return token;
}
export async function getAppUser(req: Request): Promise<AppUser | null> {
  try {
    const cookie = req.headers.cookie || "";
    let token: string | null = null;
    const m = cookie.match(new RegExp(`${COOKIE}=([^;]+)`));
    if (m) token = decodeURIComponent(m[1]);
    const auth = req.headers.authorization || "";
    if (!token && auth.startsWith("Bearer ")) token = auth.slice(7);
    if (!token) return null;
    const db = await getDb(); if (!db) return null;
    const rows = await db.select().from(sessions).where(eq(sessions.tokenHash, tokenHash(token))).limit(1);
    const s = rows[0]; if (!s || s.expiresAt < new Date()) return null;
    const u = await db.select().from(appUsers).where(eq(appUsers.id, s.userId)).limit(1);
    return u[0] ?? null;
  } catch { return null; }
}
export { COOKIE };
