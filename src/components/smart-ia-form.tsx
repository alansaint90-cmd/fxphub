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
  const [step, setStep] = useState(0);
  const stepFields = ["fullName", "companyName", "segment", "phone", "acquisition", "volume", "organization", "challenge"] as const;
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
            setStep(7);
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
  useEffect(() => {
    form.current?.querySelector<HTMLElement>(`[data-step="${step}"] input, [data-step="${step}"] select`)?.focus();
  }, [step]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (!retryPending) {
      const data = new FormData(event.currentTarget);
      const field = stepFields[step];
      const validation = submissionSchema.shape[field].safeParse(data.get(field));
      if (!validation.success) {
        setError(field === "phone" ? "Informe um WhatsApp válido com DDD." : "Preencha esta resposta para continuar.");
        form.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
        return;
      }
      setError("");
      if (step < 7) { setStep(step + 1); return; }
    }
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
      </div> : <form ref={form} noValidate onSubmit={(event) => void submit(event)} aria-busy={busy}>
        <p className={styles.hint} aria-live="polite">Etapa {step + 1} de 8 · Para empresas de todos os segmentos</p>
        <progress className={styles.progress} value={step + 1} max={8} aria-label="Progresso do diagnóstico" />
        {retryPending && <p role="status">Há uma solicitação aguardando confirmação. Tente novamente para confirmar o mesmo envio, sem duplicar suas respostas.</p>}
        <fieldset disabled={busy || retryPending} className={styles.fields}>
          <div data-step="0" hidden={step !== 0}><label htmlFor="smart-name">Seu nome completo<input id="smart-name" name="fullName" autoComplete="name" required minLength={2} maxLength={160} /></label></div>
          <div data-step="1" hidden={step !== 1}><label htmlFor="smart-company">Nome da empresa<input id="smart-company" name="companyName" autoComplete="organization" required minLength={2} maxLength={160} /></label></div>
          <div data-step="2" hidden={step !== 2}><label htmlFor="smart-segment">Segmento<input id="smart-segment" name="segment" placeholder="Ex.: lavanderia" required minLength={2} maxLength={120} /></label></div>
          <div data-step="3" hidden={step !== 3}><label htmlFor="smart-phone">WhatsApp com DDD<input id="smart-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-9999" required minLength={10} maxLength={30} /></label></div>
          <div data-step="4" hidden={step !== 4}><Choice name="acquisition" title="Como sua empresa atrai clientes hoje?" options={acquisitionOptions} /></div>
          <div data-step="5" hidden={step !== 5}><Choice name="volume" title="Quantos contatos comerciais recebe por mês?" options={volumeOptions} /></div>
          <div data-step="6" hidden={step !== 6}><Choice name="organization" title="Como organiza o atendimento e as vendas?" options={organizationOptions} /></div>
          <div data-step="7" hidden={step !== 7}><Choice name="challenge" title="Qual é o seu maior desafio?" options={challengeOptions} />
          <label className={styles.consent}><input type="checkbox" name="messageConsent" /> <span>{consentText}</span></label>
          <p className={styles.notice}>Usaremos suas respostas e seu contato para registrar e analisar esta solicitação. Se autorizar, após salvar programaremos uma confirmação no WhatsApp em aproximadamente 10 segundos, quando o canal estiver disponível. Sem autorização, nenhuma mensagem automática será enviada.</p>
          </div>
        </fieldset>
        <div className={styles.actions}>
          {step > 0 && <button type="button" disabled={busy || retryPending} onClick={() => { setError(""); setStep(step - 1); }}>Voltar</button>}
          <button type="submit" disabled={busy}>{busy ? "Salvando sua solicitação…" : retryPending ? "Confirmar meu envio" : step < 7 ? "Próximo" : "Solicitar meu diagnóstico"}</button>
        </div>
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
