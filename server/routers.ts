import { TRPCError } from "@trpc/server";
import { z } from "zod";
import crypto from "node:crypto";
import { and, desc, eq, gte } from "drizzle-orm";
import { getDb } from "./db";
import { router, publicProcedure } from "./_core/trpc";
import { systemRouter } from "./_core/systemRouter";
import { invokeLLM, listLLMModels } from "./_core/llm";
import { COOKIE, createSession, getAppUser, hashPassword, tokenHash, verifyPassword } from "./appAuth";
import { appUsers, assistantMessages, careAlerts, familyInvites, familyMembers, medicationLogs, medications, prescriptions, sessions } from "../drizzle/schema";
import { getSessionCookieOptions } from "./_core/cookies";

async function db() { const d = await getDb(); if (!d) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable — check DATABASE_URL" }); return d; }
function setCookie(ctx: any, token: string) { ctx.res.cookie(COOKIE, token, { ...getSessionCookieOptions(ctx.req), maxAge: 1000*60*60*24*30 }); }
async function me(ctx: any) { return getAppUser(ctx.req); }
async function requireCaregiver(ctx: any) { const u = await me(ctx); if (!u || u.role !== "caregiver") throw new TRPCError({ code: "UNAUTHORIZED", message: "Caregiver login required" }); return u; }
async function requireSenior(ctx: any) { const u = await me(ctx); if (!u || u.role !== "senior") throw new TRPCError({ code: "UNAUTHORIZED", message: "Senior login required — join with a family code" }); return u; }
async function myMember(ctx: any) { const u = await requireSenior(ctx); const d = await db(); const r = await d.select().from(familyMembers).where(eq(familyMembers.seniorUserId, u.id)).limit(1); if (!r[0]) throw new TRPCError({ code: "NOT_FOUND", message: "No linked family profile" }); return { user: u, member: r[0] }; }
async function assertOwnMember(ctx: any, memberId: number) { const u = await requireCaregiver(ctx); const d = await db(); const r = await d.select().from(familyMembers).where(and(eq(familyMembers.id, memberId), eq(familyMembers.caregiverId, u.id))).limit(1); if (!r[0]) throw new TRPCError({ code: "FORBIDDEN", message: "Family member not in your family" }); return { user: u, member: r[0] }; }
function todayStr() { return new Date().toISOString().slice(0, 10); }
async function ensureTodayLogs(caregiverId: number, memberIds: number[]) {
  const d = await db(); const today = todayStr();
  const meds = await d.select().from(medications);
  for (const m of meds) {
    if (m.caregiverId !== caregiverId || !memberIds.includes(m.familyMemberId)) continue;
    if (m.startDate > today || (m.endDate && m.endDate < today)) continue;
    let times: string[] = []; try { times = JSON.parse(m.timesJson); } catch {}
    for (const t of times) {
      const ex = await d.select().from(medicationLogs).where(and(eq(medicationLogs.medicationId, m.id), eq(medicationLogs.scheduledDate, today), eq(medicationLogs.scheduledTime, t))).limit(1);
      if (!ex[0]) await d.insert(medicationLogs).values({ medicationId: m.id, medName: m.name, familyMemberId: m.familyMemberId, caregiverId, scheduledDate: today, scheduledTime: t, status: "awaiting" });
    }
  }
}
async function contextForCaregiver(userId: number) {
  const d = await db();
  const members = await d.select().from(familyMembers).where(eq(familyMembers.caregiverId, userId));
  await ensureTodayLogs(userId, members.map(m => m.id));
  const meds = await d.select().from(medications).where(eq(medications.caregiverId, userId));
  const logs = await d.select().from(medicationLogs).where(eq(medicationLogs.caregiverId, userId));
  const alerts = await d.select().from(careAlerts).where(eq(careAlerts.caregiverId, userId));
  return { members, meds, logs, alerts };
}
async function contextForSenior(memberId: number, caregiverId: number) {
  const d = await db();
  await ensureTodayLogs(caregiverId, [memberId]);
  const meds = await d.select().from(medications).where(and(eq(medications.caregiverId, caregiverId), eq(medications.familyMemberId, memberId)));
  const logs = await d.select().from(medicationLogs).where(and(eq(medicationLogs.caregiverId, caregiverId), eq(medicationLogs.familyMemberId, memberId)));
  return { meds, logs };
}
let cachedModel: string | null = null;
async function pickModel(): Promise<string> {
  if (cachedModel) return cachedModel;
  try { const r = await listLLMModels(); const ids = r.data.map(m => m.id); const pref = ids.find(i => /gpt-4o-mini|gpt-5-mini|gemini.*flash|Muse.*haiku/i.test(i)) || ids.find(i => /gpt|gemini/i.test(i)) || ids[0]; if (pref) { cachedModel = pref; return pref; } } catch {}
  throw new Error("AI service not configured — no model available. Set AI_API_URL / AI_API_KEY.");
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(async ({ ctx }) => { const u = await getAppUser(ctx.req); return u ? { id: u.id, name: u.name, email: u.email, role: u.role } : null; }),
    signup: publicProcedure.input(z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(6) })).mutation(async ({ ctx, input }) => {
      const d = await db(); const ex = await d.select().from(appUsers).where(eq(appUsers.email, input.email)).limit(1); if (ex[0]) throw new TRPCError({ code: "CONFLICT", message: "Email already registered — log in instead" });
      const r = await d.insert(appUsers).values({ name: input.name, email: input.email, passwordHash: hashPassword(input.password), role: "caregiver" });
      const id = Number((r as any)[0].insertId); const token = await createSession(id); setCookie(ctx, token); return { id, name: input.name, role: "caregiver" };
    }),
    login: publicProcedure.input(z.object({ email: z.string().email(), password: z.string().min(1) })).mutation(async ({ ctx, input }) => {
      const d = await db(); const r = await d.select().from(appUsers).where(eq(appUsers.email, input.email)).limit(1); const u = r[0];
      if (!u || !u.passwordHash || !verifyPassword(input.password, u.passwordHash)) throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password" });
      const token = await createSession(u.id); setCookie(ctx, token); return { id: u.id, name: u.name, role: u.role };
    }),
    logout: publicProcedure.mutation(async ({ ctx }) => {
      const d = await db(); const cookie = ctx.req.headers.cookie || ""; const m = cookie.match(new RegExp(`${COOKIE}=([^;]+)`));
      if (m) { const rows = await d.select().from(sessions).where(eq(sessions.tokenHash, tokenHash(decodeURIComponent(m[1])))).limit(1); if (rows[0]) await d.delete(sessions).where(eq(sessions.id, rows[0].id)); }
      ctx.res.clearCookie(COOKIE, getSessionCookieOptions(ctx.req)); return { success: true };
    }),
    forgot: publicProcedure.input(z.object({ email: z.string().email() })).mutation(async ({ input }) => {
      const d = await db(); const r = await d.select().from(appUsers).where(eq(appUsers.email, input.email)).limit(1);
      if (r[0]) { const code = crypto.randomBytes(4).toString("hex"); console.log(`[MEDIMATE reset code for ${input.email}] ${code}`); return { sent: true, devCode: code, message: "In production, connect an email service to send this code. Dev code shown for testing." }; }
      return { sent: true, message: "If the email exists, a reset code was sent." };
    }),
  }),
  family: router({
    list: publicProcedure.query(async ({ ctx }) => { const u = await requireCaregiver(ctx); const d = await db(); return d.select().from(familyMembers).where(eq(familyMembers.caregiverId, u.id)); }),
    add: publicProcedure.input(z.object({ name: z.string().min(1), relation: z.enum(["father", "mother", "other"]), notes: z.string().optional() })).mutation(async ({ ctx, input }) => {
      const u = await requireCaregiver(ctx); const d = await db(); const r = await d.insert(familyMembers).values({ caregiverId: u.id, name: input.name, relation: input.relation, notes: input.notes || null }); return { id: Number((r as any)[0].insertId) };
    }),
    createInvite: publicProcedure.input(z.object({ memberId: z.number() })).mutation(async ({ ctx, input }) => {
      const { user } = await assertOwnMember(ctx, input.memberId); const d = await db();
      const code = crypto.randomBytes(3).toString("hex").toUpperCase() + "-" + crypto.randomBytes(2).toString("hex").toUpperCase();
      const expiresAt = new Date(Date.now() + 1000 * 60 * 30);
      await d.insert(familyInvites).values({ caregiverId: user.id, familyMemberId: input.memberId, relation: "other", codeHash: tokenHash(code), expiresAt });
      return { code, expiresAt: expiresAt.toISOString() };
    }),
    joinPreview: publicProcedure.input(z.object({ code: z.string().min(4) })).query(async ({ input }) => {
      const d = await db(); const rows = await d.select().from(familyInvites).where(eq(familyInvites.codeHash, tokenHash(input.code.trim().toUpperCase()))).limit(1); const inv = rows[0];
      if (!inv || inv.status !== "pending" || inv.expiresAt < new Date()) throw new TRPCError({ code: "NOT_FOUND", message: "Invalid or expired code" });
      const m = inv.familyMemberId ? (await d.select().from(familyMembers).where(eq(familyMembers.id, inv.familyMemberId)).limit(1))[0] : null;
      return { memberName: m?.name ?? "Family member", relation: m?.relation ?? inv.relation };
    }),
    join: publicProcedure.input(z.object({ code: z.string().min(4), name: z.string().min(2) })).mutation(async ({ ctx, input }) => {
      const d = await db(); const rows = await d.select().from(familyInvites).where(eq(familyInvites.codeHash, tokenHash(input.code.trim().toUpperCase()))).limit(1); const inv = rows[0];
      if (!inv || inv.status !== "pending" || inv.expiresAt < new Date()) throw new TRPCError({ code: "NOT_FOUND", message: "Invalid, expired or already-used code" });
      if (!inv.familyMemberId) throw new TRPCError({ code: "BAD_REQUEST", message: "Invite has no member" });
      const r = await d.insert(appUsers).values({ name: input.name, role: "senior", passwordHash: hashPassword(crypto.randomBytes(16).toString("hex")) });
      const seniorId = Number((r as any)[0].insertId);
      await d.update(familyMembers).set({ seniorUserId: seniorId }).where(eq(familyMembers.id, inv.familyMemberId));
      await d.update(familyInvites).set({ status: "used", usedAt: new Date() }).where(eq(familyInvites.id, inv.id));
      const token = await createSession(seniorId); setCookie(ctx, token);
      const m = (await d.select().from(familyMembers).where(eq(familyMembers.id, inv.familyMemberId)).limit(1))[0];
      return { id: seniorId, name: input.name, role: "senior", memberId: m.id, memberName: m.name };
    }),
    unlink: publicProcedure.input(z.object({ memberId: z.number() })).mutation(async ({ ctx, input }) => {
      await assertOwnMember(ctx, input.memberId); const d = await db(); await d.update(familyMembers).set({ seniorUserId: null }).where(eq(familyMembers.id, input.memberId)); return { ok: true };
    }),
    remove: publicProcedure.input(z.object({ memberId: z.number() })).mutation(async ({ ctx, input }) => {
      await assertOwnMember(ctx, input.memberId); const d = await db(); await d.delete(medications).where(eq(medications.familyMemberId, input.memberId)); await d.delete(familyMembers).where(eq(familyMembers.id, input.memberId)); return { ok: true };
    }),
  }),
  meds: router({
    list: publicProcedure.query(async ({ ctx }) => { const u = await requireCaregiver(ctx); const d = await db(); return d.select().from(medications).where(eq(medications.caregiverId, u.id)); }),
    create: publicProcedure.input(z.object({ familyMemberId: z.number(), name: z.string().min(1), strength: z.string().optional(), dose: z.string().optional(), instructions: z.string().optional(), notes: z.string().optional(), imageUrl: z.string().optional(), times: z.array(z.string()).min(1), startDate: z.string(), endDate: z.string().optional() })).mutation(async ({ ctx, input }) => {
      const { user } = await assertOwnMember(ctx, input.familyMemberId); const d = await db();
      const r = await d.insert(medications).values({ caregiverId: user.id, familyMemberId: input.familyMemberId, name: input.name, strength: input.strength || null, dose: input.dose || null, instructions: input.instructions || null, notes: input.notes || null, imageUrl: input.imageUrl || null, timesJson: JSON.stringify(input.times), startDate: input.startDate, endDate: input.endDate || null });
      return { id: Number((r as any)[0].insertId) };
    }),
    update: publicProcedure.input(z.object({ id: z.number(), name: z.string().optional(), strength: z.string().optional(), dose: z.string().optional(), instructions: z.string().optional(), notes: z.string().optional(), imageUrl: z.string().optional(), times: z.array(z.string()).optional(), startDate: z.string().optional(), endDate: z.string().nullable().optional() })).mutation(async ({ ctx, input }) => {
      const u = await requireCaregiver(ctx); const d = await db(); const r = (await d.select().from(medications).where(and(eq(medications.id, input.id), eq(medications.caregiverId, u.id))).limit(1))[0]; if (!r) throw new TRPCError({ code: "NOT_FOUND", message: "Medication not found" });
      const { id, times, ...rest } = input;
      await d.update(medications).set({ ...rest, ...(times ? { timesJson: JSON.stringify(times) } : {}) }).where(eq(medications.id, id)); return { ok: true };
    }),
    remove: publicProcedure.input(z.object({ id: z.number() })).mutation(async ({ ctx, input }) => {
      const u = await requireCaregiver(ctx); const d = await db(); await d.delete(medications).where(and(eq(medications.id, input.id), eq(medications.caregiverId, u.id))); return { ok: true };
    }),
  }),
  dashboard: router({
    caregiver: publicProcedure.query(async ({ ctx }) => {
      const u = await requireCaregiver(ctx); const c = await contextForCaregiver(u.id); const today = todayStr();
      const todayLogs = c.logs.filter(l => l.scheduledDate === today);
      return { members: c.members, meds: c.meds, todayLogs, alerts: c.alerts.slice().sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()), history: c.logs.slice().sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 100) };
    }),
    senior: publicProcedure.query(async ({ ctx }) => {
      const { member } = await myMember(ctx); const c = await contextForSenior(member.id, member.caregiverId); const today = todayStr();
      return { member, meds: c.meds, todayLogs: c.logs.filter(l => l.scheduledDate === today).sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime)), history: c.logs.slice().sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 50) };
    }),
  }),
  confirm: router({
    confirm: publicProcedure.input(z.object({ logId: z.number() })).mutation(async ({ ctx, input }) => {
      const { user, member } = await myMember(ctx); const d = await db();
      const log = (await d.select().from(medicationLogs).where(and(eq(medicationLogs.id, input.logId), eq(medicationLogs.familyMemberId, member.id))).limit(1))[0];
      if (!log) throw new TRPCError({ code: "NOT_FOUND", message: "Dose not found" });
      await d.update(medicationLogs).set({ status: "confirmed", confirmedAt: new Date(), confirmedBy: user.name }).where(eq(medicationLogs.id, input.logId)); return { ok: true };
    }),
    snooze: publicProcedure.input(z.object({ logId: z.number(), minutes: z.number().default(15) })).mutation(async ({ ctx, input }) => {
      const { member } = await myMember(ctx); const d = await db();
      const log = (await d.select().from(medicationLogs).where(and(eq(medicationLogs.id, input.logId), eq(medicationLogs.familyMemberId, member.id))).limit(1))[0]; if (!log) throw new TRPCError({ code: "NOT_FOUND" });
      await d.update(medicationLogs).set({ status: "snoozed", snoozeUntil: new Date(Date.now() + input.minutes * 60000) }).where(eq(medicationLogs.id, input.logId)); return { ok: true };
    }),
    remind: publicProcedure.input(z.object({ logId: z.number() })).mutation(async ({ ctx, input }) => {
      const u = await requireCaregiver(ctx); const d = await db(); const log = (await d.select().from(medicationLogs).where(and(eq(medicationLogs.id, input.logId), eq(medicationLogs.caregiverId, u.id))).limit(1))[0]; if (!log) throw new TRPCError({ code: "NOT_FOUND" });
      await d.update(medicationLogs).set({ status: "reminder_sent" }).where(eq(medicationLogs.id, input.logId));
      await d.insert(careAlerts).values({ familyMemberId: log.familyMemberId, caregiverId: u.id, type: "reminder", message: `تذكير: حان موعد ${log.medName} الساعة ${log.scheduledTime}` }); return { ok: true };
    }),
  }),
  alerts: router({
    sendHelp: publicProcedure.input(z.object({ message: z.string().min(1) })).mutation(async ({ ctx, input }) => {
      const { user, member } = await myMember(ctx); const d = await db();
      const r = await d.insert(careAlerts).values({ familyMemberId: member.id, seniorUserId: user.id, caregiverId: member.caregiverId, type: "help", message: input.message });
      return { id: Number((r as any)[0].insertId) };
    }),
    respond: publicProcedure.input(z.object({ alertId: z.number() })).mutation(async ({ ctx, input }) => {
      const u = await requireCaregiver(ctx); const d = await db();
      await d.update(careAlerts).set({ status: "responded", respondedAt: new Date() }).where(and(eq(careAlerts.id, input.alertId), eq(careAlerts.caregiverId, u.id))); return { ok: true };
    }),
    markRead: publicProcedure.input(z.object({ alertId: z.number() })).mutation(async ({ ctx, input }) => {
      const u = await requireCaregiver(ctx); const d = await db();
      await d.update(careAlerts).set({ status: "read" }).where(and(eq(careAlerts.id, input.alertId), eq(careAlerts.caregiverId, u.id))); return { ok: true };
    }),
  }),
  assistant: router({
    history: publicProcedure.query(async ({ ctx }) => { const u = await me(ctx); if (!u) return []; const d = await db(); return d.select().from(assistantMessages).where(eq(assistantMessages.userId, u.id)).limit(100); }),
    ask: publicProcedure.input(z.object({ question: z.string().min(1) })).mutation(async ({ ctx, input }) => {
      const u = await me(ctx); if (!u) throw new TRPCError({ code: "UNAUTHORIZED", message: "Login required" });
      const d = await db();
      let facts = ""; let memberId: number | null = null;
      if (u.role === "caregiver") {
        const c = await contextForCaregiver(u.id); const today = todayStr();
        facts = `Members: ${c.members.map(m => `${m.name} (${m.relation})`).join(", ") || "none"}\nToday logs: ${c.logs.filter(l => l.scheduledDate === today).map(l => `${l.medName} ${l.scheduledTime} status=${l.status}${l.confirmedAt ? " confirmedAt=" + l.confirmedAt.toISOString() : ""}`).join("; ") || "none"}\nMeds: ${c.meds.map(m => `${m.name} ${m.strength || ""} times=${m.timesJson}`).join("; ")}\nOpen alerts: ${c.alerts.filter(a => a.status === "open").map(a => a.message).join("; ") || "none"}`;
      } else {
        const { member } = await myMember(ctx); memberId = member.id; const c = await contextForSenior(member.id, member.caregiverId);
        facts = `Senior: ${member.name}\nToday logs: ${c.logs.filter(l => l.scheduledDate === todayStr()).map(l => `${l.medName} ${l.scheduledTime} status=${l.status}`).join("; ") || "none"}\nMeds: ${c.meds.map(m => `${m.name} ${m.strength || ""} dose=${m.dose || ""} times=${m.timesJson} instructions=${m.instructions || ""}`).join("; ") || "none"}`;
      }
      await d.insert(assistantMessages).values({ userId: u.id, familyMemberId: memberId, role: "user", content: input.question });
      let answer: string;
      try {
        const model = await pickModel();
        const res = await invokeLLM({ model, maxTokens: 700, messages: [
          { role: "system", content: `You are MEDIMATE AI assistant. Answer in Arabic (natural, simple) unless user wrote English. Use ONLY these facts from the real database; if unknown say you cannot confirm. Never diagnose, never suggest changing dose/timing, never advise repeating a dose if unsure. For medical questions direct to doctor/pharmacist. Confirmation by user is not medical proof of ingestion.\nFACTS:\n${facts}` },
          { role: "user", content: input.question },
        ]});
        const c = res.choices[0]?.message?.content; answer = typeof c === "string" && c.trim() ? c : "لا أستطيع التأكد من البيانات المتاحة حالياً.";
      } catch (e: any) {
        answer = `تعذّر الاتصال بخدمة الذكاء الاصطناعي حالياً (${e?.message || "service unavailable"}). يمكنك مراجعة لوحة التحكم مباشرة، أو المحاولة مرة أخرى لاحقاً.`;
      }
      await d.insert(assistantMessages).values({ userId: u.id, familyMemberId: memberId, role: "assistant", content: answer });
      return { answer };
    }),
  }),
  scan: router({
    analyze: publicProcedure.input(z.object({ imageDataUrl: z.string().min(20), kind: z.enum(["prescription", "medicine"]) })).mutation(async ({ ctx, input }) => {
      const u = await me(ctx); if (!u) throw new TRPCError({ code: "UNAUTHORIZED", message: "Login required" });
      const d = await db();
      let facts = ""; let seniorCheck: any = null;
      if (u.role === "caregiver") { const c = await contextForCaregiver(u.id); facts = `Registered meds: ${c.meds.map(m => m.name).join(", ") || "none"}`; }
      else if (input.kind === "medicine") {
        const { member } = await myMember(ctx); const c = await contextForSenior(member.id, member.caregiverId);
        const today = todayStr();
        seniorCheck = {
          meds: c.meds.map(m => ({ id: m.id, name: m.name, strength: m.strength || "", dose: m.dose || "", times: m.timesJson, instructions: m.instructions || "" })),
          todayLogs: c.logs.filter(l => l.scheduledDate === today).map(l => ({ id: l.id, medicationId: l.medicationId, medName: l.medName, scheduledTime: l.scheduledTime, status: l.status })),
        };
        facts = `Senior's registered medications (from family list): ${JSON.stringify(seniorCheck.meds)}. Today's scheduled doses and statuses: ${JSON.stringify(seniorCheck.todayLogs)}.`;
      }
      try {
        const model = await pickModel();
        const prompt = input.kind === "prescription"
          ? "Extract medication names, strengths, dose and instructions visible in this prescription image. Return JSON only: {\"confidence\":0-100,\"items\":[{\"name\":\"\",\"strength\":\"\",\"dose\":\"\",\"instructions\":\"\"}],\"notes\":\"\"}. Do not guess unclear words; mark them unclear."
          : `This is a medicine pack photo. Read visible name/strength. Return JSON only: {"recognizedName":"","strength":"","confidence":0-100,"matchNote":""}. Registered list: ${facts}. Do not confirm correctness; note uncertainty.`;
        const seniorPrompt = `You are checking a medicine pack photo for an elderly patient. First read the medicine name and strength visible on the pack. Then compare it with this registered list from the family app: ${facts} Return JSON only, no other text: {"recognizedName":"","strength":"","confidence":0-100,"inList":true_or_false,"matchedName":"","matchLevel":"exact_or_similar_or_none","takenToday":true_or_false_or_null,"takenDetail":"","warning":""}. Rules: inList=true only if the recognized name clearly matches a registered medication. takenToday: true only if today's logs show a CONFIRMED dose for the matched medication; false if it is scheduled today but not confirmed yet; null if not in list or no dose today. takenDetail: short sentence in Egyptian Arabic dialect, e.g. "خدته النهارده الساعة 8 الصبح" or "لسه ما خدتوش النهارده، معاده الساعة 8" or "الدواء ده مش في قايمتك". warning: in Egyptian Arabic, remind them this photo check is not medical proof and to ask their son/pharmacist if unsure. Do not guess unclear text.`;
        const usePrompt = (u.role === "senior" && input.kind === "medicine") ? seniorPrompt : prompt;
        const res = await invokeLLM({ model, maxTokens: 900, messages: [{ role: "user", content: [{ type: "text", text: usePrompt }, { type: "image_url", image_url: { url: input.imageDataUrl, detail: "auto" } }] }] });
        const txt = typeof res.choices[0]?.message?.content === "string" ? res.choices[0].message.content : "";
        const m = txt.match(/\{[\s\S]*\}/); const parsed = m ? JSON.parse(m[0]) : { confidence: 0, items: [], notes: "Could not parse — review manually" };
        if (input.kind === "prescription") await d.insert(prescriptions).values({ caregiverId: u.role === "caregiver" ? u.id : 0, imageData: input.imageDataUrl.slice(0, 2000000), extractedJson: JSON.stringify(parsed), status: "pending_review" });
        // Server-side verification for seniors: never trust the vision model alone for list/taken status.
        let verified: any = null;
        if (u.role === "senior" && input.kind === "medicine" && seniorCheck) {
          const norm = (x: string) => (x || "").toLowerCase().replace(/[^a-z0-9؀-ۿ]/g, " ").replace(/\s+/g, " ").trim();
          const rec = norm(parsed.recognizedName || "");
          const recTokens = rec.split(" ").filter(w => w.length > 2);
          let best: any = null; let bestScore = 0;
          for (const m of seniorCheck.meds) {
            const mn = norm(m.name); const toks = mn.split(" ").filter(w => w.length > 2);
            if (!toks.length || !recTokens.length) continue;
            const hits = toks.filter(tk => recTokens.some(rt => rt === tk || rt.includes(tk) || tk.includes(rt))).length;
            const score = hits / Math.max(toks.length, recTokens.length);
            if (score > bestScore) { bestScore = score; best = m; }
          }
          const inList = !!best && bestScore >= 0.5;
          const today = todayStr();
          const matchedLogs = inList ? seniorCheck.todayLogs.filter((l: any) => l.medicationId === best.id) : [];
          const confirmedLog = matchedLogs.find((l: any) => l.status === "confirmed");
          const nextPending = matchedLogs.find((l: any) => l.status !== "confirmed");
          verified = {
            inList,
            matchedName: inList ? best.name : "",
            matchedStrength: inList ? best.strength : "",
            matchScore: Math.round(bestScore * 100),
            takenToday: inList ? !!confirmedLog : null,
            confirmedTime: confirmedLog ? confirmedLog.scheduledTime : null,
            nextTime: nextPending ? nextPending.scheduledTime : null,
            hasDoseToday: matchedLogs.length > 0,
          };
        }
        return { parsed, raw: txt, verified };
      } catch (e: any) {
        return { parsed: null, error: `Vision AI unavailable: ${e?.message || e}. Upload was not saved as approved data. Try again when the AI service is configured.` };
      }
    }),
    savePrescription: publicProcedure.input(z.object({ familyMemberId: z.number(), items: z.array(z.object({ name: z.string(), strength: z.string().optional(), dose: z.string().optional(), instructions: z.string().optional(), times: z.array(z.string()).default(["08:00"]) })) })).mutation(async ({ ctx, input }) => {
      const { user } = await assertOwnMember(ctx, input.familyMemberId); const d = await db();
      for (const it of input.items.filter(i => i.name.trim())) await d.insert(medications).values({ caregiverId: user.id, familyMemberId: input.familyMemberId, name: it.name, strength: it.strength || null, dose: it.dose || null, instructions: it.instructions || null, timesJson: JSON.stringify(it.times.length ? it.times : ["08:00"]), startDate: todayStr() });
      return { saved: input.items.filter(i => i.name.trim()).length };
    }),
  }),
});
export type AppRouter = typeof appRouter;
