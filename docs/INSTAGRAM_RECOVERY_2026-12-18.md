# Recuperação do Instagram — 18/12/2026

Classificação: estrutural (integração, IA e Storage). Base operacional: `821b1a2a901377d37cc31ab6c59833485e7f4cd5`. Pedido atual autoriza corrigir e retomar posts pelo Hub, sem duplicação nem créditos desperdiçados.

## Evidência anterior à alteração

Automação ligada, cron 13 executando a cada minuto, nenhuma reserva/revisão/publicação em andamento. Último post confirmado em 17/12 às 17h45 São Paulo, V9 Max com garupa, permalink DhEESJGDxDW. Histórico independente: 86 publicados e quatro envios incertos, que não podem ser repetidos. De 24 candidatos, 18 têm tentativa de capa sem JPEG final. Auditoria confirma seis recusas HTTP402 em 14/12 às 06h15–06h20, embora gerações novas tenham voltado a funcionar em 15–17/12. Há fontes inéditas além da janela fixa de 24.

## Revisão prévia das oito perspectivas

| Perspectiva | Impacto | Risco | Dependência | Recomendação |
| --- | --- | --- | --- | --- |
| Produto | Retomar três reservas futuras | Repetir pauta para preencher fila | Histórico das três vias e holds | Prosseguir preservando exclusões |
| Arquitetura | Percorrer janela completa limitada e reaproveitar arte antes de IA | Custo de leitura/tempo; concorrência | RPCs de stage/reserve existentes, limite de mil fontes | Prosseguir com teto explícito e sem writer novo |
| IA | Preferir originais aprovados e cache da revisão exata | Refazer chamada incerta ou reutilizar arte de outra revisão | Fingerprint e marcadores duráveis | Prosseguir sem apagar claims, no máximo uma geração por execução |
| Segurança | Mesma autorização e Storage privado | Bypass de autenticação ou checkpoint | HMAC, leases e CAS existentes | Prosseguir sem alterar credenciais, RLS ou assinatura |
| UX/UI | Mostrar pendência real e limpar erro ao reservar | Erro antigo sugerir paralisação após recuperação | Mesmo contrato do painel | Prosseguir sem redesenho |
| CX/Operação | Pautas bloqueadas deixam de impedir outras | Disparar retroativos ou repetir attention | Reserva somente futura, cron único | Prosseguir, observar reservas e recibos separadamente |
| Growth | Continuidade com fontes inéditas | Trocar fonte/artigo ou perder fidelidade | Mesmos critérios editoriais e dedupe | Prosseguir sem modificar legendas/relevância |
| PMO/QA | Testes direcionados e gate validate | Confundir patch local com retomada | Testes de incerteza, cache, paginação e entrega | Prosseguir com evidência produtiva antes de concluir |

## Decisão consolidada

- Escopo: remover a fome de fila causada por janela fixa de 24; procurar arte reutilizável antes de gerar; manter limite de seis tentativas/dia e uma geração/execução; não repetir tentativas incertas; limpar problema obsoleto após reserva confirmada.
- Dependências: código do repositório real, RPCs e bucket existentes; deploy isolado de editorial-admin após testes. Sem migration, mudança de cron, flags ou outro publicador.
- Aceite: fonte posterior à 24ª alcançada, cache posterior preferido a nova geração, ausência de replay em corrida/erro incerto e confirmação de reservas futuras reais.
- Fora de escopo: reconciliar ou reenviar os quatro posts attention; apagar marcadores; regenerar as 18 capas; publicar retroativos; modificar artigo, podcast, carrossel ou catálogo.
- Trade-off: pauta antiga incerta permanece pendente, enquanto outras fontes inéditas válidas podem avançar. Cache da mesma revisão precede IA, preservando identidade editorial. Leituras limitadas podem aumentar, mas evitam cobrança desnecessária.
- Rollback: reimplantar editorial-admin da base acima; preservar novos posts, JPEGs, marcadores, histórico e leases. Nunca restaurar snapshot sobre entregas posteriores nem religar publicador antigo.

## Revisão posterior e execução

Implementado no código operacional: leitura completa limitada a mil fontes, paginação de 50 metadados, duas passagens (reutilização antes de IA), cache da revisão exata e limpeza do aviso somente após reserva confirmada. Mesmas RPCs/holds, limite de três reservas, uma geração/execução e seis tentativas/dia. Marcadores incertos e quatro envios attention permanecem intactos.

| Perspectiva | Status local | Evidência |
| --- | --- | --- |
| Produto | Pass | Fonte válida após 55 pendências chega à reserva; três vagas preservadas |
| Arquitetura | Pass | Duas páginas reais no teste; mesma stage/reserve com CAS e limite de mil |
| IA | Pass | Cache posterior evita IA para fonte anterior; 402 e incerteza não são apagados |
| Segurança | Pass | Corrida de imagem permite uma chamada; sem alteração de auth/RLS/segredos |
| UX/UI | Pass | Aviso limpo após reserve confirmado; API/painel preservados |
| CX/Operação | Pass | Claims incertos preservados em execução seguinte; sem repescagem de horário |
| Growth | Pass | Fonte e revisão exatas, histórico das três vias e holds continuam excluídos |
| PMO/QA | Pass | 34 testes dirigidos, Deno check e pnpm validate (71 testes/TypeScript/build) aprovados |

ESLint direcionado sem a regra de formatação passou; o ESLint com Prettier registra formatação já presente nas áreas originais dos arquivos. `git diff --check` passou. Não foi executada suíte ampla. Testes offline não usam Meta, IA ou Storage produtivo.

GO para implantação isolada de editorial-admin e observação do cron; retomada produtiva ainda depende de reservas reais e confirmação do envio. Rollback da função identificado acima, sem restauração de dados sobre entregas novas.


## Implantação autorizada e ajuste de latência

Proprietário autorizou explicitamente implementar/publicar. PR187 integrada em `25030a84657759f63d72e74b8e3fa03b0efd7f1c`; implantação oficial isolada de editorial-admin concluída por volta de20:00:44UTC, hash enviado4158bd120b9d81cfa06a33ed85a53af31d784518ae8219b1bc3c4f7d0f98ebc9. Sem deploy de frontend, migrations, flags ou alteração de cron. Custo do pedido aproximadamente1crédito. POST de tick sem assinatura continua403. Cron20:01 retornou200/scheduled e criou uma reserva nova para18/12 às17h45São Paulo, com uma geração concluída e settings.automation_issueNULL.

Evidência nova: primeiro ciclo levou aproximadamente102s entre disparo e reserva, perto do timeoutHTTP110s. Decisão prévia atualizada: paralelizar SOMENTE as duas leituras independentes e sem escrita de JPEG/claim na passagem cache-only. A validade do JPEG continua prevalecendo; semJPEG, uma falha ao ler claim continua bloqueando a fonte. Caminho pago e seus claims/budget não mudam. Produto/IA/Segurança/Growth: preservar comportamento e custo; CTO/CX: reduzir espera sem writer concorrente; UX: nenhuma mudança; PMO: exigir testes de concorrência das leituras, erro de marcador e gatevalidate. Recomendação conjunta: prosseguir neste incremento pontual; nenhuma divergência material.

Aceite adicional: duas leituras iniciadas juntas, sem liberar geração se marcador estiver indisponível; JPEGválido emcache continua servido se leitura do marcador falhar. Rollback: reimplantar25030a8 preservando todos os dados. Sem novas gerações de teste nem repetição de envios.

Revisão posterior do ajuste: ProdutoPass(mesmas fontes/reservas), CTOPass(duas leituras iniciadas juntas e mesma preferência peloJPEG), IAPass(nenhuma mudança no caminho pago), SegurançaPass(falha de claim semJPEG continua fechada), UXPass(painel/contrato intactos), CXPass(redução de latência sem replay), GrowthPass(dedupe intacto), PMO/QA Pass(36 testes dirigidos, Deno check, lint direcionado e pnpm validate71/TypeScript/build). GO para deploy isolado do mesmo escopo autorizado.
