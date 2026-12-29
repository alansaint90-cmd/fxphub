import { describe, it, expect } from "vitest";
import { clickSchema, consentText, submissionSchema, trackingFromSearch } from "../src/lib/smart-ia/contract";
import { smartIaHandlers } from "../src/lib/smart-ia/http";
import type { SmartIaStore, SubmissionRecord } from "../src/lib/smart-ia/service";
import { whatsappDestination } from "../src/lib/smart-ia/service";

const destination = { SMART_IA_WHATSAPP_NUMBER: "5511999999999", SMART_IA_WHATSAPP_VERIFIED: "true" };
const sample = (origin = "youtube") => ({
  requestId: crypto.randomUUID(), receiptToken: "a".repeat(64),
  fullName: "Pessoa Fictícia", companyName: "Lavanderia de Teste", segment: "Lavanderia",
  phone: "(11) 98888-7777", acquisition: "Indicações", volume: "Até 50",
  organization: "WhatsApp manual", challenge: "Atender mais rápido", messageConsent: false,
  tracking: { origin, utm_source: origin, utm_campaign: "teste-isolado", utm_medium: "teste", utm_content: "conteudo", utm_term: "termo" },
});
function isolatedStore() {
  const records = new Map<string, SubmissionRecord>();
  const store: SmartIaStore = {
    async saveOnce(record) {
      if (!records.has(record.id)) records.set(record.id, structuredClone(record));
      return records.get(record.id)!;
    },
    async recordClick(id, hash, now) {
      const row = records.get(id);
      if (!row || row.receiptHash !== hash) return false;
      row.whatsappClickedAt ??= now;
      return true;
    },
  };
  return { store, records };
}
const request = (body: unknown) => new Request("http://localhost/api/smart-ia/submissions", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

describe("isolated Smart IA submission HTTP handlers", () => {
  it("generates the approved commercial destination without opening or sending a message", () => {
    const url = new URL(whatsappDestination({ SMART_IA_WHATSAPP_NUMBER: "+5571920017753", SMART_IA_WHATSAPP_VERIFIED: "true" })!);
    expect(url.origin + url.pathname).toBe("https://wa.me/5571920017753");
    expect(url.searchParams.get("text")).toContain("Diagnóstico Smart IA");
    expect(url.searchParams.get("text")).not.toContain("autoescola");
  });
  it.each(["youtube", "trafego-pago", "prospeccao-ativa"])("accepts low-volume laundry from %s and preserves source/UTMs", async (origin) => {
    const { store, records } = isolatedStore();
    const response = await smartIaHandlers(store, destination).submit(request(sample(origin)));
    expect(response.status).toBe(200);
    expect((await response.json()).whatsappUrl).toMatch(/^https:\/\/wa.me\/5511999999999/);
    const saved = [...records.values()][0];
    expect(saved.formSlug).toBe("diagnostico-smart-ia");
    expect(saved.origin).toBe(origin);
    expect(saved.tracking).toEqual(sample(origin).tracking);
    expect(saved.messageConsent).toBe(false);
    expect(saved.consentAt).toBeNull();
    expect(saved.consentSource).toBeNull();
    expect(saved.whatsappClickedAt).toBeUndefined();
    expect(saved).not.toHaveProperty("qualificationScore");
    expect(saved).not.toHaveProperty("faustoContactStarted");
  });
  it("is idempotent, including concurrent retries, without phone-based identity", async () => {
    const { store, records } = isolatedStore(); const api = smartIaHandlers(store, destination); const data = sample();
    const responses = await Promise.all([api.submit(request(data)), api.submit(request(data))]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(records.size).toBe(1);
    expect((await api.submit(request({ ...data, companyName: "Alterada" }))).status).toBe(409);
    expect(records.size).toBe(1);
    expect((await api.submit(request({ ...data, requestId: crypto.randomUUID() }))).status).toBe(200);
    expect(records.size).toBe(2);
  });
  it("records explicit diagnostic consent with server time, exact wording and source", async () => {
    const { store, records } = isolatedStore();
    await smartIaHandlers(store, destination).submit(request({ ...sample(), messageConsent: true }));
    const row = [...records.values()][0];
    expect(row.messageConsent).toBe(true); expect(row.consentAt).toBeInstanceOf(Date);
    expect(row.consentSource).toBe("diagnostico-smart-ia:youtube"); expect(row.consentText).toBe(consentText);
    expect(row.consentVersion).toBe("smart-ia-diagnostic-v1");
  });
  it("never substitutes the legacy number or trusts an unverified destination", async () => {
    for (const environment of [{}, { SMART_IA_WHATSAPP_NUMBER: "5511999999999" }, { SMART_IA_WHATSAPP_NUMBER: "javascript:bad", SMART_IA_WHATSAPP_VERIFIED: "true" }]) {
      const { store, records } = isolatedStore(); const api = smartIaHandlers(store, environment);
      const data = sample(); const response = await api.submit(request(data));
      expect(response.status).toBe(200); expect((await response.json()).whatsappUrl).toBeNull();
      expect(records.size).toBe(1);
      expect((await api.click(request({ requestId: data.requestId, receiptToken: data.receiptToken }))).status).toBe(503);
    }
  });
  it("records only the first click and requires a matching receipt, with no conversation/conversion", async () => {
    const { store, records } = isolatedStore(); const api = smartIaHandlers(store, destination); const data = sample();
    await api.submit(request(data)); const receipt = clickSchema.parse({ requestId: data.requestId, receiptToken: data.receiptToken });
    expect((await api.click(request({ ...receipt, receiptToken: "b".repeat(64) }))).status).toBe(404);
    expect((await api.click(request(receipt))).status).toBe(200);
    const firstClick = records.get(data.requestId)!.whatsappClickedAt;
    expect(firstClick).toBeInstanceOf(Date);
    expect((await api.click(request(receipt))).status).toBe(200);
    expect(records.get(data.requestId)!.whatsappClickedAt).toEqual(firstClick);
    expect(records.get(data.requestId)).not.toHaveProperty("faustoContactStarted");
    expect(records.size).toBe(1);
  });
  it("rejects invalid input before any persistence", async () => {
    const { store, records } = isolatedStore();
    expect((await smartIaHandlers(store, destination).submit(request({ ...sample(), phone: "12" }))).status).toBe(400);
    expect(records.size).toBe(0);
  });
  it("parses only supported attribution fields and defaults unknown origin safely", () => {
    expect(trackingFromSearch("?origem=youtube&utm_source=youtube&utm_campaign=smart&utm_medium=video")).toEqual({ origin: "youtube", utm_source: "youtube", utm_campaign: "smart", utm_medium: "video" });
    expect(trackingFromSearch("?origem=unknown&fbclid=legacy")).toEqual({ origin: "direto" });
    expect(submissionSchema.safeParse({ ...sample(), messageConsent: "true" }).success).toBe(false);
  });
});
