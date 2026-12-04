# Continuidade das janelas do Radar — 04/12/2026

Pedido explícito: manter gráfico contínuo também em 7 e 14 dias; o último preço conhecido deve sustentar a linha até o registro seguinte. Classificação estrutural (Radar). O backfill L10 → Scooter já está no banco: não repetir nem criar verificações diárias retroativas. Base operacional `6b93c0e`; implementação local isolada.

## Revisão prévia das oito perspectivas

| Perspectiva | Impacto | Risco | Dependência | Recomendação |
| --- | --- | --- | --- | --- |
| Produto e Estratégia | Continuidade do último preço conhecido em todas as janelas do detalhe | Confundir continuidade com confirmação de preço | Pedido explícito e distinção no tooltip | Prosseguir |
| CTO e Arquitetura | Carregar referência anterior antes do recorte da janela, só na composição visual | Alterar rankings, cobertura ou banco | Manter métricas analíticas padrão e dados persistidos; testes de regressão | Prosseguir com função de apresentação separada |
| IA e Agent Engineering | Nenhum modelo/grounding novo | Referência carregada ser tratada como observação | Pontos carregados permanecem `missing`, com referência de origem | Prosseguir |
| Segurança | Nenhuma permissão, integração ou dado pessoal afetado | N/A para dados privados | Frontend puro, sem serviços novos | Prosseguir |
| UX/UI | Linha desde o início da janela e régua útil mesmo com preço estável | Exibir data nova como verificação real | Tooltip “último preço conhecido”, data original; nota curta | Prosseguir |
| CX e Operação | Resolve a inconsistência percebida sem reprocessar sync | Afirmar preço verificado em dias ausentes | Zero novas verificações, contadores e cobertura preservados | Prosseguir |
| Growth e CRO | Leitura consistente do preço nos filtros | Qualificar oferta sem evidência | Classificação continua exigindo dias reais e cobertura; oferta/CTA intactos | Prosseguir |
| PMO e QA | Correção limitada e reversível de UI | Regressão de SSR, filtros, dias constantes ou séries novas | Casos Scooter, sem âncora, sem dados, série estável, input imutável e validate | Prosseguir após testes |

## Decisão consolidada e trade-offs

Expandir a série visual com o último fechamento conhecido, inclusive quando está antes do início da janela. Cada dia carregado mantém `verification: missing`, zero execuções, data de origem e timestamp de verificação original; nunca carregar para trás antes do primeiro preço conhecido. Régua e variação da apresentação podem usar esse valor de referência. Classificação, cobertura e contagem de dias verificados continuam baseadas apenas em observações reais. Consumidores analíticos/rankings permanecem com o cálculo padrão sem preenchimento. A nota e o tooltip explicam o significado da linha.

Conflito com a política anterior de lacunas: a regra de apresentação é atualizada pelo pedido explícito; a ausência de verificação permanece nos dados e na qualidade, mas deixa de apagar o último preço conhecido da visualização. Não há preço inventado, nova observação, alteração de sync/banco/RPC, nem preenchimento retroativo de `bike_price_daily`.

Critérios: 7/14/30 da Scooter têm referência R$ 6.323 até 02/12 e R$ 6.174 a partir de 03/12; datas e preços reais intactos; linha não começa antes do primeiro registro; preço único produz linha e régua com valores; cobertura e dias verificados não aumentam; testes dirigidos e pnpm validate passam. Rollback: reverter apenas os arquivos frontend deste patch. Publicação/merge dependem de autorização específica conforme guardrails; nenhuma será executada automaticamente. Custo externo adicional previsto: nenhum; preparação e testes locais.

## Resultado local e evidências

`continuousDailyMetrics` compõe a série do detalhe com origem explícita. Mantém o cálculo analítico padrão para rankings e preserva a classificação real da janela; as referências só participam da leitura visual de faixa/variação. Dias carregados permanecem `missing`, sem execuções novas e sem mínimos/máximos intradiários herdados de outro dia. Tooltip informa último preço conhecido, data de referência e timestamp original; fechamentos reais mantêm seu rótulo. Régua de preço constante mostra valores, sem faixas coloridas de oportunidade nem mensagem de insuficiência.

43 testes dirigidos aprovados (continuidade/recorte/qualidade/classificação, datas sem âncora, preço constante, fuso, gráficos, rankings, indisponibilidade e render SSR do painel). `pnpm validate` aprovado: TypeScript, 71 testes do gate e build. `git diff --check` e ESLint das regras de código dos sete arquivos TS/TSX passaram. O lint com regra de formatação global aponta divergências Prettier herdadas nos componentes existentes; não foi feita reformatação ampla desses arquivos. Os dois arquivos novos de testes estão formatados com Prettier.

Smoke no navegador, rota real local `/radar/scooter`, usando o leitor público existente: 7 dias mostra linha de 28/11–04/12 e régua R$ 6.174–R$ 6.323; 14 dias mostra 21/11–04/12 com a mesma faixa; 30 dias continua disponível. Clique em 25/11 abre tooltip “Último preço conhecido: R$ 6.323”, “Referência de 19/11/2026; sem nova verificação neste dia” e última verificação original de 19/11 às 09:07. Nenhum preço foi escrito no banco; não houve publicação nem clique no afiliado durante o smoke.

## Revisão posterior das oito perspectivas

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Mesma regra para os três filtros do detalhe, sem exceção hardcoded Scooter |
| CTO e Arquitetura | Pass | Âncora antes do recorte, caminho analítico padrão preservado, TypeScript/build e regressão de rankings |
| IA e Agent Engineering | Pass | Nenhum dado/modelo novo; origem da referência explícita e missing preservado |
| Segurança | Pass | Sem alteração de banco, RLS, sessão, dados privados ou integrações |
| UX/UI | Pass | Linha e régua conferidas em 7/14; tooltip diferencia referência e fechamento, testes de preço estável |
| CX e Operação | Pass | Nenhuma execução diária inventada, sync e histórico persistido intactos |
| Growth e CRO | Pass | Classificação continua baseada em fatos; preço atual e destino afiliado preservados |
| PMO e QA | Pass | 43 testes dirigidos, validate com 71 testes/build, smoke e rollback restrito |

Conflito residual: o traço é continuidade do último preço, não prova de disponibilidade em cada dia; tooltip e nota deixam a diferença visível. Sem risco material não mitigado. **GO técnico local; aguardando autorização específica para integrar e publicar o frontend.** Rollback de release: reverter o commit deste patch e republicar a versão anterior; nenhum rollback de banco é necessário. Nenhum uso de créditos de agente Lovable/IA nesta preparação. A publicação pelo hosting existente pode usar a quota normal de build, sem contratação ou recarga.
