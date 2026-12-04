# Recuperação, denúncias individuais e alertas — 04/12/2026

**Resultado final: GO — newsletter #23 enviada e168 entregas confirmadas,0 falhas registradas;automação ativa,16 suprimidos preservados,regra individual e alertas publicados.** Após o ajuste final,a edição passou na primeira revisão em2 chamadas reais de IA. Integrações:[PR169](https://github.com/Vitale-Mobilidade/vitale-mobilidade-parceiro-hub/pull/169),migrationoficial0027 e[PR170](https://github.com/Vitale-Mobilidade/vitale-mobilidade-parceiro-hub/pull/170). As seções seguintes preservam a cronologia e as decisões anteriores ao resultado.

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

## Ampliação solicitada: confiabilidade e velocidade da redação

O responsável apresentou os dois alertas de hoje e pediu reduzir erros e acertar mais rápido, preservando recuperação/envio. A execução integrada terminou reprovada: revisão1 apontou afirmação insegura no headline/abertura (olhar/seta não confirmam que o ciclista foi visto); revisão2 trouxe repetição de foco entre assunto/headline/abertura atuais, reaproveitamento de abordagem em article-0/bike e abertura negativa em video-0. Nenhum candidato aprovado ou campanha foi criado. Artefato privado do runtime preserva dois drafts/diagnósticos. Custo terminal reportado pelo conector:4,6 créditos, além de IA não discriminada; a estimativa3,7 no texto não é o total terminal.

Os alertas das13h06m58 e13h09m26 UTC são de motivos diferentes (writer_review_failed e editorial_approval_required), mas representam a mesma falha editorial de preparação. A deduplicação atual por código permite os dois avisos; agrupar essa família por edição sem perder o código original no registro.

### Revisão prévia da ampliação

| Perspectiva | Impacto | Risco | Dependências | Recomendação |
| --- | --- | --- | --- | --- |
| Produto | Reduzir falhas evitáveis sem perder voz/qualidade | Reduzir qualidade para conseguir envio | Contrato coerente de edição e fontes | Prosseguir preservando veto factual |
| CTO | Mesmo writer/reviewer, chamadas e limites | Aumentar custo ou loop | Limite2 drafts/4 chamadas/120s intacto | Nenhum retry/modelo extra |
| IA | Compartilhar critérios e conservar issues úteis | Revisor inventar regras ou feedback virar instrução | Critérios iguais; dados não confiáveis; regressões | Coerência de foco não é repetição histórica; limitações factuais permitidas no corpo |
| Segurança | Impedir garantias de visibilidade sem fonte | Relaxar grounding | Fatos/números/cenários/evidence e consentimento intactos | Mesmo bloqueio factual independente |
| UX | Aviso compreensível por incidente | Duplicar alerta com códigos diferentes | Agrupamento compatível com histórico já enviado | Um incidente editorial por edição |
| CX | Correção recebe erros reais, sem operação manual cega | Perder rastreio das tentativas | Persistência no feedback existente | Propagar issues de validação local e revisão |
| Growth | Variação de ângulo sem rejeitar dado cadastral repetido | Repetir fonte ou edição | Dedupe de fontes/novidade intactos | Repetição factual de ficha não é, sozinha, cópia editorial |
| PMO/QA | Mudança pequena no contrato da geração | Prometer ganho estatístico com um caso | Testes sem IA e um piloto real limitado | Registrar resultado observado, sem prometer taxa de acerto |

Decisão antes da implementação: critérios compartilhados explicitam que assunto/headline/abertura mantêm o mesmo foco sem copiar frases; positividade do gancho global não proíbe ressalva factual no corpo; catálogo pode repetir uma especificação, mas texto/ângulo não pode ser cópia histórica. Revisor deve avaliar tudo na primeira rodada e não criar requisitos ausentes. Preservar erros concretos no canal de diagnostics/feedback existente. Agrupar códigos de falha editorial em um aviso por edição, consultando identidades antigas para não repetir avisos já enviados. Sem ampliar schema, budget, chamadas ou tempo. Rollback por revert desses arquivos; nova execução real somente depois de testes e implantação, usando os diagnósticos existentes como dados, nunca como autorização para ignorar as fontes.

### Ampliação implementada e validada localmente

Writer e reviewer recebem o mesmo contrato de critérios, com revisão completa desde a primeira rodada e veto a garantias de visibilidade. A falha final carrega suas issues; erros de evidence sem revisão também passam pelo diagnostic e são persistidos como feedback para a próxima preparação limitada. Falhas editoriais de preparação compartilham uma identidade de alerta, incluindo consulta às identidades antigas já notificadas; falhas de transporte continuam incidentes separados. Não houve troca de modelo, aumento de chamadas/tempo ou remoção de gate factual, fonte inédita, validação de oferta, novelty ou consentimento.

77 testes direcionados passaram, incluindo a rejeição independente mantida, limite4 chamadas, contrato compartilhado, preservação de issues, feedback de evidence, agrupamento de avisos e separação de falha de transporte. Ensaio SQL também confirmou rollback da definição original, reaplicação e supressões preservadas. pnpm validate novamente aprovado(TypeScript,71 testes,build); ESLint dos10 arquivos e diff check aprovados.

Revisão posterior desta ampliação: Produto Pass(contrato coerente e escopo); CTO Pass(mesmo fluxo/budget); IA Pass(veto factual e limites testados); Segurança Pass(sem mudança de privilégios/PII); UX Pass(incidente editorial único); CX Pass(feedback persistido e dedupe retrocompatível); Growth Pass(curadoria/fontes/ofertas intactas); PMO/QA Pass(77 regressões,SQL,lint,validate e rollback). Resultado até aqui é validação local; melhoria de taxa de aprovação não comprovada estatisticamente. Um piloto real após publicação verificará o comportamento desta edição.

## Nova evidência do piloto e decisão antes do ajuste de evidence

Migration oficial0027 aplicada e reativação confirmada(168 elegíveis/16 suprimidos,sem mudanças nas inscrições). Commit integrado df5b37fba5d3567e2ba873c56c7f35481dddc2ae. Regeneração automática de types.ts(insere ComputedFields e NonNullable<Json>) e notação equivalente em drizzle.config.ts foram efeitos da ferramenta oficial, não alterações de runtime. O piloto ainda foi rejeitado: primeiro draft parafraseou evidence em video-0; isso consumiu a reparação antes de poder corrigir o conteúdo. O segundo recebeu4 críticas concretas(abertura repetida,frase sem fonte em article-0,cópia mecânica do trecho de piloto automático e generalização sem fonte em video-1). Não há candidato aprovado ou campanha.

Decisão: restringir a saída estruturada de evidence a opções literais extraídas deterministicamente de cada fonte, ligadas ao ID exato de seção por anyOf/enum aninhado. O modelo escolhe uma citação existente em vez de precisar recopiá-la livremente. Manter validação local da própria fonte e revisão independente de TODAS as afirmações; a lista de quotes não autoriza fatos. Mesmos campos/schema de domínio,modelo,budget,tempo e fontes. Até9 opções por fonte(amostradas no texto e título),sem chamada extra. JSON Schema suportado conforme [documentação oficial](https://developers.openai.com/api/docs/guides/structured-outputs).

Revisão prévia do ajuste: Produto prosseguir(eliminar erro mecânico sem relaxar conteúdo); CTO prosseguir(schema de resposta interno,sem DB/API novos); IA condicionado(enum por ID,sem transformar evidence em aprovação factual); Segurança prosseguir(fontes continuam dados não confiáveis); UX N/A(nenhuma interface muda); CX prosseguir(mesmo feedback/alerta,menos reparo desperdiçado); Growth prosseguir(fontes/curadoria/ofertas intactas); PMO condicionado(testes de associação quote/fonte,limite e gate independente,mais validate). Trade-off: conjunto de citações representativas é limitado; o reviewer ainda lê a fonte completa e pode rejeitar afirmações fora dela. Rollback:reverter somente writer/teste. Nova geração somente depois dos testes deste ajuste; não repetir o mesmo pipeline sem mudança verificável.

Ajuste implementado e validado:43 testes dos3 módulos diretamente afetados passaram, com enum literal associado ao ID correto, revisão independente mantida e fonte sem trecho utilizável bloqueada antes de qualquer chamada paga. ESLint2 arquivos,git diff --check e pnpm validate(TypeScript,71 testes,build) aprovados sobre df5b37f, incluindo os tipos regenerados pela migration. Revisão posterior:Produto Pass(mesma qualidade);CTO Pass(schema interno suportado/sem contrato público novo);IA Pass(opções reais por fonte e veto factual preservado);Segurança Pass(nenhuma permissão/PII nova);UX N/A(sem mudança de tela);CX Pass(mesmo fluxo de reparo/alerta);Growth Pass(fontes/ofertas/novidade intactos);PMO Pass(testes/budget/rollback). Aprovação real da edição ainda pendente; não alegar taxa de acerto comprovada.

Aviso operacional da denúncia real de30/11 enviado pelo runtime atualizado,providerID01a24134-4f8b-7af7-8999-9caa33abc371,auditoria4866 às13h17m57UTC. O responsável apresentou captura do e-mail recebido às10h18,confirmando chegada. É notificação retrospectiva do incidente original; banco ainda tem uma denúncia,168 elegíveis e16 suprimidos. Custo terminal da etapa migration/reativação/piloto/aviso:4,0 créditos(além de IA não discriminada); o texto parcial3,2 não é o total terminal. Publicação iniciada pelo conector,deployment8d8641b1-889e-57e1-9ef7-acd7513cef04,mas o painel ainda mostrava última publicação há4dias; nenhuma confirmação de release afirmada. Novo ajuste de evidence será integrado antes da confirmação da versão final.

## Candidato aprovado, publicação final e gate antes do envio

PR170 integrada em744543cad4019e96557af7833f3caf639a5f9b09. Piloto manual3 com o código alterado passou NA PRIMEIRA revisão,2 chamadas reais(uma redação/uma revisão),approved=true e issues vazias. validateScheduledNewsletter passou com23 entradas históricas. Proposta exata8706fcee-84d8-4b1b-9be7-f38b144768fe,candidato original gravado sem alteração de Unicode/NBSP,fingerprintbb604e51fb69c5151a9751cca186aa8d67ea30e9f361c31cc013b795a5e6449c,assunto“#23 — Seta boa pede um dedo de memória”. Não concluir ganho estatístico a partir de um piloto; evidência concreta é primeira revisão aprovada em2 chamadas. Custo terminal desse turno2,5 créditos(não a estimativa parcial1,6),IA separada não discriminada.

Conferência local do candidato exato: schema,modoagent,capa editorial,foco Bike,novelty e seleção histórica aprovados;17 páginas/imagens HTTP200,sem clicar afiliados. A divergência Mobylette foi conciliada: docs/BIKE_MODEL.md seção16 e a definição viva de get_price_tracker_catalog estabelecem oferta atual por is_current/ended_at/preço/link da mesma linha,independente da antiga flag radar_eligible. Mobylette tem is_current=true,ended_atNULL,preço5385/linkválidos e hasCurrentOffer=true no contrato público;não remover card correto nem editar elegibilidade para contornar. Z8Pro7955,V40Pro7999,StreetS8152 também confirmados.

Painel de publicação exibiu achados antigos:7 críticos marcados Outdated finding(advanced check há14dias),fora do diff da newsletter; o oitavo sobre offers_group_settings diz que app não pode acessá-la. Conferência viva confirmou RLS=true e SELECT/UPDATE negados a anon/authenticated nessa tabela. Nenhuma permissão,RLS,proteção de autenticação ou finding foi alterado/ignorado permanentemente. Esses achados preexistentes não são regressão deste diff. Publicação específica das correções solicitadas confirmada no painel:Your website was updated,após Update anyway relativo aos avisos preexistentes; não considerar o primeiro pending como prova de sucesso.

Gate operacional pelas8 perspectivas:Produto Pass(edição23/data/pauta);CTO Pass(lease/CAS,candidato exato e uma campanha);IA Pass(revisor independente aprovado,sem fallback);Segurança Pass(adminativo,168elegíveis/16suprimidos,sem novos privilégios);UX Pass(renderer e17URLs);CX Pass(cronativo e janela manualfinita,recibos ainda a conferir);Growth Pass(fontes inéditas e ofertascanônicas atuais);PMO Pass(testes/gates,backup de draft e ensaio PostgreSQL17 do script REAL de aplicação/rollback). GO para aplicar/prosseguir com o envio já autorizado. Script e snapshot em artifacts/newsletter-2026-12-04-{apply.sql,rollback.sql,draft-before.json} do checkout de referência. Rollback bloqueia se campanha já formada;depois de envio não repetir nem tentar desfazer.

## Aplicação e transporte

Candidato aplicado exatamente sob lease/CAS às10h32m17 São Paulo:revision2,modeagent legítimo,aprovação administrativa desta revisão para janela manual até11h02m17,propostaapplied,preparaçãosemerro. Não houve edição de inscrição,supressão,cron ou nova geração. O pipeline do candidato aprovado registrou início13h27m24,900 e término13h27m58,622UTC:33,722segundos,uma observação desta edição(sem garantia de latência futura).

Dispatcher190161 formou campanha únicaab570f6f-635e-4bb0-a305-8c7c978200b8 com168 destinatários e0 suprimidos incluídos. Request190162 sincronizou primeiros50;190170 próximos50;cron13h35UTC levou a150;190181 concluiu168,conciliou segmento e criou um único broadcast8d82e312-83ba-4ff1-804d-e966e2b14fe3. O Resend aceitou o envio às10h38m01 São Paulo(statussubmitted). Às10h38m43 havia142 recibos de entrega e nenhuma falha registrada. Conciliação do estadosent em andamento por nova chamada do dispatcher;essa chamada apenas lê o broadcastsubmitted,não envia novamente.

Smoke após publicação:/newsletter200,/api/admin/newsletter sem sessão401,POST/newsletter-worker sem assinatura403. As rotas preservam as proteções de acesso.

## Fechamento confirmado

Dispatcher190189 conciliou o broadcast existente,sent confirmado às10h38m42 São Paulo. Às10h39m20 foram confirmados168 eventos email.delivered para168 destinatários sincronizados,0 excluídos e nenhuma devolução,complaint ou falha dessa campanha. Uma única campanha hoje,um único broadcast;nenhuma retransmissão. enabled=true,last_errorNULL,retry_untilNULL,lease liberado;168elegíveis/16suprimidos. A denúncia antiga continua uma ocorrência e seu aviso operacional teve chegada confirmada pelo responsável.

O candidato final foi mantido exatamente no snapshot congelado da campanha. O limite automático de preparação não mudou;a tentativa manual3 fica registrada como recuperação do incidente com código alterado. Nenhuma geração futura foi acionada em teste,nem #22 reenviada,nem edição retroativa criada. A próxima execução habitual usa o cron já ativo e a agenda existente.

| Perspectiva | Revisão operacional final | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Edição23 de hoje entregue,sem edições extras |
| CTO e Arquitetura | Pass | Uma campanha/broadcast,candidato exato,CAS/lease e conciliação sent |
| IA e Agent Engineering | Pass | Geração final aprovada na primeira revisão,2 chamadas reais;gates factuais e de fontes intactos |
| Segurança | Pass |16 supressões preservadas,0 incluídas;autorização/admin/assinatura e grants do RPC intactos |
| UX/UI | Pass | Renderer/schema,17URLs e banner administrativo testados;publicação confirmada |
| CX e Operação | Pass |168 entregas,0falhas registradas;aviso recebido e incidentes editoriais deduplicados |
| Growth e CRO | Pass | Fontes inéditas,ofertas atuais e links diretos preservados;sem ampliação de audiência |
| PMO e QA | Pass | Testes direcionados,SQL/rollback,lint,validate71/build,smoke,recibos e custos registrados |

Custo terminal total dos3 turnos Lovable:4,6+4,0+2,5=**11,1 créditos**. A prévia inicial e as chamadas do AI Gateway,assim como o transporte Resend,usam os serviços existentes e não foram discriminados monetariamente pelo conector;nenhum plano/recarga contratado. Comandos,testes e revisão local sem custo adicional. Não somar estimativas parciais dos textos dos agentes aos totais terminais.

Condição final:operação restaurada e correções publicadas,sem pendência de envio desta edição. Evidência atual de primeira revisão aprovada não garante aprovação de toda edição futura;erros materiais continuam bloqueando e notificando a operação. Não reenviar esta campanha,mesmo que estatísticas de abertura/clique demorem a atualizar.
