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
