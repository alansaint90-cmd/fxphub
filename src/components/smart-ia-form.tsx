"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { acquisitionOptions, volumeOptions, organizationOptions, challengeOptions, consentText, trackingFromSearch, clickSchema, submissionSchema } from "@/lib/smart-ia/contract";
import styles from "./smart-ia-form.module.css";

type Receipt = { requestId: string; receiptToken: string };
type Result = { ok?: boolean; error?: string; whatsappUrl?: string | null };
const storageKey = "fxp:smart-ia:v1:submission";

export function SmartIaForm() {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [retryPending, setRetryPending] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const receipt = useRef<Receipt | null>(null);
  const pendingPayload = useRef<Record<string, unknown> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);

  useEffect(() => {
    // No GET, tracking pixel, event or database write when the form is opened.
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as { receipt?: Receipt; payload?: Record<string, unknown>; result?: Result };
        const savedReceipt = clickSchema.safeParse(parsed.receipt);
        const savedPayload = submissionSchema.safeParse(parsed.payload);
        if (savedReceipt.success && savedPayload.success) {
          receipt.current = savedReceipt.data;
          pendingPayload.current = savedPayload.data;
          if (parsed.result?.ok) setResult({ ok: true, whatsappUrl: parsed.result.whatsappUrl?.startsWith("https://wa.me/") ? parsed.result.whatsappUrl : null });
          else {
            setRetryPending(true);
            for (const [key, value] of Object.entries(savedPayload.data)) {
              const control = form.current?.elements.namedItem(key);
              if (control instanceof HTMLInputElement && control.type === "checkbox") control.checked = value === true;
              else if ((control instanceof HTMLInputElement || control instanceof HTMLSelectElement) && typeof value === "string") control.value = value;
            }
          }
        }
      }
    } catch { setStorageAvailable(false); }
  }, []);

  useEffect(() => { if (result?.ok) heading.current?.focus(); }, [result]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError("");
    try {
      if (!pendingPayload.current) {
        const data = new FormData(event.currentTarget);
        const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
        receipt.current = { requestId: crypto.randomUUID(), receiptToken: token };
        pendingPayload.current = {
          ...receipt.current,
          ...Object.fromEntries(["fullName", "companyName", "segment", "phone", "acquisition", "volume", "organization", "challenge"].map((key) => [key, data.get(key)])),
          messageConsent: data.get("messageConsent") === "on",
          tracking: trackingFromSearch(window.location.search),
        };
      }
      // Persist the same request before sending: retries after a lost response keep one record.
      try { sessionStorage.setItem(storageKey, JSON.stringify({ receipt: receipt.current, payload: pendingPayload.current })); }
      catch { setStorageAvailable(false); }
      const response = await fetch("/api/smart-ia/submissions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pendingPayload.current) });
      const json = await response.json() as Result;
      if (!response.ok || !json.ok) {
        if (response.status === 400) {
          pendingPayload.current = null; receipt.current = null; setRetryPending(false);
          try { sessionStorage.removeItem(storageKey); } catch { setStorageAvailable(false); }
        }
        throw new Error(json.error || "Não foi possível salvar. Tente novamente.");
      }
      setResult(json);
      try { sessionStorage.setItem(storageKey, JSON.stringify({ receipt: receipt.current, payload: pendingPayload.current, result: json })); }
      catch { setStorageAvailable(false); }
    } catch (cause) {
      setRetryPending(Boolean(pendingPayload.current));
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar. Tente novamente.");
    }
    finally { submitting.current = false; setBusy(false); }
  }

  async function continueOnWhatsapp() {
    if (!receipt.current || busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/smart-ia/click", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(receipt.current) });
      const json = await response.json() as Result;
      if (!response.ok || !json.ok || !json.whatsappUrl) throw new Error(json.error || "Não foi possível abrir o WhatsApp.");
      const destination = new URL(json.whatsappUrl);
      if (destination.protocol !== "https:" || destination.hostname !== "wa.me") throw new Error("Destino indisponível.");
      window.location.assign(destination.href);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível abrir o WhatsApp."); }
    finally { setBusy(false); }
  }

  return <main className={styles.shell}>
    <div className={styles.brand}>FXP <span>ASSESSORIA</span></div>
    <section className={styles.card} aria-labelledby="smart-title">
      <span className={styles.eyebrow}>ESTRATÉGIA + INTELIGÊNCIA ARTIFICIAL</span>
      <h1 id="smart-title">Diagnóstico Smart IA <span>| FXP Assessoria</span></h1>
      <p className={styles.subtitle}>Descubra como a inteligência artificial pode melhorar a captação, o atendimento e as vendas da sua empresa.</p>
      {result?.ok ? <div className={styles.success}>
        <h2 ref={heading} tabIndex={-1}>Recebemos suas respostas.</h2>
        <p>Sua solicitação foi salva. Você pode continuar o atendimento no WhatsApp quando o canal comercial estiver disponível.</p>
        <button type="button" disabled={busy || !result.whatsappUrl} onClick={() => void continueOnWhatsapp()}>Continuar no WhatsApp</button>
        {!result.whatsappUrl && <p role="status">O canal comercial deste diagnóstico está em configuração. Sua solicitação já está registrada; não é preciso enviar novamente.</p>}
        <small>Abrir o WhatsApp não envia uma mensagem. Você decide se deseja enviá-la.</small>
      </div> : <form ref={form} onSubmit={(event) => void submit(event)} aria-busy={busy}>
        <p className={styles.hint}>7 perguntas rápidas · Para empresas de todos os segmentos</p>
        {retryPending && <p role="status">Há uma solicitação aguardando confirmação. Tente novamente para confirmar o mesmo envio, sem duplicar suas respostas.</p>}
        <fieldset disabled={busy || retryPending} className={styles.fields}>
          <label htmlFor="smart-name">1. Seu nome completo<input id="smart-name" name="fullName" autoComplete="name" required minLength={2} maxLength={160} /></label>
          <fieldset className={styles.company}><legend>2. Nome da empresa e segmento</legend>
            <label htmlFor="smart-company">Nome da empresa<input id="smart-company" name="companyName" autoComplete="organization" required minLength={2} maxLength={160} /></label>
            <label htmlFor="smart-segment">Segmento<input id="smart-segment" name="segment" placeholder="Ex.: lavanderia" required minLength={2} maxLength={120} /></label>
          </fieldset>
          <label htmlFor="smart-phone">3. WhatsApp com DDD<input id="smart-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-9999" required minLength={10} maxLength={30} /></label>
          <Choice name="acquisition" title="4. Como sua empresa atrai clientes hoje?" options={acquisitionOptions} />
          <Choice name="volume" title="5. Quantos contatos comerciais recebe por mês?" options={volumeOptions} />
          <Choice name="organization" title="6. Como organiza o atendimento e as vendas?" options={organizationOptions} />
          <Choice name="challenge" title="7. Qual é o seu maior desafio?" options={challengeOptions} />
          <label className={styles.consent}><input type="checkbox" name="messageConsent" /> <span>{consentText}</span></label>
          <p className={styles.notice}>Usaremos suas respostas e seu contato para registrar e analisar esta solicitação. A autorização de mensagens é opcional e não altera o acesso ao diagnóstico. Nenhuma mensagem automática será enviada nesta etapa.</p>
        </fieldset>
        <button type="submit" className={styles.submit} disabled={busy}>{busy ? "Salvando sua solicitação…" : retryPending ? "Confirmar meu envio" : "Solicitar meu diagnóstico"}</button>
      </form>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {!storageAvailable && <p role="status">O navegador não permite guardar o comprovante nesta sessão. Para evitar um novo envio após recarregar, mantenha esta página aberta.</p>}
    </section>
    <footer className={styles.footer}>Tecnologia a serviço de relações e resultados.</footer>
  </main>;
}

function Choice({ name, title, options }: { name: string; title: string; options: readonly string[] }) {
  return <label htmlFor={`smart-${name}`}>{title}<select id={`smart-${name}`} name={name} required defaultValue=""><option value="" disabled>Selecione uma opção</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>;
}
