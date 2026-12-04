# Recuperação, denúncias individuais e alertas — 04/12/2026

Pedido explícito atual: reativar a automação, criar/enviar a edição de hoje, corrigir a denúncia para suprimir somente o contato e avisar o responsável quando houver problema. Autoriza as ações produtivas necessárias a esse escopo; não autoriza ampliar audiência, repetir #22 ou enviar edições retroativas. Usar o projeto Lovable existente e o writer/reviewer/dispatcher atuais.

Classificação estrutural: Supabase, IA e integração Resend. Base de código `f091e413c649e92adeef2de705539561082f6f5a`; worktree isolado `/tmp/vitale-newsletter-2026-12-04`. Estado inicial relido: enabled=false, last_error=spam_complaint, sem lease/retry; cron ativo a cada cinco minutos; nenhuma preparação/draft/campanha desde 01/12; 168 contatos elegíveis e 16 suprimidos. Denúncia recebida em 30/11 às13h18 São Paulo, contato já suprimido.

## Revisão prévia das oito perspectivas

| Perspectiva | Impacto | Risco | Dependências | Recomendação |
| --- | --- | --- | --- | --- |
| Produto e Estratégia | Recuperar #23 hoje e preservar continuidade | Conteúdo apressado ou envio duplicado | Edição inédita validada; audiência habitual | Prosseguir com uma edição |
| CTO e Arquitetura | Corrigir RPC e ligar alerta existente ao webhook | Replay, concorrência, migração sem histórico | Backup das definições, lease/CAS, migration oficial e testes SQL | Prosseguir condicionado aos testes |
| IA e Agent Engineering | Gerar pelo writer/reviewer existentes | Inventar fatos, repetir fontes, gastar sem limite | Histórico completo, fontes/ofertas atuais e revisão independente | Uma prévia limitada; só aplicar candidato validado |
| Segurança | Denúncia suprime só destinatário consentido correspondente | Reativar suprimidos ou webhook falso | Assinatura, idempotência, filtro remetente/campanha intactos | Preservar supressões, grants e segurança |
| UX/UI | Expor pausa/problema acima das seções recolhidas | Mensagem enganosa ou vazamento do contato | Estado administrativo existente, copy sem PII | Destacar estado e motivo, sem redesenho |
| CX e Operação | Avisar responsável por problemas e reclamações | Spam de alertas ou alerta perdido no replay | Destino operacional já configurado, idempotência/deduplicação existente | Aviso por campanha/motivo; conferir recibo real |
| Growth e CRO | Manter distribuição aos demais contatos | Repetição de fontes e links/preços inválidos | Curadoria existente, ofertas verificadas | Nenhum novo segmento ou link intermediário |
| PMO e QA | Executar recuperação e correção auditáveis | Confundir campanha formada com enviada | Testes dirigidos, SQL isolado, validate, rollback e recibos | Só concluir com evidência produtiva |

Conflito/trade-off: proteção global por uma reclamação interrompe toda a operação, contrariando a decisão explícita do responsável. Remover somente esse desligamento; preservar os demais bloqueios de transporte e a supressão individual. Reclamações continuam visíveis e notificadas. Alertas não devem invalidar o registro já persistido nem repetir entrega incerta. Reativar somente a flag global sob lease/CAS, evitando o RPC de enable que também habilita contatos em massa.

## Decisão consolidada

1. Guardar estado e definição anterior sem PII/secrets; gerar uma prévia assinada pelo fluxo atual do backend. Isso usa IA normal limitada e não envia newsletter.
2. Validar conteúdo, revisão automática, histórico, imagens, ofertas e novidade. Aplicar somente candidato real aprovado à data de hoje sob lease/CAS; preservar o número e abrir janela manual finita porque 08h30 já passou.
3. Reativar operação sem editar assinaturas/supressões; acionar dispatcher atual e conciliar campanha única/broadcast/recibos. Não repetir estados incertos.
4. Preparar/testar localmente SQL que mantém registro idempotente e supressão individual, removendo apenas pausa por denúncia. Promover pelo fluxo oficial de migration do projeto, sem editar journals protegidos manualmente.
5. Avisar via e-mail operacional existente (`EDITORIAL_ALERT_RECIPIENT`) sobre reclamação e falhas, com dedupe; tornar estado/motivo visíveis no painel. Nenhuma PII de destinatário no alerta.

Critérios: contato denunciado continua excluído; outra inscrição continua elegível; enabled não muda em complaint/replay; cron/worker preservados; alerta autenticado e deduplicado; uma edição hoje validada, uma campanha enviada com recibos diferenciados. Rollback: definição anterior do RPC e revert do commit, sem dessuprimir ninguém; antes da campanha, reverter somente o draft de hoje sob CAS. Após envio, não há desfazer e não reenviar. Custos: comandos/testes locais sem adicional; IA e Resend no uso habitual autorizado; Lovable apenas para implantação/migration que dependem do ambiente integrado, com consumo limitado a registrar.

Estado: revisão prévia concluída; implementação e recuperação em andamento. Resultado, custos, testes e revisão posterior serão acrescentados antes do fechamento.

## Correção local validada

SQL preparado em `docs/sql/newsletter/2026-12-04-contact-complaints.sql`, com definição anterior em arquivo rollback separado. Nenhuma alteração de tabela, consentimento, grants/RLS ou cron. Migração deve ser registrada pela ferramenta oficial do projeto (há drizzle/migrations); não executar DDL avulso no conector.

Webhook conserva assinatura, dono/remetente e persistência idempotente; após recibos de denúncia, devolução ou falha, chama o alerta operacional existente com data da campanha e motivo. Replays também verificam o alerta para recuperar falha anterior. Retorna503 quando o alerta ainda não foi aceito, permitindo retry do provedor, com mesmo Idempotency-Key e dedupe por edição/motivo. Normal deliveries e remetentes/campanhas alheios não enviam alertas. Aceite do e-mail exige ID do provedor, registrado na auditoria. A função continua sem lançar erro para seus callers antigos. Painel mostra pausa/last_error antes dos indicadores, fora de seções recolhidas.

Validações locais aprovadas:39 testes direcionados (webhook/autenticidade/alertas/worker/painel), ensaio transacional em PostgreSQL17 isolado (supressão individual, replay, consentimento renovado, opt-out, outra pausa preservada), ESLint dos6 arquivos, git diff --check e pnpm validate (TypeScript,71 testes e build). Dependências isoladas instaladas no worktree sem alterar package.json ou bun.lock; lock pnpm local não integra a entrega.

| Perspectiva | Revisão posterior do patch local | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Uma denúncia não desliga os demais inscritos; nenhuma ampliação de escopo |
| CTO e Arquitetura | Pass | SQL real ensaiado; webhook e serviço existentes; sem novo writer/queue |
| IA e Agent Engineering | Pass | Writer/revisor/grounding/curadoria não alterados |
| Segurança | Pass | Supressão individual, consentimento, replay e autenticação testados; sem PII no alerta |
| UX/UI | Pass | Pausa visível antes dos indicadores no render de teste |
| CX e Operação | Pass | Notificação real exige receipt ID; retries e dedupe preservados |
| Growth e CRO | Pass | Links, calendário e audiência intactos |
| PMO e QA | Pass |39 testes,SQL isolado,lint,validate71/build;rollback preparado |

GO técnico para o patch no escopo produtivo já solicitado pelo responsável; implantação e envio ainda não confirmados. A prévia request190070 falhou com newsletter_writer_review_failed e não criou campanha. Uma execução adicional limitada com diagnósticos foi solicitada no runtime integrado (mensagem umsg_01m90jnxc2f69rk3mk6nfn4kzh); não repetir geração sem examinar seu resultado.
