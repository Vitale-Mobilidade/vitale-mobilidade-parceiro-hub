# Newsletter: recuperação automática e continuidade — 17/12/2026

**Estado: corretivo local validado; produção ainda aguarda autorização de merge/publicação.** O responsável pede corrigir a raiz das falhas, sem recuperação manual diária, incluindo a edição de18/12 às06h30 São Paulo. A edição de18/12 permanece sem alteração produtiva até a publicação e a confirmação do próximo tick.

Classificação estrutural: IA, Supabase e Resend. Base f20201c5202bc4ea4715a290b0ad5b673bf30784 do projeto Lovable ativo638f4032-8ff8-45dd-b03b-e69c0c064154. Worktree codex/newsletter-automation-2026-12-17. Não substituir o projeto pelo checkout de referência.

## Diagnóstico confirmado

- A edição28 de18/12 tem draft fallback revisão1, duas tentativas, newsletter_writer_review_failed, nenhum retry pendente e nenhuma campanha. A primeira tentativa terminou com título que inventava mudança de piso no teste da GT2000; a seguinte corrigiu o ponto, mas terminou com crítica editorial à reprodução da ficha da LAF Street. O revisor não deve exigir uma história de uso que a ficha não fornece.
- O fluxo permite duas execuções editoriais persistentes e depois mantém uma contingência que nunca se torna enviável automaticamente. O checkpoint evita retrabalho, mas não resolve o bloqueio terminal. O contador legado não representa sozinho chamadas pagas ou taxa de falha.
- Desde16/11 há quatro estados finais writer_review_failed no snapshot de preparações:23/11,07/12,09/12 e18/12. Há recuperações manuais documentadas em dezembro e ausência de campanha em09/12. Uma preparação com erro histórico pode coexistir com campanha enviada; por isso, campanhas e recibos foram conciliados separadamente.
- O worker verificava o remetente no Resend antes de saber se havia trabalho de transporte. Assim, emitia alertas de rede mesmo após a entrega. O last_error global podia permanecer apesar de envios posteriores. Em14/12 houve205 entregas e em16/12 houve210; essas campanhas não foram reenviadas.

## Revisão prévia das oito perspectivas

| Perspectiva | Impacto                                                             | Risco                                                     | Dependência                                                     | Recomendação                                           |
| ----------- | ------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------ |
| Produto     | Preservar calendário com edição mais simples quando a redação falha | Conteúdo genérico ou repetido                             | Fontes publicadas inéditas e modo interno explícito             | Prosseguir com resumo de fontes, sem texto rejeitado   |
| CTO         | Reutilizar curadoria, lease, CAS e dispatcher                       | Writer paralelo ou envio duplicado                        | Mesmo draft/campanha, validação independente e RPC atual        | Prosseguir sem migration, cron ou fila novos           |
| IA          | Compatibilizar revisão com fonte limitada; fallback sem IA          | Liberar fato inventado ou atribuir geração inexistente    | Fonte exata, marcador source_digest e checagem determinística   | Condicionado à rejeição de texto adulterado            |
| Segurança   | Preservar consentimentos, supressões e segredos                     | Marcador adulterado passar conteúdo arbitrário            | Reconstituir conteúdo a partir de fontes atuais antes de enviar | Bloquear divergência, fonte ausente ou oferta inválida |
| UX          | Exibir corretamente o modo e a agenda                               | Digest validado aparecer como revisão manual pendente     | Helper de agenda e rótulo administrativos                       | Mudança mínima no painel                               |
| CX          | Evitar intervenção diária e alertas ociosos                         | Ocultar falha real ou repetir envio incerto               | Auditoria, backoff e conciliação do provedor preservados        | Prosseguir com limite e diagnóstico persistentes       |
| Growth      | Manter fontes inéditas, relevância e ofertas reais                  | Repetição, Bike sem contexto ou preço inventado           | Curadoria e política Bike existentes                            | Preservar gates comerciais e de novidade               |
| PMO/QA      | Corretivo auditável e recuperável                                   | Confundir código testado com envio/agendamento confirmado | Testes dirigidos, validate, diff e rollback                     | GO condicionado ao gate e à publicação autorizada      |

## Decisão consolidada e trade-offs

Quando a IA falha por indisponibilidade ou esgota suas duas execuções, o mesmo fluxo compõe uma edição com títulos e resumos já publicados, referências explícitas aos vídeos e ficha da Bike. Não usa transcrição interpretada, texto rejeitado nem chamada paga adicional. Uma edição assim tem menos elaboração autoral que a redação ideal; essa redução controlada foi escolhida para evitar perder a data. Não é permissão para inventar, repetir fontes enviadas ou vender oferta inválida.

O modo usa composition=source_digest no JSON existente e mantém generation_mode=fallback; não simula autoria de IA ou aprovação humana. O corpo é recomposto e comparado com as fontes atuais, as identidades são resolvidas independentemente do metadado recebido e os gates de novidade, imagens, Bike, oferta e render continuam ativos. O marcador sozinho não autoriza envio. Resumos longos não são truncados, pois a condição decisiva pode estar no final; nesse caso usa-se referência ao título.

Escopo: fallback automático a partir da edição18/12, orientação específica para fonte Bike limitada à ficha, estado correto da agenda/painel, Resend apenas quando há transporte pendente e limpeza condicional de erro transitório após conexão de transporte bem-sucedida. Holds, edição humana, aprovação vigente e campanha formada permanecem protegidos por revisão/lease/CAS.

Critérios: falha da IA termina em digest validado sem mais IA; reinício não repete orçamento pago; conteúdo adulterado/fonte repetida/oferta inválida continuam bloqueados; indisponibilidade das fontes mantém backoff e aviso; tick ocioso/edição enviada não consulta Resend; estados incertos continuam conciliados, nunca reenviados. Depois da publicação, conferir recuperação automática e agenda da edição18/12 por leitura independente.

Fora do escopo: novo schema, novo provedor, alteração de público, envio imediato, reenvio retroativo e compra de créditos. A indisponibilidade persistente das fontes ou do provedor continua impedindo um envio seguro; não prometer disponibilidade absoluta de terceiros.

Rollback: reverter o commit e republicar a base; contingências continuam bloqueadas no código anterior. Não restaurar contadores/contatos/supressões nem reenviar campanha. Antes de eventual campanha formada, um digest pode ser suspenso pelo editor existente; depois da submissão, conciliar o ID do provedor antes de qualquer decisão. Nenhuma migration é necessária; a definição viva de newsletter_form_campaign foi consultada e admite o modo não humano, preservando horário, lease, consentimento, intervalo46h e unicidade por data.

## Implementação e evidências

- Limite de escrita paga e checkpoint preservados. O modo source_digest reutiliza a seleção, não chama writer/transcripts e tem ledger próprio de tentativa gratuita, impedindo voltar à IA depois de reinício durante recuperação de fontes.
- Digest validado é salvo na mesma edição com revisão incrementada e reconhecido pela agenda automática; não se grava approved_by/approved_revision artificialmente. Na janela de envio, fallback ainda não resolvido pode ser recuperado sem pagar IA.
- Checagem exata do texto editorial, resolução real de source IDs e repetição contra todo o histórico; revalidação de oferta também na campanha congelada e imediatamente antes de submeter.
- Resend só é instanciado/verificado quando há submitted/unfinished. Broadcast em processamento conserva o segmento congelado. Erro transitório só é limpo sob lease e CAS do código correspondente após verificação de transporte; códigos permanentes continuam preservados.
- Nenhum envio, dado de contato, consentimento, supressão, cron, schema/RLS ou secret foi alterado nesta tarefa. Custo adicional Lovable/IA/Resend: zero até aqui.

## Revisão posterior do corretivo local

| Perspectiva | Status     | Evidência                                                                               |
| ----------- | ---------- | --------------------------------------------------------------------------------------- |
| Produto     | Pass       | Fallback restrito às falhas; calendário e fontes preservados                            |
| CTO         | Pass       | Mesmo fluxo/draft/campanha, lease/CAS e RPC vivo compatível; sem migration              |
| IA          | Pass       | Limites e checkpoint preservados; fallback sem modelos; contrato de fonte Bike coerente |
| Segurança   | Pass       | Texto e identidades adulterados bloqueados; autenticação/supressões intactas            |
| UX          | Pass       | Digest validado recebe estado agendado e rótulo específico; hold preservado             |
| CX          | Pass       | Recuperação após falhas/reinício, backoff e testes de tick ocioso/edição já enviada     |
| Growth      | Pass       | Fonte enviada e oferta perdida continuam bloqueadas; nenhuma alteração de links         |
| PMO/QA      | Pass local | 122 testes dirigidos, ESLint e gate validate; rollback e estado produtivo distintos     |

Validação:122 testes direcionados em8 módulos aprovados; ESLint dos13 arquivos de código/teste alterados e git diff --check aprovados. pnpm validate aprovado: TypeScript,71 testes do gate e build cliente/servidor. Dependências locais reaproveitadas em cópia isolada; verify-deps-before-run=false evita reinstalação automática antes do script, sem alterar manifesto/lockfile ou aprovar builds de dependências. Há aviso preexistente de inlineDynamicImports ignorado pelo codeSplitting; não houve erro de build.

Replay adicional, somente local, com snapshots reais de18/12 e28 campanhas históricas: schema, recomposição exata, identidade/novidade das fontes, ofertas, disponibilidade e renderer aprovados, sem IA ou escrita produtiva. Esses arquivos locais não integram a PR e não significam que18/12 foi ajustada. A tentativa de recuperação pelo editor foi interrompida; consulta independente confirmou revisão1/fingerprint/updated_at originais e nenhuma aprovação salva.

**Condição de release: GO condicionado à autorização específica de integrar/publicar.** Após publicar, aguardar o cron existente e conferir o mesmo draft de18/12, revisão, modo, preparação sem erro, agenda06h30, cron ativo e ausência de campanha antecipada. Só então declarar a edição recuperada/programada; entrega futura exige recibos posteriores.

PR de revisão: https://github.com/Vitale-Mobilidade/vitale-mobilidade-parceiro-hub/pull/185 (draft). Preview Netlify aprovado; Header rules aprovado; Pages/Redirect rules neutros. Vercel falha tanto no corretivo quanto na base f20201c; não é o hosting Lovable ativo e nenhuma configuração desses provedores foi alterada. Commit de código5580af58e59baca2a7d93f4889fbc418331021ed. Nenhum merge ou deploy executado. O conector GitHub recusou criação de PR com403; a PR foi aberta pela autenticação gh já disponível. Isso não altera o gate de autorização de publicação.
