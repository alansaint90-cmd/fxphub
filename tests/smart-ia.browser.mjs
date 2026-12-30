// Local-only browser test: all Smart IA writes use an in-memory store.
// Usage: SMART_IA_PLAYWRIGHT_MODULE=<absolute index.mjs> node tests/smart-ia.browser.mjs
// Start Next separately on 127.0.0.1:3107 with DATABASE_URL pointing to a closed local port.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && context.parentURL?.endsWith(".ts")) {
      const candidate = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(candidate)) return { url: candidate.href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.endsWith(".ts")) return nextLoad(url, context);
    return { format: "module", shortCircuit: true, source: ts.transpileModule(readFileSync(new URL(url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText };
  },
});
const { smartIaHandlers } = await import("../src/lib/smart-ia/http.ts");
const { chromium } = await import(process.env.SMART_IA_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.SMART_IA_PLAYWRIGHT_MODULE).href : "playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const base = "http://127.0.0.1:3107";
const records = new Map();
let verified = true;
let loseNextResponse = false;
let apiCalls = 0;
const artifactDir = process.env.SMART_IA_ARTIFACT_DIR || join(tmpdir(), "fxp-smart-ia-qa");
const store = {
  async saveOnce(record) { if (!records.has(record.id)) records.set(record.id, structuredClone(record)); return records.get(record.id); },
  async recordClick(id, receiptHash, now) {
    const row = records.get(id); if (!row || row.receiptHash !== receiptHash) return false;
    row.whatsappClickedAt ??= now; return true;
  },
};
async function context() {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort(); // No external requests or messages.
    if (!url.pathname.startsWith("/api/smart-ia/")) {
      assert.equal(url.pathname.startsWith("/api/"), false, "must not call legacy capture APIs");
      return route.continue();
    }
    apiCalls++;
    const api = smartIaHandlers(store, verified ? { SMART_IA_WHATSAPP_NUMBER: "5511999999999", SMART_IA_WHATSAPP_VERIFIED: "true" } : {});
    const request = new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: route.request().postData() });
    const response = url.pathname.endsWith("/click") ? await api.click(request) : await api.submit(request);
    if (loseNextResponse && url.pathname.endsWith("/submissions")) {
      loseNextResponse = false;
      return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: "Resposta fictícia interrompida após salvar." }) });
    }
    await route.fulfill({ status: response.status, contentType: "application/json", body: await response.text() });
  });
  return ctx;
}
async function fill(page, consent = false) {
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  assert.equal(await page.getByLabel("Seu nome completo").isVisible(), true);
  assert.equal(await page.getByLabel("Nome da empresa", { exact: true }).isVisible(), false);
  await page.getByLabel("Seu nome completo").fill("Pessoa Fictícia");
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByLabel("Nome da empresa", { exact: true }).fill("Lavanderia de Teste");
  await page.getByRole("button", { name: "Voltar", exact: true }).click();
  assert.equal(await page.getByLabel("Seu nome completo").inputValue(), "Pessoa Fictícia");
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  assert.equal(await page.getByLabel("Nome da empresa", { exact: true }).inputValue(), "Lavanderia de Teste");
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByLabel("Segmento", { exact: true }).fill("Lavanderia");
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByLabel("WhatsApp com DDD").fill("(11) 98888-7777");
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByLabel("Como sua empresa atrai clientes hoje?").selectOption("Indicações");
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByLabel("Quantos contatos comerciais recebe por mês?").selectOption("Até 50");
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByLabel("Como organiza o atendimento e as vendas?").selectOption("WhatsApp manual");
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await page.getByLabel("Qual é o seu maior desafio?").selectOption("Atender mais rápido");
  assert.equal(await page.getByRole("checkbox").isChecked(), false);
  if (consent) await page.getByRole("checkbox").check();
}
try {
  for (const origin of ["youtube", "trafego-pago", "prospeccao-ativa"]) {
    const ctx = await context(); const page = await ctx.newPage(); const before = records.size; const beforeCalls = apiCalls;
    await page.goto(`${base}/formulario/diagnostico-smart-ia?origem=${origin}&utm_source=${origin}&utm_medium=teste&utm_campaign=smart-ia`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    assert.equal(records.size, before, "opening must not write a lead or conversation");
    assert.equal(apiCalls, beforeCalls, "opening must not call a capture API");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await fill(page, origin === "prospeccao-ativa");
    mkdirSync(artifactDir, { recursive: true });
    if (origin === "youtube") await page.screenshot({ path: join(artifactDir, "mobile-form.png"), fullPage: true });
    await page.getByRole("button", { name: "Solicitar meu diagnóstico" }).click();
    await page.getByRole("heading", { name: "Recebemos suas respostas." }).waitFor();
    assert.equal(records.size, before + 1);
    assert.equal(await page.getByRole("button", { name: "Continuar no WhatsApp" }).isEnabled(), true);
    const row = [...records.values()].at(-1);
    assert.equal(row.origin, origin); assert.equal(row.volume, "Até 50");
    assert.equal(row.messageConsent, origin === "prospeccao-ativa");
    assert.equal(row.whatsappClickedAt, undefined);
    await page.reload(); await page.getByRole("heading", { name: "Recebemos suas respostas." }).waitFor();
    assert.equal(records.size, before + 1, "reload must not resubmit");
    const cached = await page.evaluate(() => JSON.parse(sessionStorage.getItem("fxp:smart-ia:v1:submission")));
    await page.evaluate(async (payload) => {
      await fetch("/api/smart-ia/submissions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    }, cached.payload);
    assert.equal(records.size, before + 1, "retry must be idempotent");
    if (origin === "youtube") {
      // Use the click endpoint, then abort the external navigation before any WhatsApp access.
      await page.getByRole("button", { name: "Continuar no WhatsApp" }).click();
      await page.waitForTimeout(300);
      assert.ok(row.whatsappClickedAt);
      assert.equal(Object.hasOwn(row, "faustoContactStarted"), false);
    }
    await ctx.close();
    console.log(`PASS mobile UI: ${origin}, saved before CTA, consent, attribution, retry, no conversation`);
  }
  {
    const ctx = await context(); const page = await ctx.newPage(); const before = records.size;
    await page.goto(`${base}/formulario/diagnostico-smart-ia?origem=youtube`);
    await fill(page); loseNextResponse = true;
    await page.getByRole("button", { name: "Solicitar meu diagnóstico" }).click();
    await page.getByRole("alert").filter({ hasText: "Resposta fictícia" }).waitFor();
    assert.equal(records.size, before + 1);
    await page.reload();
    await page.getByRole("button", { name: "Confirmar meu envio" }).waitFor();
    assert.equal(await page.getByLabel("Seu nome completo").inputValue(), "Pessoa Fictícia");
    await page.getByRole("button", { name: "Confirmar meu envio" }).click();
    await page.getByRole("heading", { name: "Recebemos suas respostas." }).waitFor();
    assert.equal(records.size, before + 1);
    await ctx.close();
    console.log("PASS lost response and reload: recovery uses the same request, no duplicate");
  }
  verified = false;
  const ctx = await context(); const page = await ctx.newPage();
  await page.goto(`${base}/formulario/diagnostico-smart-ia`);
  await fill(page); await page.getByRole("button", { name: "Solicitar meu diagnóstico" }).click();
  await page.getByRole("heading", { name: "Recebemos suas respostas." }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Continuar no WhatsApp" }).isDisabled(), true);
  await page.getByRole("status").filter({ hasText: "canal comercial" }).waitFor();
  await page.screenshot({ path: join(artifactDir, "mobile-saved-pending.png"), fullPage: true });
  console.log("PASS destination not verified: saved, pending CTA, no legacy fallback");
  // Exercise the real Next entry point with invalid input: validation must reject before any DB call.
  const invalid = await page.request.post(`${base}/api/smart-ia/submissions`, { data: { phone: "12" } }).catch(() => null);
  assert.equal(invalid?.status(), 400);
  console.log("PASS real Next POST entry point: invalid input rejected before persistence");
  await ctx.close();
} finally { await browser.close(); }
