import { createHash } from "node:crypto";
import { z } from "zod";
import { consentText, consentVersion, smartIaSlug, type SmartIaSubmission } from "./contract";

export type SubmissionRecord = typeof import("./schema").smartIaSubmissions.$inferInsert;
export interface SmartIaStore {
  saveOnce(record: SubmissionRecord): Promise<SubmissionRecord>;
  recordClick(id: string, receiptHash: string, now: Date): Promise<boolean>;
}
export class SubmissionConflict extends Error {}
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export function whatsappDestination(environment: Record<string, string | undefined>) {
  if (environment.SMART_IA_WHATSAPP_VERIFIED !== "true") return null;
  const number = z.string().regex(/^\+?[1-9]\d{9,14}$/).safeParse(environment.SMART_IA_WHATSAPP_NUMBER);
  if (!number.success) return null;
  const text = "Olá! Solicitei o Diagnóstico Smart IA para minha empresa e gostaria de continuar o atendimento.";
  return `https://wa.me/${number.data.replace(/^\+/, "")}?text=${encodeURIComponent(text)}`;
}

export async function submitSmartIa(input: SmartIaSubmission, store: SmartIaStore, environment: Record<string, string | undefined>, now = new Date()) {
  const { requestId, receiptToken, ...answers } = input;
  const record: SubmissionRecord = {
    id: requestId, formSlug: smartIaSlug, formVersion: "1",
    receiptHash: digest(receiptToken), payloadHash: digest(JSON.stringify(answers)),
    fullName: input.fullName, companyName: input.companyName, segment: input.segment,
    phone: input.phone, acquisition: input.acquisition, volume: input.volume,
    organization: input.organization, challenge: input.challenge,
    origin: input.tracking.origin, tracking: input.tracking,
    messageConsent: input.messageConsent,
    consentAt: input.messageConsent ? now : null,
    consentSource: input.messageConsent ? `${smartIaSlug}:${input.tracking.origin}` : null,
    consentVersion, consentText, createdAt: now, updatedAt: now,
    modifiedBy: "00000000-0000-0000-0000-000000000000",
  };
  const saved = await store.saveOnce(record);
  if (saved.receiptHash !== record.receiptHash || saved.payloadHash !== record.payloadHash) {
    throw new SubmissionConflict("Envio já registrado com outros dados. Não foi criado outro registro.");
  }
  return { ok: true as const, submissionId: requestId, whatsappUrl: whatsappDestination(environment) };
}
