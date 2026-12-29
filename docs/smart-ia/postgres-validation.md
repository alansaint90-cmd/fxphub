# Validação PostgreSQL — bloqueada por ausência de ambiente isolado

## Resultado efetivo

**Não foi executado PostgreSQL nem aplicada migração.** Não foi criado banco, usuário, tabela ou registro real. Não foram lidos DATABASE_URL, arquivos de segredos, dumps ou credenciais existentes. Nenhum software foi instalado.

Verificações locais: comandos postgres, initdb, pg_ctl, psql, docker, podman e wsl indisponíveis; não encontrados executáveis nos caminhos usuais de PostgreSQL, Docker ou Podman; runtime nativo disponível não contém PostgreSQL; dependências do projeto não incluem PGlite ou binários PostgreSQL. Não foi tentada conexão com nenhum serviço local existente, compartilhado ou remoto. O servidor Next anteriormente usado para UI não é evidência de banco disponível.

Sem mecanismo descartável previamente disponível, a autorização recebida proíbe instalar software ou recorrer à produção. A alternativa segura disponível continua sendo o store fictício dos testes já existentes, que **não valida SQL, tipos PostgreSQL, concorrência real ou rollback**. Não substitui a homologação solicitada.

## Revisão estática do SQL

`migration.sql` contém BEGIN/COMMIT e cria somente `smart_ia_submissions`, sem alterações no legado, extensão ou dependência de tabelas/usuários existentes. UUIDs são fornecidos pelo aplicativo. Campos de auditoria e consentimento estão presentes. Nomes de colunas e tipos correspondem ao schema Drizzle dedicado.

A migração **não é idempotente por intenção atual**: CREATE TABLE sem IF NOT EXISTS. A segunda execução deve produzir duplicate_table (42P07), abortando a transação; o cliente deve executar ROLLBACK antes de novas operações. A tabela e os registros da primeira execução devem permanecer intactos. Isso é diferente da idempotência de submissões, implementada pela chave UUID e ON CONFLICT DO NOTHING. Não adicionar IF NOT EXISTS só para suprimir erro: isso poderia ocultar uma tabela com schema incompatível.

O SQL contém CHECKs de slug e consistência do consentimento que não estão declarados no schema Drizzle atual. Antes de usar geração automática/push de schema, alinhar esses CHECKs ou manter o SQL dedicado como fonte da implantação. Nenhum db:push deve ser usado para substituir esta validação.

## Roteiro pendente — somente instância descartável autorizada

1. Disponibilizar PostgreSQL 16 isolado, com diretório/volume descartável, usuário e banco exclusivos de QA e bind somente loopback. Não reutilizar serviço ou credenciais do projeto. Confirmar identidade e isolamento antes de qualquer DDL. Definir URL de teste explicitamente no processo; não carregar .env do projeto.
2. Executar o SQL dedicado no banco vazio. Conferir information_schema/pg_constraint, tipos, nulabilidade, defaults, chave primária e CHECKs.
3. Executar novamente; exigir falha 42P07, ROLLBACK da sessão e comparação de estrutura/contagens após a falha. Não aceitar uma repetição que apague/recrie dados.
4. Iniciar Next com essa conexão exclusiva. Usar o endpoint real POST /api/smart-ia/submissions com três fixtures fictícias: origens youtube, trafego-pago e prospeccao-ativa; lavanderia de baixo volume; consentimento false e true. Conferir linhas, UTMs, slug e horário/origem do consentimento.
5. Reenviar a mesma solicitação, inclusive concorrentemente; exigir uma única linha. Mesma chave com conteúdo divergente deve retornar 409. Mesmo telefone com nova chave deve criar pedido independente.
6. Chamar somente a API de clique, sem abrir wa.me: exigir comprovante correto, primeiro timestamp preservado em repetição e ausência de qualquer registro de conversa, reunião, qualificação ou campanha.
7. No banco descartável, criar sentinelas fictícias para estruturas legadas antes dos testes e comparar depois; verificar que nenhuma consulta operacional da variante escreve no legado. Não importar qualquer dado real para criar essas sentinelas.
8. Exercitar violações de slug e consentimento; exigir rejeição pelos CHECKs. Conferir isolamento/rollback de uma execução inicial deliberadamente interrompida em outro banco QA vazio.
9. Registrar evidências sem credenciais, parar a instância e remover **somente** volume/diretório descartável confirmado como criado para o teste.

## Reversão

Falha antes de COMMIT: ROLLBACK; conferir ausência de criação parcial. Após COMMIT com dados de negócio, não fazer DROP nem exclusão física: desabilitar a entrada do novo formulário e preservar registros; preparar reversão compatível/reparo sob aprovação separada. A remoção de banco/volume só se aplica às fixtures da instância descartável de QA, após verificar sua identidade, nunca a ambiente compartilhado ou real.

## Pendência para avançar

Disponibilizar um PostgreSQL descartável local já instalado, ou autorizar separadamente sua disponibilização/instalação. Ainda são obrigatórios os testes acima antes de recomendar aplicação em produção. A migração de produção, push e deploy continuam sem autorização nesta etapa.
