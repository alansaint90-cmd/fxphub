import { z } from "zod";
import { clickSchema, submissionSchema } from "./contract";
import { digest, submitSmartIa, SubmissionConflict, whatsappDestination, type SmartIaStore } from "./service";

export function smartIaHandlers(store: SmartIaStore, environment: Record<string, string | undefined>) {
  return {
    async submit(request: Request) {
      try {
        const input = submissionSchema.parse(await request.json());
        return Response.json(await submitSmartIa(input, store, environment), { headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        const status = error instanceof z.ZodError || error instanceof SyntaxError ? 400 : error instanceof SubmissionConflict ? 409 : 503;
        return Response.json({ ok: false, error: status === 400 ? "Confira as respostas e o WhatsApp com DDD." : status === 409 ? "Este envio já foi registrado com outros dados." : "Não foi possível salvar agora. Tente novamente; seu envio não será duplicado." }, { status });
      }
    },
    async click(request: Request) {
      try {
        const input = clickSchema.parse(await request.json());
        const url = whatsappDestination(environment);
        if (!url) return Response.json({ ok: false, error: "Destino comercial pendente de configuração." }, { status: 503 });
        if (!await store.recordClick(input.requestId, digest(input.receiptToken), new Date())) {
          return Response.json({ ok: false }, { status: 404 });
        }
        return Response.json({ ok: true, whatsappUrl: url }, { headers: { "Cache-Control": "no-store" } });
      } catch {
        return Response.json({ ok: false, error: "Não foi possível abrir o WhatsApp. Tente novamente." }, { status: 400 });
      }
    },
  };
}
