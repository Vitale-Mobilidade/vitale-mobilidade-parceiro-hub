# Entrada do site — diagnóstico e otimização de 15/12/2026

**Estado atual:** frontend publicado; restart único da mesma Tiny concluído e recuperação conferida em produção em 15/12/2026 às 14:57 (America/Maceio). Home, Radar, detalhe, Conteúdos e Quiz responderam 200 com conteúdo real. Não houve upgrade para Small.

## Contexto e evidência inicial

Projeto operacional: Lovable `638f4032-8ff8-45dd-b03b-e69c0c064154`, GitHub `Vitale-Mobilidade/vitale-mobilidade-parceiro-hub`. Base local isolada: `ff0f8ef`; o checkout de referência não é substituto do projeto ativo.

Duas leituras GET públicas e limitadas em 15/12: Home 200 com TTFB de 8,228 s e 6,381 s; Radar 503 com TTFB de 6,615 s e 6,545 s, `Retry-After: 120`, `Cache-Control: no-store`. Não são métricas de campo nem medição de LCP. Seis RPCs públicas distintas ultrapassaram 10 s sem resposta. Pela conexão do próprio Lovable, `get_database_status` confirmou `enabled: true`, `stack: supabase`; uma consulta somente leitura a `now()` foi recusada antes da execução com `503 database_unreachable`, indicando banco inacessível, possivelmente sobrecarga ou reinício. Não há evidência suficiente para distinguir essas causas. Nenhum dado foi alterado.

O código aguarda catálogo/ranking, índice editorial e classificados em `src/routes/index.tsx` antes de devolver a Home. O loader raiz aguarda até 5 s pelo catálogo dos vídeos do rodapé em todas as rotas públicas aplicáveis. Assim, até conteúdo estático fica retido. No Radar, catálogo e disponibilidade determinam o status HTTP; esse contrato precisa continuar bloqueante. A indisponibilidade do banco exige investigação operacional separada: otimizar HTML não recupera o banco.

## Governança — pré-implementação

Classificação **estrutural**, pois altera entrega SSR e consumo de dados públicos. Revisões realizadas pelas oito perspectivas, sem delegação; aplicadas skills Vitale de Produto, Arquitetura, IA, Segurança, UX/UI, CX, Growth/SEO e PMO/QA.

| Perspectiva | Impacto | Risco | Dependências | Recomendação |
| --- | --- | --- | --- | --- |
| Produto | Entrada utilizável antes dos cards dinâmicos | Ocultar conteúdo por fallback permanente | Preservar todos os blocos e CTAs | Prosseguir com streaming dos blocos, sem remover conteúdo |
| CTO | Retirar await do caminho crítico da Home e vídeos globais | Stream/hidratação incompatíveis; status tardio | Await/Suspense nativos e smoke do build real | Condicionado a HTML inicial rápido e conteúdo final SSR correto |
| IA | Nenhum prompt, modelo ou grounding alterado | Inferir preço sem banco | Usar exclusivamente leitores existentes | Prosseguir, sem modelos pagos nem geração |
| Segurança | Mesmas funções e projeções públicas | Serializar conteúdo privado em promises | Apenas dados públicos já retornados nos loaders | Prosseguir; sem cache de sessão nem escrita/RLS |
| UX/UI | Topo/atalhos disponíveis durante consultas | Salto de layout e carregamento sem feedback | Fallbacks acessíveis com espaço reservado | Condicionado a inspeção mobile e desktop |
| CX | Site navegável durante falha de banco | Confundir mitigação com recuperação do backend | Comunicar incidente e preservar estados de indisponibilidade | Prosseguir sem sync, mensagens ou mudança de operação |
| Growth/SEO | Conteúdo dinâmico permanece renderizado no servidor | Cards virarem exclusivamente client-side; 503 virar 200 | Stream final contém dados; Radar mantém status | Condicionado a prova SSR e metadata preservada |
| PMO/QA | Mudança isolada e reversível | Medir só TTFB e prometer recuperação | Antes/depois local com latência controlada; regressões e validate | Prosseguir localmente; publicação só autorizada especificamente |

### Conflitos e decisão consolidada

- Entrega imediata versus dados completos na primeira parte da resposta: usar streaming SSR nativo, mantendo dados no HTML final e feedback enquanto aguardam. Não trocar SSR por fetch somente no navegador.
- Catálogo de vídeos duplicado entre raiz e rota: compartilhar somente a leitura concorrente no repositório existente; manter TTL e fallback já existentes. Não criar cache de preços, novo writer ou retry automático contra banco indisponível.
- Radar depende de dados para escolher 200/404/503: preservar esse loader bloqueante; otimização raiz ajuda rotas saudáveis, mas não mascara falha de dados.
- Escopo: Home e vídeos opcionais do rodapé, deduplicação concorrente de vídeos, testes direcionados e evidência local. Dependência: build e streaming do runtime atual.
- Aceite: topo/CTAs no primeiro chunk sem aguardar RPCs; blocos finais completos em SSR saudável; falhas degradam como antes; sem chamada duplicada de vídeos concorrentes; typecheck, testes direcionados e `pnpm validate` aprovados.
- Fora de escopo: recuperar/reiniciar/redimensionar banco, mudar plano, SQL/RLS/dados, CDN/DNS, deploy, migração de rotas ou preços artificiais.
- Rollback: reverter somente os arquivos desta branch e republicar versão anterior mediante autorização. Base `ff0f8ef`. Nenhuma migration ou rollback de dados necessário.

## Implementação e validação

Implementação local concluída; evidências e revisões abaixo. Nenhum deploy, merge, resize ou consumo de créditos de agente Lovable executado.

## Verificação de capacidade: Tiny versus Small

A pergunta adicional do responsável foi investigada separadamente. Inspeção somente leitura no projeto Lovable confirmou:

- Instância atual **Tiny**, CPU compartilhada, **até 0,5 GB RAM**; região US East (Ohio).
- Opções visíveis: Mini com 2-core ARM shared/1 GB RAM; **Small com 2-core ARM shared/2 GB RAM**. Não equivaler esses nomes aos planos de uma conta Supabase externa.
- Aviso global e no Database: **Your app is under high load / Seu app está sob alta carga**. O histórico exibe uma solicitação de investigação de Database Pressure em 13/12 que foi cancelada; isso não autoriza repetir a solicitação paga.
- Contraponto: todos os segmentos de CPU/Memory/Disk das últimas 24 h estavam como **No pressure detected**; armazenamento exibia **Storage usage unavailable**. Não há medição válida de ocupação, conexões ou consultas pesadas: nova tentativa SQL somente leitura também foi recusada antes de executar (`503 database_unreachable`). Não atribuir a falha definitivamente a RAM, CPU, disco cheio, falta de índice ou volume de dados.
- No painel de analytics dos últimos 7 dias, LCP p75 **5,08 s em 1.124 carregamentos**, INP p75 160 ms e CLS p75 0,042; a Home aparece como a rota de conteúdo principal mais lento. Esses são dados de campo anteriores à alteração, abrangendo várias páginas, e não o resultado local abaixo.
- O diálogo de instâncias não apresentou estimativa de custo nesta sessão. Foi fechado por Cancel; nenhuma instância selecionada/aplicada, nenhum botão Resolve/Ask Lovable acionado.

Parecer: **GO condicionado para considerar capacidade maior**, sem compra autorizada. Small oferece 4× o teto de memória do Tiny observado, mas isso não demonstra que resolve o incidente. Distinguir capacidade de processamento de espaço ocupado. Conferir custo, estado do serviço, pressão/conexões e consultas quando houver acesso; se necessário escalar como mitigação operacional, registrar custo e comparar saúde/TTFB/RPCs após a mudança. A configuração atual não foi alterada.

Fontes oficiais consultadas em 15/12: [Performance e capacidade](https://docs.lovable.dev/features/database-performance), [status do Lovable](https://status.lovable.dev/) (operacional na consulta, sem descartar falha específica do projeto). A documentação recomenda verificar consultas e recursos antes de dimensionar; resize custa mais por hora e provoca breve interrupção. Permite reduzir instância posteriormente; expansão de storage segue regra distinta.

## Resultado implementado

- Home: loader devolve promises independentes; `Await`/`Suspense` transmitem os blocos de bikes, resumo Radar, artigos e classificados sem reter hero, navegação, atalhos ou calculadora. Não há consulta de substituição no cliente.
- Rodapé: apenas os cards de vídeos aguardam a leitura. Texto, links e demais seções seguem no HTML inicial. Fallbacks com `role=status` e espaço mínimo reservado, fora da primeira dobra.
- Vídeos: uma única chamada em andamento compartilhada por loaders concorrentes; TTL e fallback existentes preservados. Falha não fica gravada como catálogo vazio, permitindo recuperação na próxima leitura.
- Sem alteração nos loaders/status de Radar, preços/ofertas, links afiliados, metadata/canonical, autenticação, writers, SQL, RLS, jobs ou integrações.

### Validação local

O probe em `artifacts/site-entry-performance/preview-probe.mjs` executa o worker gerado pelo build em Node, substitui fetch por fixtures públicas locais e bloqueia outras saídas de rede. Não é infraestrutura de hospedagem nem teste do Cloud real. Execução: `node artifacts/site-entry-performance/preview-probe.mjs "$PWD"`; falha: prefixar `PROBE_FAIL=true PROBE_DELAY_MS=7000`. Consumir com User-Agent de navegador para exercitar streaming: o framework espera o documento completo para bots/curl padrão. O cliente de teste foi compilado com URL pública `https://test.invalid` e analytics/heatmap desativados, para inspeção sem coleta real.

| Cenário | Resultado |
| --- | --- |
| Build anterior, RPCs saudáveis com atraso de 1.200 ms | Home TTFB 1,435 s; total 1,439 s |
| Build otimizado, mesmo atraso, navegador | Início frio: Home TTFB **0,130 s**, total 1,338 s; processo aquecido: 0,016 s / 1,218 s. Bikes, artigos e vídeos presentes no HTML final |
| Build otimizado, RPCs não respondem antes dos timeouts, início frio | Home 200, TTFB 0,144 s; total 6,136 s; hero presente, sem preço inventado |
| Mesmo cenário de falha, Radar | **503**, `Retry-After: 120`, `Cache-Control: no-store`, total 6,185 s; indisponibilidade preservada |
| Navegador real local | Desktop e 390×844; blocos resolvidos após streaming, menu mobile abre e CTAs permanecem; sem overflow horizontal ou erros/warnings no console |

Não transformar os milissegundos locais em promessa de latência de produção: houve mocks, sem internet, e o total dos dados segue dependente do serviço. A comparação inicial de 1,435 s inclui início frio; os 0,016 s usam processo aquecido. O cenário de falha acima comprova também o primeiro HTML independente dos timeouts em início frio.

- Testes direcionados: **32 aprovados**, cobrindo streaming inicial, artigos independentes das bikes, HTML final e falha sem preços fictícios; deduplicação/recuperação de vídeos; publicidade; relevância e catálogo Radar.
- `pnpm --config.verify-deps-before-run=false validate`: **Pass**, typecheck + 71 testes do gate + build Cloudflare. A opção impede reinstalação automática de dependências existentes; não remove nenhum passo do script validate. Uma execução inicial sem essa opção parou na reinstalação automática por build scripts do esbuild; os executáveis já instalados passaram no build. Nenhum manifest/lockfile foi mudado.
- ESLint sem a regra exclusivamente de formatação (`prettier/prettier`): zero erros; permanece um warning preexistente de fast refresh em `site-ui.tsx`. O lint integral dos arquivos já tinha formatação divergente no código-base; formatados novos testes e trechos alterados, sem refazer arquivos inteiros.
- `git diff --check`: Pass. Nenhuma suíte extensa foi executada.

## Governança — pós-implementação

| Perspectiva | Status | Evidência ou justificativa |
| --- | --- | --- |
| Produto e Estratégia | Pass | Topo e jornadas mantidos, todos os blocos chegam quando dados estão disponíveis; nenhum preço inventado em falha |
| CTO e Arquitetura | Pass | Build real comprova streaming e conteúdo final SSR; unitário prova compartilhamento e recuperação da leitura de vídeos |
| IA e Agent Engineering | N/A | Nenhuma geração, modelo, prompt ou grounding alterado |
| Segurança | Pass | Mesmas projeções públicas e fronteiras servidor; sem cache de sessão, secret novo, alteração de Auth/RLS ou escrita produtiva |
| UX/UI | Pass | Desktop/mobile 390 px, menu e CTAs acessíveis, sem overflow; fallbacks anunciados; console sem erros |
| CX e Operação | Pass | Writers/rotinas intactos; falha 503 de Radar mantida; incidente de banco e lacuna de capacidade registrados separadamente |
| Growth e CRO | Pass | Dados ainda em HTML do servidor, metadata/URLs intactas; sem perda de CTA ou redirecionamento afiliado; sem alegar melhoria de campo não medida |
| PMO e QA | Pass | 32 testes direcionados, 71 do gate, typecheck/build e smoke saudável/falha; branch isolada e rollback conhecido |

### Fechamento

**GO local; publicação pendente de autorização específica.** A otimização está validada localmente e não recupera o banco. O incidente continua sendo uma pendência operacional concreta. O salto visual dos blocos inferiores ao resolver será acompanhado em produção após eventual publicação; não há CLS novo medido em campo. Para publicar, autorizar integração desta branch à main e publicação de frontend no mesmo Lovable; para resize, aprovar separadamente a capacidade, custo e breve interrupção após confirmar estimativa. Reverter os sete arquivos de implementação/teste mais o teste novo restaura o comportamento anterior, sem rollback de dados.

## Release autorizado e incidente de backend — 15/12/2026

O responsável autorizou explicitamente implementar e publicar as correções nesta thread e confirmou que os problemas são a lentidão e o Radar indisponível. Escopo de publicação: o frontend já validado nesta branch, integrado à main do mesmo projeto Lovable. Isso não autoriza aplicar resize pago, migrations/RLS ou writes de dados. O upstream avançou somente com `.lovable/plan.md`, documento de cotação; foi integrado sem mudar os arquivos testados. A cotação foi obtida por uma consulta ao agente Lovable que consumiu 1 crédito e retornou apenas tarifas internas aproximadas, não cotação garantida (Tiny0,08/Small0,17crédito por hora ativa).

Nova checagem antes do release: Home200/TTFB7,077s, Radar503/7,086s, Conteúdos503/6,343s, Quiz200/5,971s, Ferramentas200/5,616s, Conta200/0,293s após redirect. A conexão do Lovable continuou recusando SQL antes da execução com503/database_unreachable.

Inspeção read-only em More > Developer > Logs revelou evidência concreta no PostgreSQL: múltiplos `canceling statement due to statement timeout`; crons8/10/12/13 com `job startup timeout`; esperas de ShareLock em transações e dispatchers demorando cerca de17,4s. Isso confirma degradação generalizada do backend, incluindo rotinas e páginas públicas, sem demonstrar isoladamente falta de RAM, disco cheio ou um único SQL culpado. Não foram alterados crons, dados ou políticas; não houve reprocessamento/envio de mensagens. Logs de servidor corroboram aborts nas RPCs públicas de catálogo, artigos e vídeos.

Decisão das oito perspectivas: Produto/UX/Growth aprovam publicar a mitigação de entrada já validada; Arquitetura e CX mantêm a recuperação do banco como incidente separado e proíbem declarar Radar recuperado só pelo deploy; Segurança mantém as fronteiras e a ausência de writes; IA é N/A; PMO/QA aprovam release do frontend com autorização atual, diff conhecido, os testes existentes aplicáveis e rollback por revert do patch, mantendo o incidente em aberto até prova de recuperação. Nenhum risco material novo ficou sem mitigação. O próximo registro deve incluir PR/commit, implantação e smoke real; se o banco permanecer falhando, reportar explicitamente a pendência operacional.


## Publicação concluída e condição atual

- [PR182](https://github.com/Vitale-Mobilidade/vitale-mobilidade-parceiro-hub/pull/182) integrada em15/12/2026 às17:43UTC; merge `1ba0f0ec8bc43ebb7eb89aac79592dc14788c537`.
- Lovable sincronizou esse SHA antes da publicação. Deployment `a3042ef1-cf8e-53f9-b5e7-d08c69f4fe4f`; UI confirmou **Your website was updated**. O header real `x-deployment-id` em vitalemobilidade.com corresponde à implantação; Home contém os fallbacks de streaming publicados.
- Smoke real: Home200/TTFB0,993s/total6,655s, Ferramentas200/TTFB0,758s/total5,623s. O total ainda espera o encerramento dos blocos de dados; o HTML inicial é entregue antes disso. Radar continua503/6,748s, coerente com o incidente de banco; não declarar corrigida a disponibilidade de dados. Resultados brutos em `artifacts/site-entry-performance/production-results.json`.
- Preview Netlify da PR182 passou. Vercel falhou também na PR181 anterior e não é o hosting operacional escolhido; não foi alterado. O gate local Cloudflare e o release Lovable possuem evidência própria.
- Uma rodada curta de diagnóstico interno Lovable consumiu **2 créditos**. Metadados: Tiny ativa/não pausada; probes isoladas de autenticação157ms e banco55ms, mas **autenticação→banco falhou por timeout**. Métricas de CPU/RAM/IO/espaço/conexões/reinícios indisponíveis e sem alertas de esgotamento48h. Isso não comprova falta de capacidade. A ferramenta interna oferece restart da instância atual como menor tentativa de recuperação, com alguns minutos de interrupção e sem resize ou alteração da tarifa Tiny; não foi executado. A ferramenta não informa cobrança específica do restart.
- Apesar de solicitado somente diagnóstico, o agente Lovable gravou um registro em `roadmap.md` (`c461a10`) e salvou uma atualização automática de `previewAuthStorage.ts` (`29f5618`). O diff foi inspecionado: IDs do broker passam a usar crypto e respostas exigem a origem e a janela pai. São commits posteriores à implantação; **não foram republicados por esta task**. Não restaurar o arquivo gerado manualmente nem confundir esses commits com recuperação do banco.
- Situação de entrega: frontend **alterado, validado e publicado**. Backend **incidente operacional confirmado**, com recuperação ainda pendente. Não houve resize, schema/RLS, pausa/restart, mudança de jobs ou envio manual de mensagens. A autorização de publicação foi cumprida; a próxima ação de infraestrutura pede autorização específica conforme guardrails.

Revisão final do frontend: Produto/Arquitetura/Segurança/UX/CX/Growth/PMO **Pass** para o escopo publicado, IA **N/A**, com as provas de build/streaming/produção acima. O incidente de backend é uma pendência existente não resolvida pelo patch, explicitamente comunicada; o release não é apresentado como conclusão de toda a recuperação.

Gate de fechamento reexecutado após sincronizar os commits automáticos posteriores: `pnpm --config.verify-deps-before-run=false validate` **Pass** (typecheck,71 testes e build); `git diff --check` **Pass**. Não houve segunda publicação por causa da atualização documental ou do código automático de preview.

## Recuperação autorizada — restart da Tiny

O responsável respondeu **“pode”** à proposta específica de reiniciar a Tiny, após informar motivo, impacto, risco médio, custo, validações e ausência de rollback do restart. Autorização limitada a uma tentativa de restart oficial da própria instância; não autoriza resize, mudança de tarifa, pause/resume alternativo, migrations/RLS, dados, reprocessamentos, mensagens ou novo deploy. Classificação **estrutural/operacional**, pois afeta temporariamente o backend existente.

### Revisão prévia e decisão do restart

| Perspectiva | Impacto | Risco | Dependências | Recomendação |
| --- | --- | --- | --- | --- |
| Produto | Recuperar dados do Radar e jornadas existentes | Indisponibilidade breve sem garantia de recuperação | Recibo real e smoke de consultas | Prosseguir com autorização atual |
| CTO | Reinício oficial da mesma Tiny | Conexões/transações interrompidas; problema persistir | Ferramenta oficial, status e health após restart | Uma tentativa, sem alternativa automática |
| IA | Sem alteração de IA de produto | Diagnóstico virar geração/reprocessamento | Limitar ferramenta ao restart/health | N/A no produto; não acionar pipelines |
| Segurança | Mesmas configurações, chaves e políticas | Requisições interrompidas | Não modificar dados, RLS, secrets ou acesso | Prosseguir com escopo limitado |
| UX/UI | Recuperar carregamento de dados | Estado temporário de indisponibilidade | Preservar feedback e status HTTP atuais | Prosseguir, verificar retorno real |
| CX/Operação | Retomar backend existente | Jobs em andamento interrompidos, resultados incertos | Idempotência existente; nenhum replay/manual send | Prosseguir sem reprocessar operações |
| Growth/CRO | Recuperar Radar/artigos e respostas públicas | 503 continuar até estabilizar | Conferir status/conteúdo reais, sem fabricar 200 | Prosseguir condicionado ao smoke |
| PMO/QA | Executar ação aprovada e verificar | Declarar sucesso apenas por solicitação aceita | Recibo/status terminal, health, consultas e rotas | Prosseguir; não repetir se falhar |

Trade-off: interrupção breve autorizada frente à falha persistente já observada; não há aumento de plano como efeito colateral. Aceite: recibo de restart concluído, instância Tiny preservada, comunicação auth→banco saudável e consultas públicas reais de volta. O frontend publicado permanece o mesmo. Rollback: restart não tem desfazer; preservar dados/configuração e escalar ao provedor se a tentativa falhar. Pedido operacional encaminhado ao Lovable: `umsg_01m9xd5vrzej5amm9cezmqr36p`, thread main; aguardar resultado na mesma tarefa.

### Conclusão do restart e verificação independente

O Lovable concluiu a tarefa com status `completed`: restart aceito às 17:49 UTC e backend saudável às 17:56 UTC (14:56 em America/Maceio). Uma única operação, mesma Tiny, sem resize/pausa. Health do provedor: auth→banco 1.645 ms, auth 149 ms, banco 161 ms, memória 63%, disco 41%, conexões 16/60, clientes do pool 31/200; nenhum alerta de esgotamento nas últimas 48 h. A tarefa consumiu **1 crédito Lovable**; não houve mudança da tarifa da instância. Recibo resumido em `artifacts/site-entry-performance/restart-receipt.json`.

Conferência independente: `SELECT now(), pg_size_pretty(pg_database_size(current_database()))` voltou a responder pela conexão integrada, às 17:57 UTC, retornando banco de **411 MB**. Este valor é tamanho do banco PostgreSQL, distinto de memória RAM e do percentual de disco informado pelo provedor.

| Página | HTTP | Primeiro HTML | Resposta completa |
| --- | --- | --- | --- |
| Home | 200 | 0,741 s | 1,399 s |
| Radar | 200 | 1,839 s | 3,723 s |
| Radar / V9 Max | 200 | 1,940 s | 2,529 s |
| Conteúdos | 200 | 1,820 s | 2,421 s |
| Quiz | 200 | 2,564 s | 2,839 s |

GETs públicos limitados, sem teste de carga; tempos pontuais, não LCP de campo nem garantia permanente. Evidência em `artifacts/site-entry-performance/restart-production-results.json`. O HTML contém bikes/preços reais no Radar e na Home, detalhe da V9 Max e links de artigos no índice. Navegador real confirmou Radar com histórico, preços, 48 modelos registrados e 35 ofertas monitoradas; filtro “Até R$ 5.000” selecionou 3 bikes correspondentes. Não houve escrita nem interação com alertas, favoritos, newsletter ou ofertas externas.

Não houve nova mudança de código, commit automático Lovable ou segundo deploy no restart: origin/main permaneceu `00cf1b2`. O `pnpm validate` já aprovado após a última mudança de código continua aplicável; sem repetir suíte idêntica para uma operação de infraestrutura. O teste necessário desta etapa foi health, SQL e smoke público. Os registros de incidente aberto acima são históricos e ficam superados por esta recuperação verificada.

### Revisão pós-operação pelas oito perspectivas

| Perspectiva | Status | Evidência / limite |
| --- | --- | --- |
| Produto | Pass | Jornadas públicas alvo voltaram com dados reais; nenhum escopo comercial alterado |
| CTO / Arquitetura | Pass | Restart único terminal, Tiny preservada, health e SQL recuperados; causa raiz de travamento ainda não isolada |
| IA | N/A | Nenhum modelo, prompt ou pipeline de produto alterado |
| Segurança | Pass | Sem schema/RLS/secrets/configuração ou escrita manual de dados; somente leituras de verificação |
| UX/UI | Pass | Radar renderizado com preços/histórico e filtro funcionando em navegador real |
| CX / Operação | Pass | Backend restabelecido; nenhum replay, envio ou declaração sobre recibos de campanhas/jobs não auditados |
| Growth / CRO | Pass | Rotas públicas 200 e conteúdo SSR, sem alteração de URLs ou links afiliados |
| PMO / QA | Pass | Autorização, recibo, custo real, gate anterior e smoke independente documentados |

**Decisão consolidada: recuperação confirmada e entrega autorizada concluída.** A evidência atual não justifica tratar upgrade para Small como requisito para resolver este incidente. Não foi demonstrado esgotamento de capacidade; se houver recorrência, será necessário medir carga/locks/queries antes de escolher a próxima ação. Não há alteração a reverter nesta etapa; nenhum risco material novo ficou sem mitigação.
