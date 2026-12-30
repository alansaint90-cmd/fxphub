import { describe, expect, it } from "vitest";
// Worker helpers have no connection or sending side effects on import.
// @ts-expect-error standalone production worker is JavaScript
import { eligible, recipient, templateConfig, tick } from "../scripts/smart-ia-notifications.mjs";

describe("Smart IA authorized notification", () => {
 const now = new Date("2026-12-29T12:00:00Z");
 const row = { message_consent: true, consent_version: "smart-ia-diagnostic-v2", notification_status: "pending", is_deleted: false, created_at: new Date(now.getTime() - 10000) };
 it("waits at least ten seconds", () => {
  expect(eligible(row, now)).toBe(true);
  expect(eligible({ ...row, created_at: new Date(now.getTime() - 9999) }, now)).toBe(false);
 });
 it("rejects missing/old consent, repeated jobs, deleted and expired submissions", () => {
  for (const change of [{ message_consent: false }, { consent_version: "smart-ia-diagnostic-v1" }, { notification_status: "sent" }, { notification_status: "sending" }, { notification_status: "manual_review" }, { is_deleted: true }, { created_at: new Date(now.getTime() - 3600001) }]) expect(eligible({ ...row, ...change }, now)).toBe(false);
 });
 it("never accesses database or sends without explicit official/template configuration", async () => {
  let calls = 0;
  const fail = () => { calls++; throw new Error("unexpected access"); };
  expect(await tick(fail, {}, fail)).toBe(false);
  expect(calls).toBe(0);
  expect(templateConfig({ SMART_IA_AUTOMATION_ENABLED: "true" })).toBeNull();
  expect(templateConfig({ SMART_IA_AUTOMATION_ENABLED: "true", SMART_IA_OFFICIAL_CHANNEL_VERIFIED: "true", SMART_IA_TEMPLATE_NAME: "smart_ia_recebido" })).toEqual({ name: "smart_ia_recebido", language: "pt_BR" });
 });
 it("normalizes Brazilian DDD to international recipient", () => {
  expect(recipient("71920017753")).toBe("5571920017753");
  expect(recipient("5571920017753")).toBe("5571920017753");
 });
});
