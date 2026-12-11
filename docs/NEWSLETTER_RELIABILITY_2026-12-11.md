# Newsletter: recuperação e continuidade — 11/12/2026

Pedido atual autoriza ajustar e enviar a edição de hoje e executar o corretivo para as próximas funcionarem automaticamente. Inclui as ações produtivas estritamente necessárias a esse fluxo; não inclui compra de créditos, ampliação de audiência, reenvio de campanhas existentes ou envio retroativo de 09/12.

Classificação estrutural: IA, Supabase e Resend. Projeto ativo Lovable 638f4032-8ff8-45dd-b03b-e69c0c064154; base dd2849cfa29262d86051e55adc6d43bec8eca7e9. Worktree isolado codex/newsletter-reliability-2026-12-11.

## Diagnóstico confirmado

Automação enabled=true; última campanha #24 de 07/12 sent. Nenhuma campanha em 09/12 ou 11/12. Draft de hoje revisão 1/fallback sem aprovação. Preparação parou em duas tentativas com newsletter_writer_budget_limit; o código associa esse erro a HTTP402, sem comprovar sozinho a condição financeira. 09/12 parou por afirmação não sustentada sobre localização do som no farol da V8 Pro. 197 interessados v2 habilitados sem supressão; 16 suprimidos e 13 desabilitados devem permanecer intactos.

Falhas de desenho a investigar: duas tentativas separadas por somente 30 minutos podem esgotar toda a recuperação um dia antes do envio; erros de infraestrutura consomem a mesma cota de revisão editorial; diagnóstico detalhado do gateway é emitido em callback mas descartado pela preparação. Não aprovar contingência automaticamente nem apagar histórico para simular recuperação.

## Revisão prévia

| Perspectiva | Impacto | Risco | Dependências | Recomendação |
| --- | --- | --- | --- | --- |
| Produto e Estratégia | Uma edição hoje e continuidade nas seguintes | Recuperação virar conteúdo genérico ou repetido | Fontes inéditas e conteúdo completo | Prosseguir com qualidade preservada |
| CTO e Arquitetura | Corrigir preparação existente | Duplicidade, retry infinito, concorrência | Lease/CAS, limites persistentes e uma campanha | Manter um writer/dispatcher; testar estados de reinício |
| IA e Agent Engineering | Diagnóstico real, recuperação e grounding | 402 tratado como reprovação; fatos inventados | Mensagem sanitizada do gateway; evidências integrais | Não contornar revisor nem orçamento; distinguir falhas |
| Segurança | Envio autorizado à audiência habitual | PII, secrets e dessupressão | Administração existente e filtros de consentimento | Preservar filtros/grants; artefatos sem contatos |
| UX/UI | Motivos e resultado operacionais claros | Declarar agenda ou alerta como entrega | Renderer real e recibos separados | Conferir prévia e informar limites reais |
| CX e Operação | Recuperar antes de perder janela | Alertar sem mecanismo de retomada | Cron existente e retry limitado observável | Provar retomada após falha transitória |
| Growth e CRO | Manter distribuição e links válidos | Fonte repetida ou oferta vencida | Histórico completo, Radar e política Bike | Preservar novidade, fonte e destino direto |
| PMO e QA | Correção verificável e rollback | Declarar solução definitiva sem prova | Testes dirigidos, pnpm validate, snapshot e recibos | Concluir com evidência de código publicado e envio |

## Conflitos e decisão consolidada

Confiabilidade não autoriza enviar texto reprovado nem gastar sem limite. Uma recusa financeira persistente precisa ser exposta ao responsável; código não cria saldo. Recuperação deve diferenciar revisão editorial de indisponibilidade e aproveitar a janela de preparação com limites persistentes. Só prometer o que puder ser provado.

Escopo: obter diagnóstico de runtime que não está disponível localmente, recuperar conteúdo de hoje a partir de fontes reais, validar novidade/schema/renderer/ofertas e aplicar sob lease/CAS; executar dispatcher existente sem repetição incerta. Implementar localmente o menor corretivo que os dados justificarem e publicar apenas esse escopo autorizado após testes. Fora de escopo: outras campanhas, novos provedores/contas, compras, contatos, RLS/schema sem necessidade comprovada.

Custos: local sem adicional. Ambiente Lovable somente para lacuna de runtime/segredos/implantação exclusiva; consumo esperado pequeno por turno, registrar resultado. IA e Resend no uso habitual limitado já pedido; nenhuma contratação ou recarga automática. Rollback: revert dos arquivos alterados; snapshot e restauração CAS do draft somente antes da campanha; após envio conciliar e nunca repetir resultado incerto. Mudança de estado persistente exige backup e ensaio transacional local.

Estado: revisão prévia concluída; implementação ainda não iniciada. Critérios: uma campanha hoje com aceite/recibos; falhas transitórias retomáveis sem loop ou falso agent; erro financeiro distinguido e observável; consentimentos/supressões intactos; validações e revisão posterior das oito perspectivas.

## Diagnóstico adicional e implementação

Uma execução limitada no ambiente integrado em 11/12, 12h56–12h57 São Paulo, fez quatro chamadas HTTP200 e terminou newsletter_writer_review_failed. O 402 original não está ativo nessa observação; não há evidência para atribuí-lo a uma condição financeira específica. Revisor identificou ventilação de bateria não sustentada no trecho disponível e, depois, repetição do tratamento da GT2000. Nenhuma prévia foi enviada. Dois turnos de runtime/leitura custaram 1,2 e 0,5 créditos Lovable; não houve recarga ou nova contratação.

Decisão refinada antes da implementação: preservar o último candidato rejeitado e seus apontamentos entre as duas tentativas editoriais existentes, vinculado ao hash exato das fontes. Se fontes mudarem, descartar o checkpoint. Isso permite correção dirigida sem nova redação de seções já revistas, sem aumentar o limite de duas execuções de até quatro chamadas/120s cada. Recusas HTTP402/429 confirmadas antes de qualquer draft usam até seis tentativas separadas e persistidas; depois de um draft, a execução conta no orçamento editorial. Crash/resultado incerto também conta. Sem reset de contadores legados.

Código: ledger na auditoria existente, gravado antes de chamar a IA; detalhe sanitizado do gateway preservado; intervalo de quatro horas para 402 e cooldown de 429 respeitado; falhas editoriais mantêm 30 minutos. Promoções Black Friday/Black November/Cyber Monday fora de novembro do próprio ano saem da seleção automática; arquivo perene continua elegível. Memória resolve fontes de todas as edições, com cache de URLs, em vez de apenas seis. Aprovação human exige revisão inteira positiva e igual à aprovada, evitando igualdade entre campos ausentes.

Replay local de curadoria com snapshots produtivos resolveu110 fontes históricas e selecionou três artigos/dois vídeos, todos inéditos, sem Black Friday e com ofertas atuais. Nenhuma chamada paga nesse replay. TypeScript e95 testes direcionados passaram; mais um teste de persistência do checkpoint acrescentado em seguida. pnpm validate (71 testes de regressão, TypeScript e build) passou. Instalação automática inicial do pnpm esbarrou no gate local de scripts de dependências; comandos foram executados com verify-deps-before-run=false usando binários presentes, sem publicar lock/configuração gerados.

## Revisão posterior do corretivo local

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Conteúdo aprovado continua obrigatório; sem edição genérica liberada nem ampliação da audiência |
| CTO e Arquitetura | Pass | Um writer/dispatcher; lease, ledger anterior à chamada, limites duráveis e CAS preservados; sem schema novo |
| IA e Agent Engineering | Pass | Hash de fontes invalida checkpoint antigo; correção preserva seções não apontadas; revisor independente e orçamento de duas execuções permanecem |
| Segurança | Pass | Secrets/URLs/e-mails redigidos no diagnóstico; artefatos sem contatos; nenhuma mudança de privilégios, RLS ou consentimento |
| UX/UI | Pass | Alertas distinguem recusa do gateway de reprovação; nenhuma promessa de entrega ou saldo criado |
| CX e Operação | Pass | Testes de retomada no dia seguinte, seis recusas máximas e crashes; nenhum envio de contingência |
| Growth e CRO | Pass |110 fontes históricas reconciliadas no replay, seleção sem promoção vencida e política de relevância preservada |
| PMO e QA | Pass para código | Testes direcionados, TypeScript, ESLint e validate; diff e rollback escopados. Envio/recibos de hoje ainda pendentes |

GO para integrar/publicar somente o corretivo no escopo explicitamente autorizado. Isso não declara o incidente operacional concluído. Rollback de código: reverter o commit desta correção para a base dd2849c; registros de auditoria podem permanecer sem alterar elegibilidade. Próximo passo: uma execução limitada no runtime corrigido e recuperação da edição de hoje, com backup/CAS e conciliação de uma campanha.

Ensaio PostgreSQL17 local aprovado antes de produção: início interrompido conta no orçamento, recusa inicial confirmada não o consome, reinício conserva dois usos, CAS antigo não sobrescreve revisão nova, snapshot restaura conteúdo/hash removendo aprovação e campanha formada impede rollback. Usou cópia do draft produtivo sem contatos em transação revertida; nenhuma escrita no banco remoto. Evidência local em artifacts/newsletter-2026-12-11-pg-rehearsal.sql. O ensaio é escopado a essas transições, sem alegar restauração integral do banco.

## Publicação e candidato de hoje

[PR178](https://github.com/Vitale-Mobilidade/vitale-mobilidade-parceiro-hub/pull/178) integrada em9df1b48ad903a6a2161e31d2be9713e270c010d0. Deploy01182fe0-fadc-5826-ac73-8fdddd363728 confirmado na UI Lovable como “Your website was updated”. A verificação Vercel já falhava na base dd2849c, e não foi tratada como prova do ambiente Lovable; nenhuma configuração desse hosting foi alterada.

O fluxo corrigido foi exercitado com duas execuções limitadas: a segunda retomou o checkpoint e recebeu aprovação real do revisor, issues=[]. O script auxiliar do operador chamou renderNewsletter em vez de renderResendNewsletter depois da aprovação e perdeu o content em memória; não foi um erro da newsletter em produção. Reconstrução determinística posterior usou o último draft aprovado, exigindo hash exato das fontes93ff7d784c52000b6f2c32f6a1b7efefd38e2c777342876564cce3280c7bc4f1 e a revisão real correspondente. Nenhuma nova aprovação foi fabricada; fetch bloqueou IA e registrou0 chamadas no replay. Content final recuperado com hash b302b38e006b79a6d08dc5e8eedd4fd67682aa281a5c4c43c4ad59d3e58028bb; a formatação de moeda NBSP foi preservada na transferência e o hash exato conferido.

Assunto: “#25 — Bike elétrica na chuva: a rota pode continuar”. Três artigos/dois vídeos inéditos entre110 fontes enviadas; D50Cross em destaque; quedas Y6R$6.110, F6ProSR$5.599 e CoswheelGT20R$13.782, bases e percentuais conferidos pelo seletor real.17 URLs públicas/imagens HTTP200, schema/abertura/validatorScheduled/renderer reais aprovados em replay local e prévia visual inspecionada. Sem chamada sazonal vencida. Audiência relida197 elegíveis,16 suprimidos,13 desabilitados; nenhuma campanha pendente.

Ensaio adicional do SCRIPT EXATO de aplicação e rollback em PostgreSQL17 aprovado: aplicação única, rejeição de CAS repetido, restauração exata do snapshot com bloqueio e recusa de rollback após campanha. O snapshot permanece em artifacts/newsletter-2026-12-11-before.json; aplicação e rollback separados. A aplicação não reseta attempts legados, não altera assinaturas e abre somente30 minutos para o envio já pedido.

| Perspectiva | Gate operacional | Evidência |
| --- | --- | --- |
| Produto | Pass para enviar |#25 atual, assunto aprovado e conteúdo completo |
| CTO | Pass para aplicar | SHA publicado, montagem real e CAS/lease ensaiados no script exato |
| IA | Pass | Aprovação independente real, hash de fontes e candidato exatos;0 IA na reconstrução |
| Segurança | Pass | Admin ativo único, audiência habitual, supressões preservadas; nenhuma PII em artefatos |
| UX/UI | Pass | Prévia renderizada e inspecionada; imagens e17 URLs disponíveis |
| CX/Operação | Pass para iniciar | Uma edição e janela finita; recibos devem ser conciliados antes de concluir |
| Growth/CRO | Pass | Cinco fontes inéditas, oferta real e queda conferida; clique afiliado direto preservado |
| PMO/QA | Pass para aplicar |96 testes, validate, replay real e ensaio de aplicação/rollback; uma campanha requerida |

Decisão: GO para aplicar candidato exato e iniciar dispatcher existente, conforme pedido atual. Custos Lovable reportados até o candidato:1,2+0,5+3,4+4,4=9,5 créditos, além de IA/Resend no uso habitual sem valor monetário discriminado. Não houve compra, recarga ou contratação. Estado operacional ainda em andamento; não declarar entrega antes dos recibos.

## Complemento de continuidade — indisponibilidade antes do primeiro draft

Revisão adicional prévia, estrutural e escopada: no contrato existente, a IA só é chamada depois de persistir o primeiro draft de contingência. Se as fontes ficam indisponíveis antes disso, attempts pode chegar a3 sem qualquer chamada ao modelo. Tratar esse contador legado como gasto editorial bloquearia a recuperação quando os dados voltassem. Produto recomenda preservar a entrega; CTO recomenda reconhecer somente o estado sem draft/sem ledger como sem uso anterior de IA; IA mantém dois usos editoriais e ledger de início; Segurança mantém fail-closed para starts existentes, aprovação e contatos; UX não muda; CX exige retomada depois de fonte voltar; Growth preserva arquivo e ofertas; PMO exige caso de regressão e validate antes de integrar. Sem conflito material: alterar somente baseline legado quando não existe draft nem ledger; todo início persistido continua contado. Rollback: reverter a linha adicional. Não muda envio em andamento, schema, quota financeira ou conteúdo.

Revisão posterior do complemento: regressão reproduziu o bloqueio antes da mudança e passou depois;48 testes diretamente afetados, ESLint e pnpm validate(71/TypeScript/build) aprovados. Produto Pass(retomada sem degradação), CTO Pass(contagem conservadora para qualquer ledger/start existente), IA Pass(nenhuma chamada sem reserva), Segurança Pass(aprovação/contatos intactos), UX N/A(sem interface), CX Pass(fonte volta e geração retoma), Growth N/A(sem mudança adicional na seleção) e PMO Pass(caso reproduzido, testes e rollback). GO para integrar; publicação somente depois de concluir a campanha em andamento e confirmar lease livre.

## Envio e recibos confirmados

Aplicação transacional concluída às13h18m24 São Paulo: CAS confirmou snapshot exato, revisão2 agent aprovada, fingerprint891eb1ca31b08bbc7eaf6652f2e0c38d46ca377da1c453acb75e67f4f8b35e4a e janela até13h48. Leitura posterior confirmou igualdade JSONB exata com o candidato e enabled=true. Dispatcher225044 formou uma campanha única ea29e398-e700-454e-af9b-5e33c8f03e5f,197 destinatários e0 inelegíveis/suprimidos incluídos. Ticks assinados e cron sincronizaram a audiência em lotes, com acompanhamento dos recibos HTTP; nenhuma submissão incerta foi repetida.

Resend aceitou broadcast a3057500-6d61-4367-a9a8-5c6450f6f333 às13h24m53. Tick225072 conciliou o mesmo ID; campanha sent às13h25m33. Leitura de13h26m31 confirmou197 eventos email.delivered para197 mensagens distintas e nenhuma falha/devolução/denúncia registrada. Automação enabled=true,last_error=null,retry_until=null,lease livre. Cron vitale-newsletter ativo a cada5 minutos. Próxima edição habitual14/12 às06h30 São Paulo, com preparação13/12 às06h30; isso é calendário do fluxo existente, não alegação de futuro envio já realizado.

Revisão operacional final: Produto Pass(edição25 entregue), CTO Pass(uma campanha/um broadcast e estado reconciliado), IA Pass(candidato aprovado e hashes exatos), Segurança Pass(197 elegíveis e0 suprimidos incluídos), UX Pass(prévia/17URLs), CX Pass(197recibos e automação ativa), Growth Pass(fontes inéditas e ofertas vigentes), PMO Pass(testes/validate/rehearsal/backup/recibos). Incidente de hoje concluído; publicação do complemento de dados será confirmada separadamente. Depois da campanha formada, o rollback de draft não pode ser executado; não há autorização nem motivo para reenvio.

## Precisão do orçamento em reparação interna

Revisão prévia adicional, estrutural e limitada ao contador: JSON inválido pode consumir a primeira chamada sem emitir um draft; um402 na reparação interna seguinte não pode classificar a execução inteira como recusa inicial. Produto/CTO/IA/Segurança/CX/PMO recomendam condicionar a recuperação separada ao evento de erro da tentativa interna0, além de não existir draft produzido. UX e Growth N/A por não haver interface, conteúdo ou seleção alterados. Limite e rollback inalterados; caso de regressão deve provar consumo conservador desse cenário. Nenhuma execução produtiva desse cenário foi observada; a proteção precede a próxima janela automática.

Revisão posterior: Produto Pass(limite previsível), CTO Pass(tentativa interna persistida), IA Pass(402 após saída inválida continua contando), Segurança Pass(controle de custo conservador), UX N/A(sem interface), CX Pass(erro inicial continua retomável sem gasto oculto), Growth N/A(conteúdo/seleção intactos), PMO Pass(49 testes dirigidos, ESLint e pnpm validate71/TypeScript/build). GO. O complemento anterior foi integrado pela PR179 em41846c0 e publicado no deploy53799734-d8d9-5873-b04c-3c3e93d4da69, com confirmação UI “Your website was updated”. Dependências locais da task foram isoladas; a árvore compartilhada do checkout de referência foi restaurada pelo lockfile original, com typecheck aprovado.
