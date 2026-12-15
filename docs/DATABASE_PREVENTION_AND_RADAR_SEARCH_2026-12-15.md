# Banco e busca do Radar — 15/12/2026

**Estado final:** autocomplete corrigido, publicado e conferido no domínio. Causa raiz do travamento indeterminada por lacuna de telemetria histórica. Proteção SQL preparada/testada e autorizada, mas **não aplicada**: o executor oficial recusou ambas as alternativas seguras e reverteu integralmente. SQL **NO-GO para aplicação pelo executor atual**; os oito jobs permanecem originais. O banco segue operacional na Tiny. Não apresentar esta task como prevenção definitiva concluída.

## Busca do Radar

Bug confirmado no código e na captura do responsável: `buildRadarEntries` organiza a base A–Z; o catálogo aplica `sortEntries(..., 'relevance')`, mas o autocomplete recebe a base A–Z. A política vigente exige o ranking já retornado pela RPC de cliques para ofertas nos últimos 30 dias civis de São Paulo. Empates e ranking indisponível mantêm A–Z.

## Revisão pré-implementação pelas oito perspectivas

Classificação estrutural: Radar e investigação Supabase. A revisão é feita por perspectiva, sem agentes adicionais. Escopo implementável agora: ordenar a entrada do autocomplete com o comparador existente, compartilhar a mesma lista com o destaque, validar e documentar. Investigação de banco permanece somente leitura; qualquer proposta de SQL operacional terá decisão própria antes de implementar.

| Perspectiva | Impacto | Risco | Dependência | Recomendação |
| --- | --- | --- | --- | --- |
| Produto | Busca destaca interesse real igual ao catálogo | Confundir relevância com qualidade técnica | Política vigente de cliques, ofertas válidas | Prosseguir sem nova métrica |
| CTO | Ordenação em memória com ranking já carregado | Nova RPC ou cache de preço desnecessário | Comparador compartilhado e props preservadas | Prosseguir sem consulta extra |
| IA | Nenhum prompt ou geração de produto | Atribuir causa de banco sem evidência | Distinguir telemetria pós-boot/histórica | N/A no código; preservar grounding no diagnóstico |
| Segurança | Mesmo conjunto público e fronteira SSR | Expor contagens/PII/segredos no relatório | Ler metadados/agregados, não contatos/credentials | Prosseguir sem alteração de acesso |
| UX/UI | Primeiras sugestões passam a ser relevantes | Teclado/termo digitado apontar para item errado | Manter ordem estável e filtro existentes | Prosseguir com smoke real da lista e teclado |
| CX/Operação | Busca coerente; identificar incidente sem replay | Diagnóstico acionar cobrança/envios/rotinas | Nenhum dispatch manual; SQL somente leitura | Prosseguir na investigação; produção operacional intocada |
| Growth/CRO | CTA e descoberta coerentes com relevância | Alterar URLs/links ou inventar popularidade | Rank existente, fallback honesto, SSR preservado | Prosseguir sem mudar metadata/afiliados |
| PMO/QA | Corrigir bug reproduzível e delimitar causa | Declarar prevenção absoluta/recuperação sem prova | Regressão, validate, evidência e rollback | Prosseguir localmente; aplicação de SQL exige autorização específica |

Conflito: destacar relevantes versus manter alfabética como base geral. Decisão: ordenar somente o conjunto entregue ao autocomplete e reutilizá-lo no destaque; filtros/ordenações explícitos do catálogo continuam funcionando. Não alterar `buildRadarEntries` globalmente.

Aceite: primeiras sugestões iguais ao ranking do catálogo; busca por nome preserva a ordem entre correspondências; fallback A–Z sem inventar ranking; teclado seleciona item visível; nenhum fetch extra; gate `pnpm validate`. Rollback: revert do patch de frontend, sem dados/schema a desfazer.

## Banco — evidência inicial

Histórico de cron: 00h–14h UTC sem falhas, 338 execuções por hora; tempos máximos abaixo de 5,8 s. Primeiras falhas simultâneas às 15:25 UTC (12:25 local): jobs 7, 8, 9, 10, 12 e 13 com startup timeout. Isso indica falha compartilhada para estabelecer/iniciar trabalho, sem identificar um job causador. Job 7 depois registrou statement timeout de 411,495 s; vários jobs levaram cerca de 292 s. Não atribuir esses minutos automaticamente a SQL lento: o tempo inclui espera de startup.

Logs PostgreSQL da janela 12:20–12:28 local corroboram cron normal até 12:24 e startup timeout geral a partir de 12:25. Uma entrada às 12:27:07 registra `duration: 63463.950 ms plan:`, mas a UI/raw JSON não oferece query, PID ou plano. Erro isolado de Storage `idx_objects_current_version` às 12:20:06 precede cinco minutos de cron saudável; não basta para apontá-lo como causa.

Após restart: 16 conexões observadas, zero locks em espera, fila pg_net vazia e 16 respostas HTTP 200 nos 15 minutos recentes. `pg_stat_statements.stats_since` só contém o período posterior ao boot. Metadados de tamanho de relações são válidos; `n_live_tup`/contadores recém-reiniciados não foram usados como contagem real de linhas. Nenhuma consulta executou writer, função de dispatch, captura, publicação, cobrança ou envio.

Consulta interna limitada ao Lovable solicitada para preencher exclusivamente a lacuna de telemetria histórica (CPU/RAM/OOM/IO/conexões/blockers) às 15:20–15:35 UTC. Pedido `umsg_01m9xdwq4fe19rjra4wa001w4d`, plan mode; sem autorização de implementação de plano ou mudança operacional.

## Decisão adicional antes de preparar a proteção SQL

O diagnóstico interno terminou sem telemetria da janela, consumindo 1 crédito. As fontes internas consultadas começam após o restart, divergindo da UI que ainda apresenta parte do histórico. Não há PID bloqueador, queryID ou série de CPU/RAM anterior; não declarar causa raiz determinada. Estado atual reportado: memória 67%, disco 36%, 15/60 conexões, pool 36/200, nenhum alerta registrado de esgotamento (a ferramenta exclui alertas de disco). Isso não demonstra o estado às 15:25 UTC.

Configuração somente leitura confirmou statement_timeout global de 120 s e lock_timeout desabilitado. Oito jobs chamam somente funções de dispatch, sem timeout específico no comando. Essas funções enfileiram HTTP assíncrono; a duração do HTTP é independente da permanência do comando SQL. Fontes: [PostgreSQL 17 — timeouts por statement](https://www.postgresql.org/docs/17/runtime-config-client.html), [Supabase pg_net — HTTP após commit](https://supabase.com/docs/guides/database/extensions/pg_net), [pg_cron — execução/filas](https://github.com/citusdata/pg_cron). Não confundir espera de startup com execução nem afirmar que só pode haver uma requisição HTTP em voo por job.

| Perspectiva | Impacto | Risco | Dependência | Recomendação |
| --- | --- | --- | --- | --- |
| Produto | Reduzir ocupação de recursos por dispatch lento | Um tick pode falhar e adiar trabalho | Agenda e writers preservados | Preparar proteção limitada, sem prometer erradicação |
| CTO | Comando de cada job abre transação e limita SQL a 10 s / lock a 2 s | Cancelamento não impedir freeze do host/startup | Protocolo simples PG17; teste real de timer/lock | Prosseguir localmente |
| IA | Mesmas condições e checkpoints editoriais | Repetir estágio pago após cancelamento | Não tocar claims/leases nem replay | Prosseguir sem alterar pipeline |
| Segurança | Sem schema de produto/RLS, credenciais ou funções novas no vivo | Config drift ou aplicação parcial | Comparação exata, transação, rollback conhecido | Condicionar aplicação à autorização e preflight |
| UX/UI | Nenhuma mudança visual desta proteção | Dados dependentes atrasarem um tick | Erros operacionais permanecem visíveis | N/A no layout; preservar feedback existente |
| CX | Todos os horários/canais continuam | Reenvio de e-mail incerto ou cobrança duplicada | Sem dispatch manual; enfileiramento transacional | Testar rollback sem efeito parcial; não reconciliar por suposição |
| Growth | Menos propagação de consultas travadas | Publicação agendada adiar em degradação | Sem alterar conteúdo, destino, agenda ou rank | Prosseguir apenas como contenção |
| PMO/QA | Patch operacional explícito e reversível | Alegar prevenção definitiva ou aplicar sem backup | Snapshot de configuração, ensaio isolado, smoke e aprovação | GO local; aplicação externa pendente |

Decisão: preparar `docs/sql/database-dispatch-guards-2026-12-15/forward.sql`, rollback e snapshot dos oito comandos lidos. Não promover ao journal de migrations aplicadas. O patch só envolve dispatch editorial horário/drain, alertas, newsletter, cobrança e podcast/Instagram; preserva jobid, agenda, enabled e texto da chamada. Não altera limite global, requests HTTP, conexão máxima ou tamanho Tiny. Jobs legados com comandos/credenciais inline ficam fora deste patch.

Risco aceito na proposta: em degradação, um tick será abortado mais cedo e poderá adiar trabalho; o pg_net só inicia HTTP após commit, e não há retry manual novo. Risco recusado: cortar trabalho HTTP já aceito ou reexecutar recibos incertos. Aceite local: idempotência, rollback exato, drift/missing job rejeitados atomicamente, flags/agenda preservadas, execução saudável, timeout real e lock real sem enfileiramento parcial. Rollback reverte somente os oito comandos se ainda correspondem ao patch; não sobrescreve mudança concorrente.

## Validação da busca

- 32 testes direcionados em quatro arquivos passaram: prop do autocomplete na ordem z,a quando a tem nome alfabético anterior; fallback a,z sem ranking; SSR sem sessão/favoritos privados; ordenação e repositório. O mock antigo do teste de Acompanhamento omitia hooks de navegação adicionados anteriormente; ajustado sem alterar contrato de produção.
- `pnpm --config.verify-deps-before-run=false validate`: Pass, typecheck + 71 testes do gate + build Cloudflare. ESLint sem regra exclusivamente de formatação: zero erros; `git diff --check`: Pass.
- Navegador real no build local isolado: fixtures alfabéticas Alfa/Beta/Zulu com ranks 3/2/1. Abrir busca mostrou Zulu, Beta, Alfa; digitar “Modelo” preservou essa ordem. Seta para baixo selecionou Beta; Enter navegou exatamente a `/radar/beta`. O fixture só implementa catálogo, não detalhe: a navegação foi observada pela URL, sem alegar validação do conteúdo do detalhe sintético. Nenhuma interação com CTA afiliado ou envio real.
- A alteração não adiciona dependência, fetch, cache, schema, metadata, layout ou JS. Reutiliza ordenação em memória dos dados já carregados no SSR.

## Validação da contenção SQL

`python3 scripts/test-dispatch-guards.py`: nove verificações em PostgreSQL17.11 descartável, socket privado e TCP desabilitado. Zero chamadas externas; funções de dispatch e API cron são fixtures, nenhum scheduler real. Ensaio usa protocolo simples com o comando completo, como pg_cron com libpq, sem fingir que SET dentro de função inicia um timer externo.

Passaram: aplicação sem executar jobs, preservação de ID/horário/active e job fora do escopo, idempotência do forward, dispatch saudável com limites 10s/2s, statement timeout real em 10,010s com insert local anterior revertido, lock timeout real em 2,013s, rollback exato/idempotente, rejeição atômica de drift no último job, rejeição de job ausente e proteção do rollback contra alteração concorrente. Resultados em `artifacts/database-prevention-2026-12-15/local-sql-results.json`.

Backup proporcional do escopo: `baseline.json` registra os oito comandos/IDs/agendas/flags lidos, sem credenciais; ensaio recuperou exatamente a configuração equivalente. Antes da aplicação, reler os jobs via `preflight-readonly.sql`; qualquer diferença de comando deve bloquear a operação, não ser sobrescrita. Aplicação oficial deverá registrar o migration SQL aprovado; estes arquivos em docs não são journal aplicado.

## Revisão pós-implementação

| Perspectiva | Busca | Proteção SQL local | Evidência / limite |
| --- | --- | --- | --- |
| Produto | Pass | Pass | Interesse real destacado; contenção reduz espera sem alterar decisões ou ofertas |
| CTO / Arquitetura | Pass | Pass | Sem RPC extra; build SSR e timers reais no PG; causa histórica permanece indeterminada |
| IA | N/A | N/A | Nenhum prompt/modelo/checkpoint de produto alterado ou estágio pago disparado |
| Segurança | Pass | Pass | Mesmos dados públicos; CAS, transação, backup de config e rollback ensaiado; produção SQL intocada |
| UX/UI | Pass | N/A | Autocomplete real, busca digitada e teclado corretos; SQL não muda layout |
| CX / Operação | Pass | Pass | Agendas/canais mantidos; sem replay/envios; rollback transacional provado no fixture |
| Growth / CRO | Pass | Pass | Política de rank existente; sem mudança de CTA/URLs ou conteúdo editorial |
| PMO / QA | Pass | Pass | 32 testes + gate71/build; nove verificações SQL e documentação; aplicação externa separada |

Decisão: GO para release do frontend autorizado na thread, com rollback por revert dos dois arquivos de implementação/teste. GO local para a contenção; autorização específica de produção é a etapa restante, pois altera configuração cron no banco integrado. Nenhuma publicação de frontend executa os SQL staged em docs. A contenção não impede um host congelado, falta de recursos ou falha de conexão anterior à execução; não constitui prova de correção da causa raiz.

## Aplicação autorizada e ajuste para permissões gerenciadas

O responsável aprovou explicitamente “Aplicar proteção SQL”. A primeira tentativa oficial retornou 42501/permission denied for table job, antes de qualquer alteração; sem migration criada/journal alterado. Pedido `umsg_01m9xffew8e43a7npbdyesyg58`, custo final do conector 2 créditos. A ferramenta reportou rollback integral e nenhum commit. Leitura independente confirmou usuário postgres com SELECT, sem UPDATE direto em cron.job; pg_cron1.6.4 disponibiliza cron.alter_job por API C, que verifica ownership e efetua update interno com a autoridade da extensão. Portanto o LOCK de tabela exigia permissão que o ambiente não concede ao operador.

Revisão adicional antes do ajuste local, no mesmo escopo autorizado:

| Perspectiva | Impacto, risco e dependência | Decisão |
| --- | --- | --- |
| Produto | Mesmos oito jobs e limites; nenhum objetivo novo | Prosseguir |
| CTO | Usar SERIALIZABLE no momento da configuração em vez de LOCK direto; abortar se snapshot ficar obsoleto | Condicionado a conflito real de dois clientes e API oficial |
| IA | Nenhum pipeline/modelo/replay muda | N/A |
| Segurança | Nenhum GRANT, role, owner ou bypass novo; operador usa só API permitida | Condicionado a fixture sem UPDATE direto e falha fechada |
| UX/UI | Nenhum código visual alterado nesta adaptação | N/A |
| CX | Manter horários/flags/contrato e snapshot; sem execução manual dos jobs | Prosseguir |
| Growth | Busca e afiliados já publicados ficam intactos | N/A |
| PMO/QA | Não repetir o SQL rejeitado; versão revisada precisa teste e recibo oficial | Prosseguir no mesmo escopo autorizado |

Trade-off: a transação de configuração pode falhar com erro de serialização se alguém modificar um job simultaneamente; essa falha é preferível a sobrescrever a edição. Não há retry automático. Implementar SET TRANSACTION ISOLATION LEVEL SERIALIZABLE no começo da transação, antes de qualquer leitura, nos scripts forward e rollback; a execução normal dos jobs continua com a mesma semântica anterior. Se o executor oficial não aceitar mudar o isolamento antes de ler, parar sem enfraquecer a garantia. A autorização vigente cobre os mesmos limites/rotinas; não autoriza ampliar permissões.

Ensaio revisado: 11 verificações passaram no PostgreSQL17.11, agora aplicando forward/rollback como operador com SELECT em cron.job e execução apenas da API fixture. O LOCK direto foi explicitamente recusado no teste, reproduzindo o problema observado. Um segundo cliente alterou o último job entre leitura e update: o erro de serialização preservou a edição concorrente e desfez todas as sete alterações anteriores. Timer real 10,023 s, lock 2,026 s, rollback/idempotência/drift mantidos. A API fixture usa SECURITY DEFINER para simular a atualização interna com autoridade da extensão; a extensão real usa API C, não uma função nova criada por esta task. Código pg_cron1.6.4 inspecionado; jobs alvo são do usuário postgres. Evidência em `managed-permission-sql-results.json`.

Revisão posterior da adaptação: Produto/CTO/Segurança/CX/PMO **Pass** no escopo local revisado (mesmos contratos, proteção de concorrência provada e sem permissão nova); IA/UX/Growth **N/A** nesta adaptação SQL, pois não muda modelos/interface/afiliados. A validação de produção continua pendente do recibo oficial e da leitura independente.

## Publicação da busca — confirmada

[PR183](https://github.com/Vitale-Mobilidade/vitale-mobilidade-parceiro-hub/pull/183) integrada às18:21:54UTC, merge `52d4af8225419dde0922593e2bf20c275825c1d6`. Netlify preview passou; Vercel continua com falha já observada antes e não é o hosting operacional. Gate Cloudflare local passou.

Deployment `080ca2fd-0bf7-5b46-a7cd-908bc155b2a2` solicitado após confirmar sincronização do SHA. O domínio levou alguns minutos para servir a nova implantação: o primeiro smoke ainda tinha o ID anterior e foi corretamente tratado como pendente. Header de produção passou a conter o novo ID; navegador real recarregado confirmou sugestões V20 Ultra Max, V9 Max, VL20, V29 Pro, V8 Pro no topo, iguais ao catálogo por relevância. Digitar “V8” manteve V8 Pro, V8 Ultra S, V8 Pro S antes de outros modelos correspondentes, em vez de priorizar Sabor por alfabética. Nenhum envio/favorito/CTA comercial foi acionado.

A publicação do frontend está concluída. A restrição inicial da migration não desfez essa entrega; SQL operacional segue com verificação própria. Nenhum segundo deploy será feito por documentos ou pelo journal da proteção.

## Bloqueio final da proteção SQL — 15:43 local

A versão revisada foi encaminhada no pedido `umsg_01m9xfyjbcegraecbkh1sxznr3`. A ferramenta oficial retornou25001 — SET TRANSACTION ISOLATION LEVEL must be called before any query: a própria ferramenta consulta o journal na transação antes de executar o SQL. Sem opção de isolamento no início, não há como manter esta garantia por essa via. Recibo final do conector: 1 crédito; sem migrationID, arquivo, commit ou journal criado. Não houve terceira tentativa nem remoção da proteção contra concorrência.

Leitura independente às18:43:09UTC (15:43 local) confirmou os oito comandos/digests/IDs/agendas/flags inalterados. Banco com20conexões e zero locks em espera;54execuções naturais nos10min anteriores, zero falhas. Isso confirma saúde pontual da operação preservada, não eficácia de uma proteção que não foi aplicada; não representa auditoria de recibos de mensagens/cobranças.

O ensaio final reproduziu também o wrapper exato da limitação: BEGIN; SELECT1 antes do SQL autorizado causa o mesmo erro e deixa todos os jobs intactos. **12 verificações locais aprovadas**, incluindo controle de permissões, wrapper gerenciado, conflito real, timers10,026s/2,039s e rollback. Resultado em `final-sql-results.json`. Esses testes comprovam a contenção em uma transação suportada e a recusa segura no executor atual, não uma alteração de produção.

Os testes iniciais não reproduziam duas restrições do executor gerenciado; ambas foram identificadas na aplicação e incorporadas ao ensaio. A autorização do responsável permanece válida para a proteção proposta, mas não concede permissões extras nem torna seguro ignorar concorrência. [Registro técnico para o provedor](sql/database-dispatch-guards-2026-12-15/PROVIDER_BLOCKER.md), preparado sem envio a terceiros, descreve a capacidade necessária e a lacuna do incidente original.

Créditos do agente Lovable nesta investigação/ação: diagnóstico histórico1 + primeira tentativa2 + revisão1 = **4 créditos**, conforme metadados finais do conector. Não são as tarifas horárias de Cloud. Sem resize ou mudança do plano Tiny. O deploy do frontend não aplicou SQL e não foi repetido por causa desta recusa.

## Gate final e condições de entrega

| Perspectiva | Frontend publicado | Proteção em produção | Evidência / condição |
| --- | --- | --- | --- |
| Produto | Pass | Fail | Busca atende ao pedido; contenção autorizada ainda não está ativa |
| CTO / Arquitetura | Pass | Fail | SSR/rank preservados; executor não oferece os locks/isolamento exigidos |
| IA | N/A | N/A | Sem alteração de produto de IA ou replay |
| Segurança | Pass | Pass | Recusas com rollback, nenhuma permissão ampliada, dados/configuração preservados |
| UX/UI | Pass | N/A | Ordem e busca digitada corretas no domínio; SQL não muda interface |
| CX / Operação | Pass | Fail | Operação atual saudável, porém prevenção adicional não implantada; sem disparos manuais |
| Growth / CRO | Pass | N/A | Links/URLs/política de relevância mantidos; sem reivindicar receita |
| PMO / QA | Pass | Fail | Frontend tem recibo e smoke; SQL carece de aplicação oficial bem-sucedida |

Os Fail bloqueiam exclusivamente o release da contenção SQL; não foram contornados nem convertidos em consenso. Resultado: **frontend alterado, validado e publicado; investigação concluída com causa indeterminada; proteção preparada e bloqueada externamente**. Próxima ação depende de o provedor suportar transação oficial com isolamento definido antes das leituras, operação atômica de comparação de configuração ou aplicação interna autorizada com journal. Não há fundamento para declarar Small necessária ou prometer ausência de recorrência.

Gate de fechamento no checkout consolidado `0cb82a2`: `pnpm --config.verify-deps-before-run=false validate` **Pass** (typecheck,71testes, build Cloudflare), `git diff --check` **Pass**. O ensaio SQL final12 também passou. Nenhum gate de build foi usado para considerar resolvida a recusa de aplicação SQL.
