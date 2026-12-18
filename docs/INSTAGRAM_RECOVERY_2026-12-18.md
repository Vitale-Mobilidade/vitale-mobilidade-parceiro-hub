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


## Emergência de processamento — terceira revisão

A observação produtiva detectou HTTP546/WORKER_RESOURCE_LIMIT, não apenas latência. Duas reservas já estavam gravadas; um terceiro JPEG foi composto em execução iniciada antes da pausa e ficou em revisão porque a automação foi desligada antes da reserva. Em20:06:39UTC foi pausado apenas instagram_single_settings.automation_enabled para impedir novas admissões de IA. Histórico e reservas preservados. Budget atingiu seis posições (há disputa conservadora por quota); isso não equivale a seis gerações cobradas. Não apagar marcadores ou resetar quota.

Decisão emergencial, antes de prosseguir com ativação: verificar proporção da foto pelo cabeçalho JPEG/PNG para não decodificar todas as paisagens rejeitadas; salvar o background pago em objeto privado imutável por hash da revisão antes da composição; em falha posterior, recuperar somente esse background sem nova IA. Conferir flag novamente antes da passagem paga. Gerações anteriores sem background não podem ser repetidas.

| Perspectiva | Impacto / risco / dependência | Recomendação prévia |
| --- | --- | --- |
| Produto | Retomar reservas sem perder proteção de pauta; depende dos mesmos artigos e holds | Prosseguir, sem novo modelo editorial |
| CTO | CPU546 exige evitar decode inútil; checkpoint deve preceder composição e não criar writer | Prosseguir após teste de cabeçalho e recuperação |
| IA | Resultado pago precisa sobreviver à falha local; novo risco de reprocessar dado errado | Validar prefixo/revisão, MIME/tamanho e nunca repetir chamada incerta |
| Segurança | JSON privado com dados de imagem; risco de payload grande ou path alheio | Mesmo bucket privado, chave derivada e limites, sem credenciais novas |
| UX | Terceiro post em revisão precisa de conferência explícita; não fingir reserva | Preservar estado e conferir arte/legenda antes de aprovar essa peça |
| CX | Pausa protege custo; risco de esquecer reativação | Restaurar flag após deploy/validação e conferir cron/slots |
| Growth | Nenhuma repetição histórica para preencher fila | Mesma dedupe por fonte e fidelidade |
| PMO | Os dois primeiros incrementos não provaram estabilidade de CPU | Corrigir, testar, observar execução real; não declarar concluído antes |

Trade-off: não tentar recuperar os backgrounds que não foram persistidos nas execuções anteriores, preservando as novas tentativas incertas. Não ampliar quota nem regenerar uma fonte para compensar. Esta revisão substitui qualquer alegação anterior de GO produtivo completo: o release só fecha após confirmar proteção de CPU, estado final da fila e automação reativada.


Revisão posterior local da terceira etapa: ProdutoPass(fonte/artigo/pauta preservados), CTOPass(cabeçalho impede decode de paisagem e checkpoint precede render), IAPass(recovery/corrida não chama provedor), SegurançaPass(background privado validado por hash/revisão/MIME/tamanho; falhas fechadas), UXPass(terceira arte/legenda1080x1350conferidas noHub), CXPass(pausa verificada de novo antes de IA; reserva manual apenas da peça gerada nesta execução), GrowthPass(dedupe preservada), PMO/QA Pass(47testes focados, Deno check, ESLint sem formatação, diffcheck e pnpmvalidate71/TypeScript/build). Nenhuma geração remota usada nos testes. Gate técnicoGO para novo deploy isolado; flag permanece pausada até implantação.

A observação final das execuções anteriores encontrou4respostas cover_generated,3JPEGsfinalizados e2novos claims semJPEG (um retorno de imagem sem composição final e uma tentativa sem recibo conclusivo). Seis posições de budget, cinco claims de fonte. Não tratar quota como cobrança nem chamar essas duas tentativas novamente. Os90posts anteriores,4attention e18claims originais tiveram digest idêntico ao backup; duplicação entre os três caminhos=0. Duas reservas prontas e terceira peça emreview preservadas.

Os checks de previewNetlify separados falharam sem anotação de código. Não são o artefatoEdge em implantação e não houve publicação/mudança de frontend/hosting; não foram declarados aprovados. Os gates locais passaram e o deploy/runtime será observado pelo ambienteLovable ativo.


## Resultado produtivo — 18/12 às 17h14 (São Paulo)

PR189 integrada em `5e946bb7d237c22557c473d8fed86993de7b64c8`. Terceiro deploy oficial isolado de editorial-admin concluído às20:13:20UTC; hash da origem `c9566b33d328ff26adb6efdc60a148e921c4663cc43042b901df0e8ec96680ad`. Custo informado pela API dos três pedidos de implantação: aproximadamente1,6créditos Lovable (não é recibo financeiro das imagens). Nenhuma publicação de frontend nem implantação de outra função. HMAC/auth preservados: tick sem assinatura403 após o último deploy.

A peça em revisão foi conferida visualmente e pela legenda no Hub e aprovada pelo botão existente, sem regeneração: reserva19/12 às11h45. A flag de automação foi restaurada para true após o recibo final; automation_issueNULL. Tick natural20:14UTC respondeu HTTP200/statusqueue_full sem timeout nem erro. Hub autenticado confirmou agenda ativa,0emrevisão,3agendados,86publicados e4attention.

| Próxima janela São Paulo | Peça inédita | Estado |
| --- | --- | --- |
| 18/12/2026 17h45 | V9 Max Duas Baterias da UFOFAST: para quem a segunda bateria faz diferença? | Agendada |
| 19/12/2026 6h15 | OUXI V8 Pro com pneu e suspensão de moto: o que muda no uso? | Agendada |
| 19/12/2026 11h45 | OUXI V8 Pro com garupa: o que muda com suspensão e pneus de moto | Agendada |

Nenhuma entrega dessas três peças foi antecipada. Agendamento e cron saudável não são recibo de publicação futura. Permanecem nos horários originais, sem repescagem de slots passados. Os90registros anteriores tiveram digest idêntico ao backup: d40528c200585535bfa745bb71e3c54e. As4attention e18claims antigos também mantiveram os respectivos digests. Dedupe final entre single/podcast/carrossel:0/0/0; nenhum attempted_at nos três novos agendados.

Custo de imagem observado na recuperação:3JPEGs prontos;4respostas cover_generated registradas;5claims de fonte e6posições de quota conservadora. Duas tentativas novas ficaram semJPEGfinal, sendo uma com resposta de imagem registrada e outra sem recibo conclusivo. Não foram repetidas e não se pode afirmar cobrança exata pelo contador de quota. Não houve reset de quota, exclusão de claims nem novas gerações de teste. O novo checkpoint só foi exercitado com mocks: não se forçou geração produtiva extra para testá-lo. As próximas tentativas válidas continuam sujeitas aos limites originais e já têm proteção de persistência antes do render.

### Revisão final das oito perspectivas

| Perspectiva | Status | Evidência / limite |
| --- | --- | --- |
| Produto | Pass | Continuidade retomada com três peças inéditas em janelas futuras |
| CTO | Pass | Deploy do merge correto; cabeçalho evita decode recusado; tick200; sem schema/cron/writer novo |
| IA | Pass | Cache primeiro, checkpoint/recovery sem modelo nos testes, tentativas incertas não repetidas; duas novas pendências explicitadas |
| Segurança | Pass | Tick não assinado403; mesma auth/bucket privado;90registros e históricos preservados |
| UX/UI | Pass | Hub mostra3agendados e agenda ativa; artes1080x1350 e legendas conferidas |
| CX/Operação | Pass | Pausa revertida, erroNULL, cron cheio; próximas publicações continuam agendadas, sem alegar entrega |
| Growth | Pass | Duplicações entre os três fluxos0/0/0; pauta e evidência preservadas |
| PMO/QA | Pass | 47testes focados, Deno check, lint direcionado, diffcheck, pnpmvalidate71/TypeScript/build e evidência operacional documentada |

GO operacional para o fluxo agendado. Riscos/pendências delimitados: quatro entregas attention antigas e vinte claims de capa semJPEG (dezoito anteriores, dois desta recuperação) exigem conciliação individual antes de repetição. Não impedem as demais fontes. Checkpoint de background ainda sem geração produtiva deliberada; cobertura por testes e interfaces de Storage existentes. Preview Netlify separado não foi publicado nem declarado aprovado. Rollback mantém toda a mídia e os dados; desativar apenas a automação caso necessário e reimplantar a versão anterior conhecida, nunca restaurar backup sobre novas entregas.
