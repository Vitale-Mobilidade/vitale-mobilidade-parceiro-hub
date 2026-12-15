# Impedimento no executor oficial — não aplicado

Projeto Lovable: 638f4032-8ff8-45dd-b03b-e69c0c064154.
Supabase integrado: ipectfejftfcikvozoyu, PostgreSQL17.6.1.105, pg_cron1.6.4, instância Tiny.
Este texto é um registro técnico; não foi enviado a suporte ou terceiros.

## Operação autorizada e preparada

Configurar apenas command de oito jobs existentes para que cada dispatch SQL use statement_timeout10s e lock_timeout2s, preservando IDs, agenda, active, chamadas, privilégios e fila HTTP. forward.sql, rollback.sql e baseline.json neste diretório. Não são migrations aplicadas.

## Impedimentos comprovados

1. Executor oficial de migration recusou o LOCK TABLE cron.job com42501. O papel postgres tem SELECT na tabela, não UPDATE; operações de configuração permitidas usam cron.alter_job, que verifica ownership e atualiza internamente como dono da extensão.
2. Versão revisada usa SERIALIZABLE, sem LOCK direto e sem GRANT novo. O executor oficial recusou com25001: SET TRANSACTION ISOLATION LEVEL must be called before any query. Ele já consulta o journal dentro da mesma transação antes do SQL da migration.
3. Ambas as tentativas tiveram rollback integral, nenhum migrationID/journal/arquivo criado. Leitura independente confirmou os oito comandos originais, agendas e flags iguais. Não houve dispatch manual, dados comerciais alterados ou resize.

## Capacidade necessária ao provedor

Fornecer isolamento SERIALIZABLE no início da transação oficial, antes das consultas do journal; ou uma operação oficial de configuração cron com comparação atômica do comando anterior e rollback integral. Outra possibilidade é aplicação interna autorizada do SQL aprovado com os privilégios do dono da extensão, mantendo journal e recibo oficial, sem conceder privilégios adicionais ao cliente.

Não resolver removendo a checagem de concorrência, elevando a conta da aplicação ou alterando o journal manualmente. O ensaio local confirma que o wrapper atual falha fechado, e que uma transação correta rejeita um segundo escritor concorrente sem sobrescrever sua edição.

## Incidente original e lacuna histórica

15/12/2026: até15:24UTC cron normal; a partir de15:25UTC múltiplos jobs falham em startup timeout. Restart oficial único pedido17:49UTC recuperou o serviço. Logs internos disponíveis começam após17:52–17:55UTC; a UI ainda apresentou parte do histórico anterior, sem PID/plano completo/bloqueador. Solicitação adicional possível ao provedor: identificar origem do congelamento e recuperar telemetria de CPU/RAM/IO/conexões/transações na janela15:20–15:35UTC. Não foi demonstrada insuficiência de capacidade da Tiny.
