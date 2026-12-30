# Confirmação autorizada do Smart IA

O startup de produção agora executa `scripts/ensure-smart-ia-schema.mjs` depois dos scripts existentes, antes de iniciar o Next e o worker. Cria a tabela exclusiva se ausente, sob transação e lock, e acrescenta somente nela os campos de processamento de notificação. O Docker inclui o SQL necessário. Isso prepara o salvamento no próximo deploy; não foi executado no banco real durante o desenvolvimento.

Consentimento v2: guarda texto, versão, número, data do servidor e origem. Não inclui marketing. Apenas novos envios v2 autorizados entram na seleção; autorizações v1 não são reinterpretadas retroativamente.

O worker verifica a fila a cada segundo. Tenta o primeiro contato a partir de 10 segundos após persistência, até uma hora depois. Tempo de rede/provedor pode aumentar a entrega. Não existe garantia de recebimento exatamente aos dez segundos.

## Configuração obrigatória de produção

Confirmar que a instância Evolution configurada no Hub é **WHATSAPP-BUSINESS oficial**, com template aprovado. Não ativar sobre uma sessão QR/Baileys. Sem confirmação e template, não há disparos nem fallback para texto livre.

Variáveis adicionais no EasyPanel (não contêm credenciais):

```
SMART_IA_AUTOMATION_ENABLED=true
SMART_IA_OFFICIAL_CHANNEL_VERIFIED=true
SMART_IA_TEMPLATE_NAME=nome_real_do_template_aprovado
SMART_IA_TEMPLATE_LANGUAGE=pt_BR
```

Os parâmetros BODY, nesta ordem, são nome e empresa. Proposta de texto para submeter à aprovação do provedor:

“Olá, {{1}}! Aqui é a FXP Assessoria. Recebemos o diagnóstico da {{2}}. Podemos conversar sobre o agendamento de uma demonstração? Se não quiser mais mensagens, responda SAIR.”

O nome acima é um placeholder e não deve ser usado como se houvesse template aprovado. O template e a modalidade da instância não foram verificados remotamente nesta etapa. A autorização do formulário não elimina riscos de bloqueio ou substitui aprovação de template.

## Duplicação e continuidade

UUID de submissão continua idempotente. O worker reivindica a linha com lock/SKIP LOCKED e muda pending para sending antes de chamar o provedor. Rejeição/timeout/resultado ambíguo vira manual_review, sem retry cego. Um crash durante sending exige reconciliação manual; não retornar a pending sem conferir o provedor. Não é prometida entrega exactly-once, pois envio externo e transação PostgreSQL não são atômicos.

Só após confirmação com identificador do provedor registra mensagem outbound (tipo template), prepara o lead para agendamento_em_andamento e habilita continuidade pelo webhook Evolution existente. Não inventa mensagem inbound. Preserva pausa manual e bloqueia lead C para revisão humana. SAIR no contexto SMART_IA pausa a IA e preserva o histórico. Identificação do contato usa o telefone normalizado/JID existente no CRM; submissões continuam tendo identidade própria por UUID.

É necessário que os callbacks da instância oficial atinjam o webhook configurado do Hub. Não foi feito teste externo de entrega, callback, pausa, reunião real ou migração PostgreSQL. Essa ativação depende de configuração e validação do canal em produção.

O esquema de teste não foi aplicado em PostgreSQL real nesta etapa. Tests em memória e testes de política não substituem a verificação da migração e das permissões do usuário do app no EasyPanel.
