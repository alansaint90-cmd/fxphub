import postgres from 'postgres';
import { setTimeout as delay } from 'node:timers/promises';

// No QR/free-text fallback: first business contact requires an approved template.
export function templateConfig(env) {
 if (env.SMART_IA_AUTOMATION_ENABLED !== 'true' || env.SMART_IA_OFFICIAL_CHANNEL_VERIFIED !== 'true') return null;
 if (!/^[a-z0-9_]+$/.test(env.SMART_IA_TEMPLATE_NAME || '')) return null;
 const language = env.SMART_IA_TEMPLATE_LANGUAGE || 'pt_BR';
 if (!/^[a-z]{2}(?:_[A-Z]{2})?$/.test(language)) return null;
 return { name: env.SMART_IA_TEMPLATE_NAME, language };
}
export function eligible(row, now = new Date()) {
 const age = now.getTime() - new Date(row.created_at).getTime();
 return row.message_consent === true && row.consent_version === 'smart-ia-diagnostic-v2' && !row.is_deleted && row.notification_status === 'pending' && age >= 10000 && age <= 3600000;
}
export function recipient(phone) {
 const digits = phone.replace(/\D/g, '');
 return digits.length <= 11 ? `55${digits}` : digits;
}
export async function tick(sql, env, send = fetch) {
 const template = templateConfig(env);
 if (!template) return false;
 const rows = await sql.begin(async tx => {
  const [row] = await tx`SELECT * FROM smart_ia_submissions WHERE message_consent = true AND consent_version = 'smart-ia-diagnostic-v2' AND is_deleted = false AND notification_status = 'pending' AND created_at <= now() - interval '10 seconds' AND created_at >= now() - interval '1 hour' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1`;
  if (!row) return [];
  await tx`UPDATE smart_ia_submissions SET notification_status = 'sending', notification_attempt_at = now(), updated_at = now() WHERE id = ${row.id}`;
  return [row];
 });
 if (!rows.length) return false;
 const row = rows[0];
 try {
  const settings = await sql`SELECT key, value FROM integration_settings WHERE key IN ('EVOLUTION_API_BASE_URL','EVOLUTION_API_KEY','EVOLUTION_INSTANCE_NAME')`;
  const config = Object.fromEntries(settings.map(item => [item.key, item.value]));
  const base = config.EVOLUTION_API_BASE_URL || env.EVOLUTION_API_BASE_URL;
  const key = config.EVOLUTION_API_KEY || env.EVOLUTION_API_KEY;
  const instance = config.EVOLUTION_INSTANCE_NAME || env.EVOLUTION_INSTANCE_NAME;
  if (!base || !key || !instance) throw new Error('channel_not_configured');
  const phone = recipient(row.phone);
  const [lead] = await sql`SELECT * FROM leads WHERE whatsapp_jid = ${`${phone}@s.whatsapp.net`} AND is_deleted = false`;
  if (lead?.ai_paused || lead?.classification === 'C') {
   await sql`UPDATE smart_ia_submissions SET notification_status = 'manual_review', updated_at = now() WHERE id = ${row.id}`;
   return false;
  }
  const response = await send(`${base.replace(/\/$/,'')}/message/sendTemplate/${encodeURIComponent(instance)}`, {
   method: 'POST', headers: { 'Content-Type': 'application/json', apikey: key }, signal: AbortSignal.timeout(20000),
   body: JSON.stringify({ number: phone, name: template.name, language: template.language,
    components: [{ type: 'body', parameters: [{ type: 'text', text: row.full_name }, { type: 'text', text: row.company_name }] }] }),
  });
  if (!response.ok) throw new Error('provider_rejected');
  const result = await response.json();
  const providerId = result?.key?.id || result?.messages?.[0]?.id;
  if (typeof providerId !== 'string') throw new Error('provider_unconfirmed');
  await sql.begin(async tx => {
   const [contact] = await tx`INSERT INTO leads (whatsapp_jid,phone,push_name,responsible_name,driving_school_name,qualification_summary,funnel_stage,qualification_started,modified_by) VALUES (${`${phone}@s.whatsapp.net`},${phone},${row.full_name},${row.full_name},${row.company_name},'SMART_IA: diagnóstico recebido com autorização','agendamento_em_andamento',true,${row.modified_by}) ON CONFLICT (whatsapp_jid) DO UPDATE SET funnel_stage = 'agendamento_em_andamento', qualification_started = true, current_qualification_question = null, qualification_summary = 'SMART_IA: diagnóstico recebido com autorização', updated_at = now() WHERE leads.ai_paused = false AND leads.classification IS DISTINCT FROM 'C' AND leads.is_deleted = false RETURNING id`;
   if (!contact) throw new Error('contact_unavailable');
   await tx`INSERT INTO conversation_messages (lead_id,direction,author,message_type,body,provider_message_id,modified_by) VALUES (${contact.id},'outbound','ia','template',${`Template aprovado: ${template.name}; idioma: ${template.language}; parâmetros: ${row.full_name}, ${row.company_name}`},${providerId},${row.modified_by})`;
   await tx`UPDATE smart_ia_submissions SET notification_status = 'sent', notification_provider_id = ${providerId}, notification_sent_at = now(), updated_at = now() WHERE id = ${row.id}`;
  });
  return true;
 } catch {
  // Ambiguous provider results must be reconciled manually, never blindly resent.
  await sql`UPDATE smart_ia_submissions SET notification_status = 'manual_review', updated_at = now() WHERE id = ${row.id}`;
  console.error('Smart IA: envio pendente de revisão; nenhuma repetição automática.');
  return false;
 }
}
export async function run() {
 if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL necessária.');
 const sql = postgres(process.env.DATABASE_URL, { max: 2 });
 try { while (true) { try { await tick(sql, process.env); } catch { console.error('Smart IA: fila indisponível.'); } await delay(1000); } }
 finally { await sql.end({ timeout: 5 }); }
}
