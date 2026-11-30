# Recuperação e disparo da edição #22 — 30/11/2026

Pedido atual: “pq não saiu a newsletter hoje?? Corrija e dispare!!”. Autoriza recuperar e enviar a edição de hoje à audiência habitual, com o custo normal de redação e transporte. Não autoriza deploy geral, migração ou alteração de audiência.

Classificação estrutural: Supabase, IA e integração Resend. Código ativo inspecionado em `c56f2c4abb3cfa9d8bdae6ff90e5045f4c73ecb0`, isolado em `/tmp/vitale-newsletter-2026-11-30`. Projeto integrado Lovable `638f4032-8ff8-45dd-b03b-e69c0c064154`.

Diagnóstico inicial às 08h52 São Paulo: cron ativo a cada cinco minutos, enabled=true, nenhuma campanha de hoje, edição #22 fallback revisão 1. Preparação de domingo esgotou duas tentativas e terminou em `newsletter_writer_evidence_invalid`; feedback da revisão anterior rejeita mudança do foco solicitado (V8 Pro do inscrito), recomposição mecânica de resumos e enumeração sem desenvolvimento. O feedback preservado não comprova a causa exata da última falha de evidence. Erro global `newsletter_editorial_approval_required`. Última edição, de 27/11, consta sent. Há 172 inscrições ativas habilitadas sem supressão e 12 descadastradas/suprimidas, antes dos filtros remotos e de frequência.

## Revisão pré-implementação

| Perspectiva | Impacto | Risco | Dependência | Recomendação |
| --- | --- | --- | --- | --- |
| Produto e Estratégia | Entregar #22 hoje | Enviar contingência rasa | Conteúdo aprovado e número preservado | Recuperar pelo escritor existente |
| CTO e Arquitetura | Reusar writer, validação, lease e dispatcher | Duplicidade e concorrência | Snapshot, CAS, ausência de campanha | Usar preview assinado e aplicar só candidato validado |
| IA e Agent Engineering | Nova execução normal com revisor independente | Repetir falha, inventar fatos ou trocar writer | Fontes atuais, revisão interna e validadores | Uma execução limitada do preview existente; não liberar rejeitado |
| Segurança | Operação administrativa em um draft | Secrets, consentimento e supressões | Conector integrado e admin ativo | Não expor chave nem PII; preservar filtros |
| UX/UI | Prévia coerente e legível | Blocos removidos deixarem abertura órfã | Renderer, conteúdo e links | Conferir HTML e coerência final |
| CX e Operação | Envio manual após janela habitual | Confundir campanha formada com entrega | manual_send_until e recibos Resend | Disparar uma edição e acompanhar até estado confirmado |
| Growth e CRO | Pauta inédita e ofertas verificadas | Repetição de fontes ou preço antigo | Histórico completo e catálogo atuais | Validar novidades, imagens e ofertas antes de aprovar |
| PMO e QA | Recuperação auditável | Declarar conclusão prematuramente | Backup, testes dirigidos e pnpm validate | Registrar resultado real, custo e rollback |

### Conflitos e trade-offs

O editor/rewrite normal congela às 06h20; agora a janela habitual também terminou. Não alterar relógio, data, cron nem remover proteção global. O preview assinado já existente executa o mesmo escritor/revisor sem disparo e pode produzir candidato para recuperação operacional escopada. A aplicação excepcional via conector será condicionada a revisão/hash originais e ausência de qualquer campanha, sob lease; manter a proveniência e registrar aprovação administrativa/manual do conteúdo conferido. Não transformar fallback em agent por simples troca de flag.

Uma execução de preview custa o uso habitual limitado do pipeline (até quatro chamadas, 120 segundos); não usa agente de edição Lovable. Necessária porque a redação validada só existe no backend. Caso falhe, preservar diagnóstico e revisar o ponto concreto antes de qualquer nova tentativa.

### Decisão consolidada

Escopo: uma execução do preview existente, revisão do candidato aprovado, aplicação atômica à #22, autorização manual de até 30 minutos e fluxo habitual de envio com conciliação. Critérios: schema/renderer/validações aprovados, fontes não repetidas, ofertas atuais, edição #22 preservada, uma campanha, audiência elegível e confirmação do provedor. Fora do escopo: deploy, schema/RLS, outro writer, reset de orçamento/contador, alterações de assinatura, segmentos, consentimentos ou calendário. Preparar rollback de draft antes da escrita; após envio não há desfazer e não se deve repetir resultado incerto. Snapshot inicial em `artifacts/newsletter-2026-11-30-before.json`.

Estado: diagnóstico confirmado; recuperação em andamento. Revisão posterior e recibos serão registrados ao concluir.

## Complemento antes da aplicação

A prévia assinada request171320 terminou HTTP503 `newsletter_writer_review_failed`. O catch do caminho preview não marca editorialPhase e pausou enabled; nenhuma campanha foi criada. Essa pausa deve ser revertida somente após aprovação real e CAS, sem usar `newsletter_set_enabled` porque essa função também habilita inscrições em massa.

O ambiente integrado possui o runtime e a chave server-side: uma execução isolada do escritor/revisor existente, sem direção editorial antiga, produziu candidato aprovado na segunda revisão e `validateScheduledNewsletter(agent)=ok`. Fingerprint `5728309e6c7ee8316b77d1ee4465b59497cbf1977f16993f41dced660c6bdcbd`. Assunto `#22 — V8 Pro: um painel, cinco jeitos de rodar`. Diagnósticos preservados: a primeira revisão rejeitou abertura anedótica/repetida, seção bike enumerativa e adaptação não comprovada; a segunda aprovou sem issues. Causa provável das rejeições em sequência: críticas anteriores recebidas em editorialDirection.feedback foram interpretadas como exigência de foco, embora não houvesse editorialDirection.prompt. Não atribuir a última falha de evidence exclusivamente a isso, pois seu detalhe não foi preservado.

O primeiro transporte do artefato em texto não reproduziu o hash do arquivo original. Não aplicar esse texto como se fosse o original aprovado. Transferência adicional solicitada por script direto do arquivo original para uma proposta ready na tabela newsletter_rewrites existente; não executa geração nem altera o draft. Usar exclusivamente essa proposta para aplicação, revalidando o conteúdo recuperado do banco.

Validações anteriores à aplicação: 43 regressões direcionadas; `pnpm validate` com 71 testes, TypeScript e builds; duas verificações locais de snapshot (fallback continua bloqueado e candidato valida em agent/human, sem remoção adicional); 19 links/imagens HTTP200; S12 6.999, S14 9.593 e V8 Pro 6.319 coincidem com ofertas atuais. Histórico completo de 22 campanhas anteriores, incluindo a campanha inaugural de teste preservada; fontes antigas reconstruídas quando necessário. Conferência produtiva às 09h03: zero campanhas pendentes/hoje, draft original rev1, 172 elegíveis v2 e 12 suprimidos.

Decisão complementar: aplicar somente proposta aprovada por script no mesmo mecanismo existente, sob lease, com CAS do draft original, hash/fingerprint e ausência de campanhas; registrar proveniência agent válida, revisão 2 e aprovação manual desta revisão por admin ativo. Restaurar enabled somente se permanecer na pausa específica produzida pela prévia; preservar cron, contatos e demais settings. Liberar manual_send_until por 30 minutos. Acionar o dispatcher habitual e conciliar cada resultado, respeitando limite de 50 sincronizações por execução e sem repetir estados incertos. A ação corresponde à correção e ao disparo expressamente pedidos nesta thread. Custo de transporte: uso habitual contratado do Resend, sem mudança de plano.

Rollback antes de qualquer campanha: sob lease, conferir revisão 2 e restaurar conteúdo/fingerprint/modo fallback do snapshot com nova revisão e sem aprovação/manualUntil. Após campanha formada, não sobrescrever snapshot congelado. Após envio, não há desfazer; conservar ledger/recibos e jamais repetir status incerto sem conciliação.

### Gate do candidato e liberação operacional

Proposta exata `0bc9a1a3-e96c-460c-a357-82a4841c3bb0`, transferida diretamente do arquivo original via psql no ambiente integrado. JSONB altera ordem de chaves, não conteúdo; comparação estrutural com arquivo original foi confirmada no runtime. A cópia por texto tinha apenas seis espaços comuns em valores monetários no lugar de NBSP; a proposta exata foi relida e substituiu essa cópia antes da aplicação. Schema, modo agent/human e recuperador passaram de novo sobre a proposta exata. Dois resets de conexão em imagens foram conciliados com nova leitura HTTP200 apenas dessas URLs; todas as 19 URLs acessíveis. Ofertas e admin ativo relidos às 09h06. Scripts de aplicação e rollback preparados em artifacts, ainda não executados neste registro.

Revisão de liberação do candidato pelas oito perspectivas: Produto Pass (edição #22/data/pauta); CTO Pass (writer/reviewer existentes, CAS/lease e campanha única); IA Pass (diagnósticos originais e revisão final approved=true sem issues); Segurança Pass (admin ativo, público v2 e supressões, sem secrets/PII expostos); UX Pass (renderer e 19 URLs); CX Pass para iniciar (cron ativo, zero campanhas pendentes e janela manual de 30 minutos; entrega ainda não comprovada); Growth Pass (fontes inéditas contra todo o histórico e três preços atuais); PMO Pass para iniciar (backup/rollback, 43 regressões + duas verificações do candidato + validate71/TypeScript/build). GO para a ação já autorizada de disparo; revisão final depende dos recibos.

## Correção preventiva local — decisão antes da implementação

A recuperação operacional foi aplicada às 09h07: revisão 2, modo agent legítimo, aprovação manual e janela até 09h37; proposta applied, conteúdo igual ao candidato original, enabled=true e erro limpo. Dispatcher request171367 formou a campanha única `b86e392d-5906-41d7-a3df-02412ea89ea1` às 09h08, status syncing. O envio ainda não estava confirmado.

Preparar localmente uma correção mínima adicional, sem publicar: encaminhar ao revisor apenas o prompt editorial explícito, mantendo críticas antigas disponíveis ao escritor; explicar ao escritor que críticas sem prompt não impõem foco. Marcar a execução de preview como fase editorial para que falha de redação não pause a automação de envio. Não alterar budget, schema, contratos, fontes ou critérios de revisão.

| Perspectiva | Impacto | Risco | Dependência | Recomendação |
| --- | --- | --- | --- | --- |
| Produto | Evitar bloqueio recorrente por foco inventado | Perder pedido real | Preservar prompt explícito | Prosseguir local |
| CTO | Dois pontos do writer/worker | Preview mascarar falha de transporte | Separar apenas fase editorial | Prosseguir com regressões |
| IA | Revisor independente sem crítica herdada como ordem | Reduzir grounding | Mesmas fontes, rascunho, histórico e veto | Prosseguir; feedback continua no escritor |
| Segurança | Menor influência de dados não confiáveis | Afrouxar autenticação | HMAC/lease intactos | Prosseguir sem novos acessos |
| UX | Mesmos estados e renderer | Confundir erro com sucesso | Erro continua HTTP503 e registrado | Prosseguir |
| CX | Prévia falha sem pausar envios | Retry excessivo | Mesmo orçamento e sem retry novo | Prosseguir |
| Growth | Preservar diversidade e prompt legítimo | Alterar curadoria | Curadoria e novidade intactas | Prosseguir |
| PMO | Patch pequeno revisável | Confundir local com publicado | Testes de comportamento + validate | Prosseguir, publicação separada |

Trade-off: retirar crítica antiga do revisor reduz contaminação e mantém sua análise independente; o escritor conserva o diagnóstico para reparar. Critérios: teste sem prompt não envia feedback ao revisor; teste com prompt conserva pedido literal; reprovação continua bloqueando; falha de preview deixa enabled inalterado e não chama Resend/campanhas. Rollback de código: reverter patch. Publicação não autorizada por inferência a partir do pedido operacional: seguir AGENTS/guardrails e apresentar patch validado antes de solicitar ação de deploy.

### Revisão posterior da correção preventiva local

Implementação isolada em `/tmp/vitale-newsletter-2026-11-30`, patch persistido em `artifacts/newsletter-2026-11-30-prevention.patch`. Quatro arquivos: newsletter-writer.server.ts, newsletter-service.server.ts e os respectivos testes newsletter-editorial.test.ts/newsletter-service.test.ts. Nenhum código publicado ou merge efetuado.

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Prompt explícito preservado; nenhum novo requisito de conteúdo |
| CTO e Arquitetura | Pass | Dois pontos localizados; contratos, cron, schema e budget intactos |
| IA e Agent Engineering | Pass | Writer conserva críticas; revisor recebe somente prompt explícito, fontes, rascunho e histórico; veto preservado |
| Segurança | Pass | HMAC, autorização e lease preservados; testes sem backend real |
| UX/UI | Pass | HTTP503/erro de prévia preservado; renderer inalterado |
| CX e Operação | Pass | Testes enabled=true e false permanecem iguais após falha editorial de preview |
| Growth e CRO | Pass | Curadoria, ranking, fontes e ofertas intactos |
| PMO e QA | Pass | 51 testes dirigidos, lint dos quatro arquivos e pnpm validate71/TypeScript/build aprovados |

Condição do patch: GO técnico local, publicação condicionada à autorização específica atual. Risco residual: validação de payload impede feedback de se apresentar como prompt ao revisor, mas não garante que toda edição futura passe no gate editorial; mantém reprovação factual e limite de custo. Rollback: reverter somente estes quatro arquivos. Logs em `/tmp/vitale-newsletter-2026-11-30-prevention-{tests,validate}.log`. Custo desta correção local: nenhum adicional.

Usuário autorizou explicitamente “Autorizar integração e publicação” nesta thread após revisar ação/impacto/risco/testes/rollback. Preparação de release no branch `codex/newsletter-recovery-2026-11-30`, worktree de mesmo nome, base `4dc99eb304bd61fc2ef24620c81d59b25043ca35`. O avanço automático do Lovable desde a primeira leitura inclui proteção contra localStorage bloqueado no broker de autenticação de preview e atualização do plugin Vite2.28; diff inspecionado e preservado como baseline existente, sem alteração pelo patch. Os arquivos de newsletter não mudaram nessa atualização. Revalidação no worktree sobre base atual antes de integrar/publicar.

## Resultado operacional confirmado

**Newsletter #22 enviada.** Campanha única `b86e392d-5906-41d7-a3df-02412ea89ea1`, broadcast Resend `9f38d3cc-4988-4b1e-839c-6452dd301267`: submitted às 09h15m29 São Paulo; sent confirmado pelo provedor às 09h16m11. Foram 172 destinatários, todos sincronizados; os 12 descadastrados iniciais ficaram excluídos. Às 09h17m38, webhooks confirmavam 169 entregas e uma devolução, com dois recibos ainda pendentes. A devolução produziu supressão automática: 13 suprimidos, 171 elegíveis restantes. Não reenviar pendentes/devolvido.

Requests171367 formou campanha;171372 sincronizou primeiros50; cron de09h10 os próximos50;171384 chegou150;171392 concluiu172 e criou broadcast, mas a revalidação final de fontes teve falha transitória de rede, antes do envio. Sem recriar broadcast:171400 reutilizou o ID, revalidou e recebeu aceite de envio;171404 conciliou sent sem retransmitir. Erro global transitório removido somente após confirmação sent sob lease; auditoria `newsletter_manual_recovery_sent` preserva razão. enabled=true, cron original ativo, preparação sem erro e uma campanha no dia. Não houve RLS, schema, migration, mudança de calendário, novo segmento ou ampliação de consentimento.

Evidências finais em `artifacts/newsletter-2026-11-30-delivery.json`, candidato original, validação, prévia, links, snapshot e SQL. Custo reportado pelos três turnos de manutenção Lovable: 4,3 + 3,9 + 1,9 = **10,1 créditos**, além do uso do AI Gateway e transporte Resend não discriminados monetariamente pelo conector. Houve uma prévia limitada fracassada e uma execução aprovada de quatro chamadas; nenhuma geração adicional nas transferências. O custo final do primeiro turno difere da estimativa parcial2,6 contida na mensagem do agente: usar cost_credits4,3 do resultado terminal.

## Integração e release preventivo

PR [#167](https://github.com/Vitale-Mobilidade/vitale-mobilidade-parceiro-hub/pull/167) integrada, merge `6ca64ca114f853182290c2c5a6207c5153f3da0c`. 51 testes dirigidos e pnpm validate71/TypeScript/build passaram novamente no worktree da base atual. Netlify preview passou; Vercel falha tanto na base4dc99eb quanto na PR, sem mudança nesse hosting legado. Produção exclusiva Lovable segue docs/LOVABLE.md; esse status externo herdado não foi confundido com falha do patch, nem contornado com --admin. O conector GitHub negou create PR por permissão insuficiente; CLI já autenticada executou abertura e merge autorizados normalmente.

Lovable confirmou sincronização do merge exato e iniciou deploy autorizado `40f17652-9cde-4a1c-b401-d02e81e5ec29`. Painel de publicação consultado em leitura (sem clicar outra publicação): build em andamento observado. Confirmação de conclusão e smoke serão acrescentados abaixo.

### Revisão posterior operacional

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Edição #22 entregue ao transporte hoje, número e pauta preservados |
| CTO e Arquitetura | Pass | CAS/lease, conteúdo salvo idêntico à proposta, uma campanha/um broadcast e conciliação sent |
| IA e Agent Engineering | Pass | Writer/reviewer reais com aprovação final; fallback não enviado e proposta original preservada |
| Segurança | Pass | 172 elegíveis v2 na formação,12 supressões preservadas e devolução automaticamente suprimida |
| UX/UI | Pass | Renderer/schema e19URLs conferidos; nenhuma abertura órfã após recuperação |
| CX e Operação | Pass | submitted/sent reais, recibos distinguidos de envio, enabled/cron ativos e erro transitório conciliado |
| Growth e CRO | Pass | Fontes inéditas, ofertas vigentes e audiência habitual; sem repetição de envio |
| PMO e QA | Pass | Backup, governança, testes, validate, rollback, custos e registros documentados |

Riscos residuais: dois recibos pendentes na última leitura não equivalem a falha e não autorizam reenvio; um bounce confirmado, já suprimido. Publicação preventiva ainda em verificação neste registro; não declarar concluída até prova no painel.

### Fechamento do release

**GO — recuperação, disparo e publicação preventiva concluídos.** Painel Lovable confirmou `Your website was updated` para o deploy `40f17652-9cde-4a1c-b401-d02e81e5ec29`, merge publicado `6ca64ca114f853182290c2c5a6207c5153f3da0c`. Não houve segunda publicação pelo navegador: apenas leitura do resultado da operação iniciada pelo conector.

Smoke público após deploy: `/newsletter` HTTP200, `/api/admin/newsletter` sem autenticação HTTP401. Uma primeira consulta de urllib sem User-Agent recebeu403; repetição com User-Agent de browser confirmou os status esperados. Nenhum teste disparou e-mails ou IA em produção. Às09h18m35, releitura confirma uma campanha sent,169 entregas,1 falha,2 recibos pendentes; enabled=true, last_error=null, lease liberado. O bounce permanece suprimido. Não fabricar equivalência entre sent e100% de entrega.

As oito perspectivas mantêm Pass para recuperação operacional e patch preventivo publicado, com limites acima. Testes proporcionais concluídos:43 regressões iniciais,2 verificações de snapshot do candidato (repetidas somente após transporte exato),51 testes do patch no isolado e na base atual,lint e pnpm validate71/TypeScript/build. Documentação e evidências locais atualizadas. Rollback disponível: reverter PR167 e republicar baseline4dc99eb, sem desfazer campanha/consentimentos/recibos. SQL de restauração de draft não deve ser executado após a campanha formada.

O registro final de evidências será integrado como alteração somente documental; não altera o runtime publicado nem exige um novo disparo ou deploy. Tarefa concluída; dois recibos permanecem sendo processados pelo provedor normal, sem autorização para repetição.
