import { chromium } from 'file:///C:/Users/Allan Nascimento/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const out = process.env.SMART_IA_ARTIFACT_DIR;
if (!out) throw new Error('Set SMART_IA_ARTIFACT_DIR');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const reports = [];
try {
 for (const width of [1440, 390]) {
  const context = await browser.newContext({ viewport: { width, height: 1000 } });
  await context.route('**/*', route => {
   const url = new URL(route.request().url());
   if (url.origin !== 'http://127.0.0.1:3107') return route.abort();
   if (!url.pathname.startsWith('/api/')) return route.continue();
   const data = { ok: true, leads: [], tasks: [], conversations: [], appointments: [], slots: [], clients: [], events: [], settings: null, fields: [], overview: { leadsToday: 0, qualified: 0, nextAgenda: 'Sem agenda fictícia' }, executiveMetrics: [], prioritizedLeads: [] };
   return route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:3107');
  await page.getByLabel('E-mail ou usuario').fill('qa-ficticio@example.invalid');
  await page.getByLabel('Senha', { exact: true }).fill('ficticio-local');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  const nav = page.getByRole('navigation', { name: 'Navegacao principal' });
  // The accessible name belongs to the sidebar; select its real nav element.
  const sidebar = page.locator('.sidebar');
  await sidebar.waitFor();
  if (width === 390) assert.ok((await sidebar.boundingBox()).height < 240, 'Mobile menu must remain compact');
  for (const label of ['Dashboard','Funil','Conversas','Clientes','Agenda','Tarefas','Captação de Lead','Propostas','Customer Success','Implantações','Financeiro','Integrações']) {
   const link = sidebar.getByRole('button', { name: label, exact: true });
   await link.focus();
   await link.press('Enter');
   assert.equal(await link.getAttribute('aria-current'), 'page');
   const focus = await link.evaluate(el => ({ active: document.activeElement === el, outline: getComputedStyle(el).outlineStyle }));
   assert.equal(focus.active, true);
   assert.notEqual(focus.outline, 'none');
   await page.waitForTimeout(150);
   const layout = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, primary: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() }));
   assert.ok(layout.scrollWidth <= width, `${label} must not overflow the viewport`);
   reports.push({ label, width, ...layout, errors: [...errors] });
   await page.screenshot({ path: `${out}/${width}-${label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]/g,'-')}.png`, fullPage: true });
  }
  await context.close();
 }
 writeFileSync(`${out}/audit.json`, JSON.stringify(reports, null, 2));
 console.log(JSON.stringify(reports));
} finally { await browser.close(); }
