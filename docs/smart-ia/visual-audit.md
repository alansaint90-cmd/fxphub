# Auditoria visual local do FXP Hub

Referência somente leitura: `atende ai ct luiz roca/sistema/src/styles/atende-pro.css`, camada final importada pelo layout real; Inter local do mesmo layout. Não foram copiados conteúdo de negócio, identidade, configurações ou dados de clientes.

Tokens mapeados: primária #7425e8, hover #4e12c4, sidebar #190b3d/#28105c, fundo #f7f6fc, texto #171329, borda #e6dff5, raios 12/16 px, fonte Inter variável. Cards, inputs, tabelas, botões e sidebar adaptados em `src/app/fxp-visual.css`.

## Verificação por tela

Todas as 12 entradas reais da sidebar foram abertas por clique em 1440 e 390 px, após login fictício interceptado. Todas as chamadas `/api/` foram respondidas pelo teste; URLs externas bloqueadas. Nenhum login, leitura ou escrita em produção.

| Tela | Verificação e ajuste |
|---|---|
| Dashboard | Cards, métricas, tabelas, sidebar e busca; sem erro JS ou overflow da página |
| Funil | Kanban: corrigido overflow da página no celular, mantendo rolagem interna |
| Conversas | Console e estado vazio; sem erro JS ou overflow |
| Clientes | Entrada/listagem em estado vazio; sem erro JS ou overflow |
| Agenda | Painel/calendário; largura total e tokens comuns |
| Tarefas | Filtros/listagem; tabela com rolagem interna no celular |
| Captação de Lead | Corrigida largura de uma coluna, sobreposição dos cards, superfícies e abas |
| Propostas | Entrada/editor existente; largura total e controles comuns |
| Customer Success | Painel e componentes existentes; largura total |
| Implantações | Quadro com rolagem interna no celular |
| Financeiro | Indicadores/listagem; rolagem interna no celular |
| Integrações | Campos e grupos; largura total, sem executar teste de envio ou salvar configuração |
| Diagnóstico Smart IA | Teste separado em 375 px: três origens, consentimento, idempotência e destino ausente. Sem API legada ou navegação WhatsApp real |

Capturas e medidas: pasta local de artefatos `hub-audit`, com `audit.json` e uma imagem por módulo/largura. Teste reproduzível: `tests/hub-visual.browser.mjs`, variável `SMART_IA_ARTIFACT_DIR` para a pasta de saída. Servidor local na porta 3107.

## Limites

Os cenários do Hub usam principalmente estados vazios e mocks. Não comprovam todos os detalhes de registros preenchidos, modais de edição, permissões de usuários ou integrações reais. Nenhum fluxo de gravação foi exercitado. As frases de conexão que aparecem nas capturas são textos do produto reagindo a respostas simuladas, não evidência de banco conectado.

Não foi encontrado modo escuro implementado nem no CSS real da referência nem no Hub (busca por dark, escuro, data-theme e prefers-color-scheme). O tema permanece claro com sidebar escura; não foi criado alternador ou tema escuro fictício.

TypeScript passou. O teste Smart IA passou com 10 casos. Alterações pré-existentes no CRM e conectores foram preservadas. Sem migração, push, deploy, publicação ou mensagens.

## Acabamento: marca e navegação mobile

A marca FXP mantém desenho e cores, agora com suporte branco neutro na sidebar para tornar legível o trecho preto XP. O menu mobile segue a solução real de `atende-pro.css` (max-width 768px): faixa horizontal rolável, botões de largura automática e altura mínima de 44px. Os grupos internos do Hub usam `display: contents` apenas no mobile para formar uma única faixa, sem remover links. Sidebar com altura automática e menos de 240px no teste em 390px. Desktop mantém navegação vertical.

Cada entrada identifica a página ativa com `aria-current="page"`. O teste percorre os 12 módulos usando foco e Enter, verifica foco visível e ausência de overflow da página, além de renovar capturas em 1440 e 390px. Nenhuma autenticação real ou API de produção é usada.
