import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  teamRole: varchar("teamRole", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/* ---- MEDIMATE app tables ---- */
export const appUsers = mysqlTable("app_users", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).unique(),
  passwordHash: varchar("passwordHash", { length: 255 }),
  name: varchar("name", { length: 160 }).notNull(),
  role: mysqlEnum("role", ["caregiver", "senior"]).notNull(),
  phone: varchar("phone", { length: 40 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export const sessions = mysqlTable("sessions", {
  id: int("id").autoincrement().primaryKey(),
  tokenHash: varchar("tokenHash", { length: 255 }).notNull().unique(),
  userId: int("userId").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export const familyMembers = mysqlTable("family_members", {
  id: int("id").autoincrement().primaryKey(),
  caregiverId: int("caregiverId").notNull(),
  seniorUserId: int("seniorUserId").unique(),
  name: varchar("name", { length: 160 }).notNull(),
  relation: mysqlEnum("relation", ["father", "mother", "other"]).notNull().default("other"),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export const familyInvites = mysqlTable("family_invites", {
  id: int("id").autoincrement().primaryKey(),
  caregiverId: int("caregiverId").notNull(),
  familyMemberId: int("familyMemberId"),
  relation: mysqlEnum("relation", ["father", "mother", "other"]).notNull().default("other"),
  codeHash: varchar("codeHash", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["pending", "used", "expired", "revoked"]).notNull().default("pending"),
  expiresAt: timestamp("expiresAt").notNull(),
  usedAt: timestamp("usedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export const medications = mysqlTable("medications", {
  id: int("id").autoincrement().primaryKey(),
  caregiverId: int("caregiverId").notNull(),
  familyMemberId: int("familyMemberId").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  strength: varchar("strength", { length: 120 }),
  dose: varchar("dose", { length: 200 }),
  instructions: text("instructions"),
  notes: text("notes"),
  imageUrl: text("imageUrl"),
  timesJson: text("timesJson").notNull(),
  startDate: varchar("startDate", { length: 20 }).notNull(),
  endDate: varchar("endDate", { length: 20 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export const medicationLogs = mysqlTable("medication_logs", {
  id: int("id").autoincrement().primaryKey(),
  medicationId: int("medicationId").notNull(),
  medName: varchar("medName", { length: 200 }).notNull(),
  familyMemberId: int("familyMemberId").notNull(),
  caregiverId: int("caregiverId").notNull(),
  scheduledDate: varchar("scheduledDate", { length: 20 }).notNull(),
  scheduledTime: varchar("scheduledTime", { length: 10 }).notNull(),
  status: mysqlEnum("status", ["confirmed", "awaiting", "reminder_sent", "alert_sent", "snoozed"]).notNull().default("awaiting"),
  confirmedAt: timestamp("confirmedAt"),
  confirmedBy: varchar("confirmedBy", { length: 160 }),
  notes: text("notes"),
  snoozeUntil: timestamp("snoozeUntil"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export const careAlerts = mysqlTable("care_alerts", {
  id: int("id").autoincrement().primaryKey(),
  familyMemberId: int("familyMemberId").notNull(),
  seniorUserId: int("seniorUserId"),
  caregiverId: int("caregiverId").notNull(),
  type: varchar("type", { length: 60 }).notNull().default("help"),
  message: text("message").notNull(),
  status: mysqlEnum("status", ["open", "read", "responded"]).notNull().default("open"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  respondedAt: timestamp("respondedAt"),
});
export const prescriptions = mysqlTable("prescriptions", {
  id: int("id").autoincrement().primaryKey(),
  caregiverId: int("caregiverId").notNull(),
  familyMemberId: int("familyMemberId"),
  imageData: text("imageData"),
  extractedJson: text("extractedJson"),
  status: varchar("status", { length: 40 }).notNull().default("pending_review"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export const assistantMessages = mysqlTable("assistant_messages", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  familyMemberId: int("familyMemberId"),
  role: varchar("role", { length: 20 }).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
