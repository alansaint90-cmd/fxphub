import { pgTable, uuid, text, jsonb, boolean, timestamp } from "drizzle-orm/pg-core";

// Dedicated persistence: never writes to legacy lead_forms or CRM conversation tables.
export const smartIaSubmissions = pgTable("smart_ia_submissions", {
  id: uuid("id").primaryKey(),
  formSlug: text("form_slug").notNull(), formVersion: text("form_version").notNull(),
  receiptHash: text("receipt_hash").notNull(), payloadHash: text("payload_hash").notNull(),
  fullName: text("full_name").notNull(), companyName: text("company_name").notNull(),
  segment: text("segment").notNull(), phone: text("phone").notNull(),
  acquisition: text("acquisition").notNull(), volume: text("volume").notNull(),
  organization: text("organization").notNull(), challenge: text("challenge").notNull(),
  origin: text("origin").notNull(), tracking: jsonb("tracking").notNull(),
  messageConsent: boolean("message_consent").notNull().default(false),
  consentAt: timestamp("consent_at", { withTimezone: true }),
  consentSource: text("consent_source"), consentVersion: text("consent_version").notNull(),
  consentText: text("consent_text").notNull(),
  whatsappClickedAt: timestamp("whatsapp_clicked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  isDeleted: boolean("is_deleted").notNull().default(false),
  modifiedBy: uuid("modified_by").notNull(),
});
