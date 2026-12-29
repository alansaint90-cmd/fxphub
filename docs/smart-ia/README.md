# Diagnóstico Smart IA — implementação local

Variante independente: `/formulario/diagnostico-smart-ia`. Não muda o questionário, score, dados, rastreamento ou destino do legado de autoescolas. Não publica nada nem envia mensagens.

## Teste local

Instalar dependências sem scripts de inicialização. Iniciar **somente** `next dev` (não `npm start`, que executa scripts de banco). Para uma sessão de QA sem qualquer banco, definir `DATABASE_URL=postgres://isolated:isolated@127.0.0.1:1/never_connect`. O teste de navegador intercepta as duas rotas Smart IA e usa os mesmos handlers HTTP com armazenamento em memória. Nenhum registro real é criado.

Links locais (porta usada no QA: 3107):

- Tráfego pago: `http://127.0.0.1:3107/formulario/diagnostico-smart-ia?origem=trafego-pago&utm_source=meta&utm_medium=paid_social&utm_campaign=smart-ia`
- YouTube: `http://127.0.0.1:3107/formulario/diagnostico-smart-ia?origem=youtube&utm_source=youtube&utm_medium=video&utm_campaign=smart-ia`
- Prospecção ativa: `http://127.0.0.1:3107/formulario/diagnostico-smart-ia?origem=prospeccao-ativa&utm_source=prospeccao_ativa&utm_medium=outbound&utm_campaign=smart-ia`

O formulário preserva `origin` e as cinco UTMs, separadamente do identificador fixo `form_slug`. Não usa Pixel, remarketing, cookie Meta ou eventos de conversão. Abrir a página não faz chamada de captação nem grava visualização/conversa.

## Persistência e idempotência

Tabela dedicada `smart_ia_submissions`, definida em `src/lib/smart-ia/schema.ts`. `migration.sql` é proposta **não executada**, fora da pasta de migrações automáticas. Não rodar `db:push` para aplicar esta alteração: uma aplicação futura precisa revisar e aprovar o SQL dedicado. Antes de operação real, executar somente a migração aprovada no ambiente autorizado.

O UUID do pedido é a chave primária idempotente, não o telefone. O banco usa `ON CONFLICT DO NOTHING`; o servidor compara hashes de conteúdo e de comprovante, retornando 409 se uma chave for reutilizada com outros dados. O navegador retém a mesma chave e o mesmo conteúdo durante retries e recargas na mesma aba, em `sessionStorage`. Nova solicitação em outra sessão é um pedido distinto, mesmo com o mesmo telefone. Não existe deduplicação global de pessoas pelo telefone.

Consentimento de mensagens: checkbox opcional, desmarcado; autorização específica sobre o diagnóstico, sem consentimento de marketing implícito. Registra booleano, texto/versão e, quando concedido, origem e horário do servidor. Nenhum processo consome essa autorização para envio automático nesta etapa.

Clique: `/api/smart-ia/click` exige UUID + comprovante secreto aleatório; só grava `whatsapp_clicked_at`, uma vez, após submissão existente. Não grava mensagem, conversa, consulta, qualificação, reunião ou conversão. Não usa `lead_forms`, `lead_form_events` ou `conversation_messages`.

## Pendências antes de uso real

- Aprovar e aplicar posteriormente a migração dedicada; não foi aplicado schema local ou remoto nesta etapa.
- Confirmar número comercial apropriado para este diagnóstico e configurar **no servidor** `SMART_IA_WHATSAPP_NUMBER` em formato internacional (somente dígitos ou `+`) e `SMART_IA_WHATSAPP_VERIFIED=true`. Sem ambos válidos, salva a solicitação e exibe o botão desabilitado com aviso. Não utiliza número legado.
- O encaminhamento abre `wa.me` com texto genérico sobre Smart IA; não envia mensagem. O bot legado só atende o gatilho de autoescolas: atendimento humano ou futuro roteamento Smart IA precisa ser decidido separadamente. Não encaminhar ao bot legado supondo atendimento automático multi-segmento.
- Não há integração administrativa desta tabela no painel legado; a aprovação de um painel próprio fica para próxima etapa.
- Sem banco preparado, um envio real local retorna indisponibilidade, sem fingir sucesso. Para QA, executar os testes com store fictício.

## Checks

`npm run typecheck`

`node node_modules/vitest/vitest.mjs run tests/smart-ia.test.ts --pool=threads --maxWorkers=1 --minWorkers=1`

`SMART_IA_PLAYWRIGHT_MODULE=<caminho absoluto para playwright/index.mjs> node tests/smart-ia.browser.mjs` (sintaxe de variável conforme shell; servidor Next na porta 3107).

O teste de navegador usa dados fictícios, bloqueia todas as URLs externas e valida UI mobile, três origens, baixo volume, consentimento, idempotência e destino ausente. Não comprova execução real do SQL PostgreSQL, recebimento de WhatsApp ou produção.

## Resultado desta etapa

- TypeScript: passou.
- Smart IA: 9 testes de handlers/contrato passaram.
- Navegador: três origens em 375 px, lavanderia de baixo volume, consentimento opcional, salvamento antes do CTA, reenvio/recarga, recuperação de resposta perdida e pendência de destino. Escritas simuladas em memória; solicitações externas bloqueadas.
- Suíte Vitest geral: 26 passaram e 3 falharam em `tests/fausto-objections.test.ts`, por textos esperados divergirem de `src/lib/crm/objections.ts`. Ambos permanecem idênticos ao HEAD; não são regressões desta variante. Nenhuma correção no legado foi incluída.
- Questionário, regras e APIs de captação legados permanecem idênticos ao HEAD. A edição já existente na confirmação de reunião do CRM e a pasta `connectors/` foram preservadas.
- Nenhuma migração, push, publicação, cadastro real ou envio de mensagem foi realizado.
