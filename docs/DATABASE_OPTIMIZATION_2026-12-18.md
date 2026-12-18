# Consultas e rotinas — 18/12/2026

Estado: otimização implementada e validada na [PR186 draft](https://github.com/Vitale-Mobilidade/vitale-mobilidade-parceiro-hub/pull/186). Produção preservada enquanto a diferença de um destinatário continua sem conciliação individual.

## Conciliação antes da mudança

Edição18/12: campanha general sent, submetida06h56m09 e concluída06h56m53 UTC−3; ID Resend96d6ed64-a3cc-4629-8359-42510425b97f.217 destinatários sincronizados,216 recibos distintos email.delivered. Um destinatário ativo/consentido ainda sem recibo; não reenviar. Settings enabled=true,last_errorNULL,retry_untilNULL,lease livre. Alerta resend_network às06h45m45 explica uma falha de transporte durante a janela, sem provar o motivo de todos os26min de atraso. Ausência de bloqueio DB agora não prova estado histórico às06h30.

Banco às15h00:29 conexões,zero bloqueios,shared_buffers256MB,mesmo início17/12 às10h45m34 do Mini confirmado ontem. Estatísticas pg_stat_statements continuam desde15/12 às17h54UTC, inclusive após resize; não atribuir todo acumulado ao Mini. CPU/memória/IO atuais ainda não medidos por SQL.

## Diagnóstico e escopo

Base ativa origin/main821b1a2 (mesma confirmada no Lovable). Top acumulado: dispatch_youtube_editorial_tick4398 chamadas/398,62ms média; claim_price_alert_emails4326/156,66ms; get_price_tracker_catalog4990/129,15ms; instagram_carousel_sources12975/33,03ms; get_radar_offer_click_ranks_30d4801/65,38ms. Não somar esses tempos como uso deCPU.103713 leituras individuais de editorial_articles pela mesma chave(id/video/status), coerentes com até24 tentativas por ciclo de reposição do Instagram. O código repete24 pares de consultas artigo/transcrição e pagina metadados em50 por vez. Plano EXPLAIN sem executar: view ordena/junta ~221 artigos e203 vídeos, com filtro btrim(transcript) por leitura. Índices essenciais de histórico, ranking e oferta já existem; seq scan em203 linhas não justifica índice por si só.

Decisão: lotes de quatro artigos/transcrições para candidatos de reposição, preservando a ordem e elegibilidade, sem cache entre ticks. A leitura individual manual continua igual. A revalidação de revisão/título depois do render e o RPC de stage/reserva continuam individuais. Expandir página de metadados50→250, com mesmo teto1000 e validação fail-closed. Não alterar SQL, schema, índices, cron, leases, público, newsletter, ofertas ou regras de seleção.

## Revisão prévia — estrutural (integração editorial/Supabase)

| Perspectiva | Impacto | Risco | Dependência | Recomendação |
| --- | --- | --- | --- | --- |
| Produto | Menos consultas mantendo fila e datas | Confundir preparo com melhoria publicada | Evidência de queries e mesmos critérios | Prosseguir localmente |
| CTO | Lotes limitados por tick, sem cache durável | Resultado parcial ou pares trocados | Validar arrays, erro e identidade exata | Prosseguir com testes de falha/paridade |
| IA | Mesmo caption/render e orçamento | Render de versão desatualizada | Revalidar revisão após render e preservar checkpoint pago | Sem IA real em testes |
| Segurança | Mesmo service_role e view | Cruzar artigo/vídeo ou expor transcrição | DTO interno limitado, sem grants novos | Falhar fechado |
| UX | Mesmas fontes e estados | Ordem de fontes diferente | Preservar ordenação existente | Sem mudança visual |
| CX | Menos round trips por reposição | Concorrer com entrega não conciliada | Um recibo newsletter pendente | Preparar local; bloquear release até conciliação |
| Growth | Mesma curadoria/deduplicação | Repetição ou publicação sem elegibilidade | Gates de stage/reserva/delivery intactos | Prosseguir sem mudar links/SEO |
| PMO/QA | Diff pequeno e reversível | Falso ganho de latência/banco sem medição | Testes de contagem/limites/concorrência e validate | PR draft; gate produtivo condicionado |

Trade-off: cada lote lê dados de até4 fontes antes de tentar a primeira; isso reduz consultas em ciclos que precisam pular fontes sem carregar24 transcrições de uma vez. Snapshots são só do tick corrente; não se promete atualização instantânea durante render. CAS final e elegibilidade atual do stage preservam a segurança já existente. Aumentar página de metadados amplia payload pequeno em troca de menos scans; teto1000 permanece. Otimizações de ranking/preço/dispatch ficam condicionadas a evidência adicional e paridade SQL, sem repetir migrations recusadas.

Aceite: preservar seleção/ordem e número de reservas, rejeitar lote parcial/erro/par trocado, manter CAS diante de edição concorrente, reduzir queries ao percorrer candidatos rejeitados, manter limites de geração e fila. pnpm validate obrigatório. Rollback: reverter commit de código e reimplantar somente editorial-admin; nenhuma restauração de dados nem reenvio.

## Resultado

Implementados instagram-preparation-sources.ts e integração em queueNextInstagramSingle: duas consultas limitadas por lote de quatro fontes. Dedupe/ordem continuam em findSources; pares artigo/vídeo exatos e status publicado conferidos, erros/duplicação/resposta não-array bloqueados. Fonte retirada permanece ausente no mapa e bloqueia ao ser alcançada, sem invalidar candidatas anteriores. Preparação manual continua usando a leitura individual. Edição após a leitura do lote impede stage/reserva pelo CAS de revisão/título original, exercitado em teste. Nenhum snapshot compartilhado entre ciclos nem payload de transcrição público novo.

Evidência dirigida: oito fontes rejeitadas exigiam16 leituras iniciais de artigo/transcrição e agora exigem4 (75% menos nesse trecho). Com24 candidatas esgotadas, limite matemático48→12; não é uma medição de redução deCPU/latência global. Fila cheia continua sem leituras/render extras; geração paga continua limitada/checkpointada. Teste de300 fontes com250 excluídas preservou ordem e reservou exatamente as três seguintes, em duas páginas de metadados. Páginas maiores podem ler mais metadados no caso curto; lote pequeno de corpos limita a memória.

Validações finais:42 testes dirigidos em4 módulos aprovados; Deno check --cached-only --no-config para os dois módulos Edge aprovado; ESLint dos dois arquivos novos aprovado, e regras semânticas dos dois arquivos legados alterados aprovadas com a regra de formatação desativada para evitar reformatação ampla preexistente; git diff --check aprovado. pnpm validate aprovado: TypeScript,71 testes e build cliente/servidor. Dependências instaladas pelo bun.lock atual com frozen-lockfile e ignore-scripts, via Bun1.3.5 temporário; manifesto e lockfile não alterados. A primeira cópia local tinha TanStack anterior ao HEAD; foi substituída antes da validação final. Log local /tmp/vitale-database-validate-2026-12-18.log. Nenhuma suíte geral extensa, load test, IA real ou envio foi acionado.

## Conciliação e saúde finais

UI do Lovable em18/12 às15h10 confirmou Mini · 2-core ARM shared · 1GB RAM e armazenamento0,72GB/2GB; nenhuma hora com pressão deCPU/Memory/Disk nas últimas24h. Esse sinal é mais recente e prevalece sobre o texto histórico do agente Lovable, que ainda dizia Tiny após a recusa do cartão antigo; o resize de17/12 foi realizado no gerenciamento nativo e verificado independentemente.

Última hora:338 execuções cron succeeded,zero failed,nenhuma consulta ativa acima de5s. Zero campanhas não finais nos estados submitting/submitted/sending/uncertain. O painel da newsletter confirmou processamento concluído,217 destinatários locais,216 entregas e0 falhas. A consulta fresca de métricas Resend às15h10 retornou216 enviados,216 entregues,41 abertos,2 com clique. Portanto não há evidência de216 entregues+um SMTP necessariamente pendente; há uma diferença de um destinatário local sem confirmação de envio/entrega. UI individual confirma um cadastro elegível sem confirmação; a causa não foi determinada. Preservar ledger e não reenviar. Sem credencial Resend server-side no ambiente local; não extrair secrets produtivos ou usar chamadas de escrita para tentar conciliar. Falta distinguir exclusão do provedor, ausência de evento ou diferença do snapshot antes de encerrar essa pendência.

Otimizações de dispatch/preço/ranking: índices relevantes já existem; manter RPCs e horários atuais. Acumulado desde15/12 não mede pressão atual, e o EXPLAIN da view pequena não prova necessidade de novo índice. Não criar índice/cache, reduzir frequência, aplicar guards ou reescrever SQL sem plano/paridade e recuperação proporcionais. Esta entrega reduz round trips comprovadamente redundantes sem assumir que corrigiu a causa do incidente de15/12 ou do transporte Resend de18/12.

## Revisão posterior

| Perspectiva | Status do corretivo local | Evidência e condição produtiva |
| --- | --- | --- |
| Produto | Pass | Mesmas datas/seleção/limites; escopo de leitura apenas |
| CTO | Pass | Lotes limitados e sem cache entre ticks; Deno check e testes |
| IA | Pass | Mesmo caption/render/checkpoint e testes de limite pago |
| Segurança | Pass | Identidade exata, status, duplicação e erros validados; sem permissões novas |
| UX | Pass | Sem UI nova; metadados ordenados e paginação exercitados |
| CX | Pass local | Sem disparo/reenvio; release retido pela diferença de um recibo |
| Growth | Pass | Mesma curadoria/ordem/dedupe; sem oferta/SEO/link alterado |
| PMO/QA | Pass local |42 dirigidos+validate71+tipos/build/Deno/lint; NO-GO produtivo nesta rodada |

Decisão final: GO para revisão do diff em PR draft; NO-GO para merge/deploy nesta rodada, respeitando a condição de conciliação do agendamento. A pendência não foi tratada como falha comprovada de entrega nem resolvida por alteração de contato/supressão. Nenhum migration, restart, resize, escrita DB, alteração de cron, deploy, merge ou geração paga editorial feito nesta rodada. Rollback permanece reverter o commit e implantar só editorial-admin quando houver release autorizado/liberado. Ganho produtivo ainda não medido porque não publicado.

## Passagem única de conciliação no ambiente integrado

O ambiente local não possui conexão server-side do Resend. Para não encerrar a investigação só com a lacuna local, foi feita UMA solicitação operacional de leitura no Lovable, message_idumsg_01ma55rfwdfcb9qf35sc8bbtf5. Escopo explícito: GETs mínimos no conector já integrado, sem editar pacote/código, publicar, alterar dados ou reenviar. Alternativa local insuficiente; consumo estimado pequeno. Retorno terminal:2,2 créditos (o texto do agente ainda indicava estimativa parcial1,8). Nenhuma IA de conteúdo, chamada de envio ou migração foi acionada.

O conector confirmou broadcast sent às09h56m53UTC. O contato faltante está unsubscribed=false e no segmento correto;217 e-mails locais distintos, sem duplicação e sem outros eventos individuais. Criação do contato no Resend ocorreu em18/12 às09h41m09UTC, apesar do consentimento local de16/12. Isso sugere investigar propagação/elegibilidade do público no provedor, mas não prova por que foi omitido. GET do broadcast não devolve totais;216/216 vem da consulta fresca de métricas do painel. A leitura não comprovou supressão por bounce/reclamação nem recibo individual; a causa permanece aberta e o contato não foi reenviado.

Cron da newsletter rodou entre06h30 e06h55 com execuçõesSQL de0,01–0,03s. As respostasHTTP daquela janela já foram purgadas (mais antigas disponíveis12h15UTC), impedindo reconstrução completa do atraso. O agente não encontrou alerta nas tabelas member_operation_alerts/integration_logs; isso NÃO invalida o registro confirmado por esta auditoria em editorial_audit_logs: newsletter_alert_sent/code=resend_network às09h45m45UTC. Não atribuir o atraso ao banco nem garantir causa única.

Às15h15m33:216 recibos,zero campanhas não finais,enabled=true,last_errorNULL e lease livre. Lovable.latest_commit_sha continua821b1a2 e agentFinished=true, confirmando ausência de alteração de código por essa inspeção. PR186 head de código9540f8f; preview Vercel/Netlify e Header rules aprovados, Pages/Redirect rules neutros. Estes previews não implantam a Edge Function de produção. Agendamento pontual desta execução deve ser removido no fechamento; a pendência de conciliação e release fica explícita na PR, sem nova rotina recorrente.
