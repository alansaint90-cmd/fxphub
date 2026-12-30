import { z } from "zod";

export const smartIaSlug = "diagnostico-smart-ia";
export const consentText = "Autorizo a FXP Assessoria a entrar em contato comigo pelo WhatsApp para confirmar meu diagnóstico e conversar sobre o agendamento. Posso cancelar essa autorização a qualquer momento. Opcional; não inclui marketing.";
export const consentVersion = "smart-ia-diagnostic-v2";
export const acquisitionOptions = ["Tráfego pago", "Redes sociais", "Indicações", "Outros"] as const;
export const volumeOptions = ["Até 50", "51 a 150", "151 a 500", "Mais de 500", "Não sei"] as const;
export const organizationOptions = ["WhatsApp manual", "CRM", "Agente de IA", "Outro"] as const;
export const challengeOptions = ["Atrair clientes", "Atender mais rápido", "Acompanhar oportunidades", "Vender mais", "Outro"] as const;
export const originSchema = z.enum(["trafego-pago", "youtube", "prospeccao-ativa", "direto"]);
export const trackingSchema = z.object({
  origin: originSchema.default("direto"),
  utm_source: z.string().max(200).optional(), utm_medium: z.string().max(200).optional(),
  utm_campaign: z.string().max(200).optional(), utm_content: z.string().max(200).optional(),
  utm_term: z.string().max(200).optional(),
}).strict();
export const submissionSchema = z.object({
  requestId: z.string().uuid(), receiptToken: z.string().regex(/^[a-f0-9]{64}$/),
  fullName: z.string().trim().min(2).max(160),
  companyName: z.string().trim().min(2).max(160), segment: z.string().trim().min(2).max(120),
  phone: z.string().max(30).transform((value) => value.replace(/\D/g, ""))
    .refine((value) => /^(?:55)?[1-9]{2}\d{8,9}$/.test(value), "Informe o WhatsApp com DDD."),
  acquisition: z.enum(acquisitionOptions), volume: z.enum(volumeOptions),
  organization: z.enum(organizationOptions), challenge: z.enum(challengeOptions),
  messageConsent: z.boolean().default(false), tracking: trackingSchema,
}).strict();
export const clickSchema = z.object({ requestId: z.string().uuid(), receiptToken: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
export type SmartIaSubmission = z.infer<typeof submissionSchema>;

export function trackingFromSearch(search: string) {
  const params = new URLSearchParams(search);
  const raw: Record<string, string> = {};
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
    const value = params.get(key);
    if (value) raw[key] = value.slice(0, 200);
  }
  const origin = originSchema.safeParse(params.get("origem"));
  return trackingSchema.parse({ ...raw, origin: origin.success ? origin.data : "direto" });
}
