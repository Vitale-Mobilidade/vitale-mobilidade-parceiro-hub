# Publicação da série Analisa — operação autorizada

Estado atual: **concluído**. Os 12 artigos estão publicados, com QA aprovado, fontes originais e verificação pública. As seções iniciais registram a operação e as decisões; o fechamento reúne os resultados finais.

## Decisão prévia para correções determinísticas dos rascunhos

Classificação estrutural (conteúdo/SEO e dados produtivos). O lote de 12 vídeos está autorizado para geração e publicação. Cada rascunho exige captura original e QA independente. Correções de texto são feitas pelo fluxo limitado existente; um erro exclusivamente de posição/ausência de módulo precisa de correção de dados após reconciliar o resultado do writer, sem gerar novamente texto ou imagem.

| Perspectiva | Impacto, risco, dependência e recomendação |
| --- | --- |
| Produto e Estratégia | Publicar fielmente cada vídeo sem exigir Bike; não remover associação real como contorno; prosseguir. |
| CTO e Arquitetura | Alteração CAS por vídeo/artigo/revisão/estado; snapshot completo anterior na auditoria; prosseguir. |
| IA e Agent Engineering | Preservar textos/evidências e capas concluídas; QA independente reexecutado, sem marcar pass manualmente; prosseguir. |
| Segurança | Somente dados dos 12 artigos, sem segredo ou RLS; auditoria do executor e motivo; prosseguir. |
| UX/UI | Card de produto somente junto à análise correspondente; nunca ofertar bike errada; prosseguir. |
| CX e Operação | Não repetir saída paga incerta; reconciliar falhas conhecidas e estados ativos; prosseguir condicionado. |
| Growth e CRO | Preservar ofertas reais e links diretos; módulos atuais podem ser reposicionados ou completados quando sustentados; prosseguir. |
| PMO e QA | Reversível e documentado; aceitação exige12 QAtrue/publicados e smoke público, não apenas fila; prosseguir condicionado. |

Trade-off: preservar a riqueza editorial corrigida pelo writer e mudar apenas o módulo resolve uma falha determinística que outra reescrita não corrige. Sem alteração de prompts, modelos ou schema. Dependências: worker não ativo sobre o artigo, QA com falha concreta, título/capa compatíveis. Rollback pelo snapshot na auditoria para devolver o rascunho à revisão.

## Operação

Capturas originais dos 12 confirmadas no canal UC7dXUd7jwDpCkj709LWfIYg. Usa-se somente dispatch_youtube_editorial_tick existente, com guarda restrita ao lote e estados; cron e chaves inalterados. Quatro páginas iniciais retornaram200 com H1, canonical e Article JSON-LD. Aguardando fechamento dos demais rascunhos e registro final.

### Guia de cinco Bikes: decisão adicional antes da escrita

Após duas correções limitadas concluídas, o último QA apontou perda do contexto de preço da virada e Radar GT2000 após V29 Pro. A primeira correção havia resolvido o texto, mas a segunda voltou ao recorte perene. Decisão: edição manual restrita, apoiada na transcrição integral de15.089 caracteres, recupera contexto temporal no título/abertura/metadados, acrescenta a decisão de compra em cada modelo e na conclusão, e move somente o Radar para a seção GT2000. Corpo técnico e FAQ permanecem. Sem preços estáticos ou oferta com vigência inventada.

As oito perspectivas acima continuam aplicáveis: Produto exige preservar oportunidade; IA exige suporte literal e revisão independente; Growth aceita explicitar custo-benefício sem preço estático; CTO/CX exigem CAS e reutilizar fundo na renderização do novo título; Segurança exige snapshot; UX exige card contextual; PMO exige novo QA antes de publicar. Todas recomendam prosseguir com essas condições; não há autorização para marcar pass nem aumentar o limite de reescritas. Rollback pelo snapshot completo no evento de auditoria.

### Ranking completo e falha terminal de CPU

A segunda correção limitada concluiu os30 modelos nas cinco faixas, com argumentos e metadados completos. A tentativa de QA seguinte terminou no limite de CPU do isolate, HTTP 546 em 3 s; logs não têm aprovação nem prova de se o provedor iniciou trabalho. Nenhuma aprovação será presumida ou escrita manualmente. Fonte retida por CAS e evento editorial_runtime_limit_held.

Após a mitigação PR195, revisar o layout determinístico: o Radar V20 Ultra Max deve acompanhar a seção Rojão, na qual a campeã é discutida. Mover somente esse módulo, com snapshot/lease/revisão, não repete writer, evidências ou capa. Essa alteração real produz uma nova revisão que exige novo QA independente; o resultado da tentativa interrompida não é reutilizável como aprovação. Não chamar isso de recuperação de resposta inexistente ou de comprovação de que não houve custo anterior. As oito perspectivas da decisão prévia permanecem aplicáveis; título/capa iguais permitem preservar o JPEG existente.

### Ranking: correção factual após QA funcional

A mitigação de CPU permitiu concluir e persistir o QA da revisão 8: a rejeição agora é factual, não de runtime. A revisão apontou numeração global1–30 sem suporte integral, inversão VL20/V9 Max, marca não canônica na GT2000 e Conan/Konnan Thunder. Decisão antes da escrita: remover números de posições não comprovadas nas listas/tabela, preservar as cinco faixas e a campeã explícita, registrar a vantagem relativa sustentada da VL20 sobre V9 Max e usar GT2000/Konnan Thunder do catálogo. A grafia ASR Dainal na V20 Pro também é removida em favor de V20 Pro. Preservar todos os sourceExcerpt literais, argumentos técnicos, FAQ e capa; alterar somente prosa de identificação/ordenação. As oito perspectivas apoiam sob as condições CAS/snapshot/QA independente já registradas. Nenhum resultado de QA é alterado manualmente.

### V8 Pro: correção pontual da saída concluída

O primeiro QA pediu recuperar a oportunidade de dezembro2026 e a comparação com V9 Max, V20 Ultra 15 Ah e a versão30 Ah. Antes de o writer executar outra redação paga, a fonte rewrite_pending foi retida por CAS. A transcrição integral foi lida. Decisão: manter as sete seções técnicas e FAQ, restaurar o contexto em H1/abertura/metadados/conclusão e acrescentar uma seção comparativa sustentada por excerpt literal. Nenhum valor estático ou vigência atual é afirmado; preço semanalmente variável é contextualizado uma vez. Reutilizar fundo de capa com novo título e rodar QA independente. As oito perspectivas da revisão prévia apoiam sob as mesmas condições de fonte, nomes, CAS, snapshot e fidelidade, evitando custo de nova redação integral.

### V8 Pro: precisão da variante no último QA

O QA da edição pontual aprovou os demais pontos e rejeitou somente a equivalência entre a alternativa V20 Ultra com bateria 30 Ah e o nome V20 Ultra Max: o catálogo enviado ao revisor não prova essa equivalência. Decisão restrita antes da escrita: retirar somente a expressão que atribui a equivalência ao catálogo; manter V20 Ultra com bateria 30 Ah exatamente como a fonte, sem novo vínculo de Bike. Preservar título, capa, demais textos e excerpts. As mesmas oito perspectivas apoiam fidelidade e precisão de variante, com CAS/snapshot e novo QA independente. A correção automática integral foi retida antes de iniciar para preservar a edição já concluída.

## Fechamento verificado — 30/12/2026 15:57 UTC

Os 12 artigos estão publicados, cada um com uma captura original do Analisa e QA independente aprovado. Total público: 228 artigos. Há exatamente um artigo ativo/publicado por vídeo do lote, nenhuma fonte do lote pendente e nenhuma duplicação de artigo. As 12 revisões aprovadas correspondem à revisão final de conteúdo; a alteração de status acrescenta somente a revisão esperada de publicação.

Todos os 12 links públicos retornaram HTTP 200 com H1, canonical e Article JSON-LD. As 12 capas públicas retornaram JPEG válido/HTTP 200. Inspeção visual das capas da Smart MT2 e do ranking confirmou título íntegro e composição legível. Smart MT2 permanece com primary null e related vazio no artigo e no vídeo, zero Radar e conteúdo publicado. Nenhuma Bike fictícia foi criada.

| Artigo publicado | Vídeo de origem | Bike principal | QA |
| --- | --- | --- | --- |
| [5 bikes elétricas para comprar na virada de 2026 para 2027](https://vitalemobilidade.com/conteudos/5-bikes-eletricas-para-comecar-2027-qual-combina-com-a-sua-rotina) | `1mn_7TBDrtk` | gt2000 | Pass |
| [V9 Max: para quem a bicicleta elétrica urbana faz sentido](https://vitalemobilidade.com/conteudos/v9-max-para-quem-a-bicicleta-eletrica-urbana-faz-sentido) | `1zLFLbWuNkE` | v9_max | Pass |
| [V29 Pro vale a pena para rodar muito? Autonomia, usos e pontos de atenção](https://vitalemobilidade.com/conteudos/v29-pro-vale-a-pena-para-rodar-muito-autonomia-usos-e-pontos-de-atencao) | `a_cbO0o5rKU` | v29_pro | Pass |
| [Eskute E6 vale a pena? Autonomia, conforto e limites no uso diário](https://vitalemobilidade.com/conteudos/eskute-e6-vale-a-pena-autonomia-conforto-e-limites-no-uso-diario) | `aJ1PvpiBA7k` | eskute_e6 | Pass |
| [OUXI V20 Ultra ou V20 Ultra Max: 15 Ah ou 30 Ah para o seu uso?](https://vitalemobilidade.com/conteudos/ouxi-v20-ultra-ou-v20-ultra-max-15-ah-ou-30-ah-para-o-seu-uso) | `iEFutPpCago` | v20_ultra | Pass |
| [Mangosteen FT07: por que a queda de preço reforçou seu custo-benefício](https://vitalemobilidade.com/conteudos/mangosteen-ft07-por-que-a-queda-de-preco-reforcou-seu-custo-beneficio) | `kMtdljuk4lE` | ft07 | Pass |
| [Ranking de 30 bikes elétricas de 2026: da campeã às que não valem a pena](https://vitalemobilidade.com/conteudos/ranking-de-30-bikes-eletricas-de-2026-da-campea-as-que-nao-valem-a-pena) | `nvwILAf2LbE` | v20_ultra_max | Pass |
| [UFOFAST VL20 ou V9 Max: quando a diferença de preço faz a VL20 valer mais a pena](https://vitalemobilidade.com/conteudos/ufofast-vl20-ou-v9-max-quando-a-diferenca-de-preco-faz-a-vl20-valer-mais-a-pena) | `OYpDsObrBoc` | vl20 | Pass |
| [Smart MT2: onde está a “pegadinha” da bicicleta elétrica barata?](https://vitalemobilidade.com/conteudos/smart-mt2-onde-esta-a-pegadinha-da-bicicleta-eletrica-barata) | `QR3Xp9hfJDA` | Sem Bike — permitido | Pass |
| [Ouxi GT2000 vale a pena? Potência, autonomia e quatro limitações importantes](https://vitalemobilidade.com/conteudos/ouxi-gt2000-vale-a-pena-potencia-autonomia-e-quatro-limitacoes-importantes) | `s8lxf0dgybo` | gt2000 | Pass |
| [Keepvital Y6 em dezembro de 2026: por que a queda de preço chamou atenção](https://vitalemobilidade.com/conteudos/keepvital-y6-em-dezembro-de-2026-por-que-a-queda-de-preco-chamou-atencao) | `Tf4GS44oG8k` | y6 | Pass |
| [OUXI V8 Pro em dezembro de 2026: a oferta compensa os limites?](https://vitalemobilidade.com/conteudos/ouxi-v8-pro-vale-a-pena-forca-nas-subidas-uso-com-garupa-e-quatro-limitacoes) | `VZHnFpJ9wKk` | v8_pro | Pass |


## Revisão posterior final pelas oito perspectivas

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Série completa 12/12 publicada; Bike opcional preservada. |
| CTO e Arquitetura | Pass | Capturas corretas, fallback restrito, guarda de fotos e custo de CPU corrigidos; SSR e contratos preservados. |
| IA e Agent Engineering | Pass | VTT original, transcript igual à captura e QA independente aprovado para cada artigo; nenhuma aprovação escrita manualmente. |
| Segurança | Pass | OAuth separado e canal conferido; segredos fora do Git; auth/HMAC/RLS inalterados; correções de dados com CAS, auditoria e snapshot de rollback. |
| UX/UI | Pass |12 páginas e capas acessíveis; títulos/canonical/JSON-LD corretos; nenhum Radar de outra Bike na Smart. |
| CX e Operação | Pass | Todos os estados done; artigo único por vídeo; fundos de capa e saídas concluídas preservados. |
| Growth e CRO | Pass | Intenção e contexto temporal da fonte mantidos sem preços estáticos/validade inventada; links comerciais existentes preservados. |
| PMO e QA | Pass | Testes dirigidos 146/128/144/12/128 nos escopos das correções; pnpm validate 71/TypeScript/build passou antes de cada release de código; smoke público 12/12. |

Os conjuntos de testes se sobrepõem; os números acima não devem ser somados como testes únicos. O último gate de código foi executado no worktree ativo com o mesmo código da PR195. As mudanças posteriores são documentação e dados editoriais auditados, sem código novo.

## Recibos de implantação e rollback

- PR191: main fd9d867e, backend 29/12 15:51:20 UTC, source c13d2ef99c69e555066fc2437e780c8114d1dc4cb160055d66638f811a935006. Interface publicada pelo fluxo nativo do Lovable (último recibo b432afb7-600f-5072-9b05-5ba228ec417b).
- PR192: main cf9245fb, backend 30/12 14:54:05 UTC, source adc9f5bf618594e3b368a9ed9376056024445dc631217b491b10ddd3b30c7af1.
- PR193: main 010daa35, backend 30/12 15:07:22 UTC, source 5aa4b8d9d48176823220d55772a49afd88cf15f18ac66c230a6792c2dc8342d9.
- PR194: main 39fcfaa1241fe41d9e39db2985744eb8fa993759, backend 30/12 15:17:02 UTC, source 685f75f258b3675ab71c6c83051e264bacfabacfa9bb2c3ad702fd41a56cfced.
- PR195: main d566fa94b2010b8e580e5f290dd34a983a015a6f, backend 30/12 15:41:26 UTC, source 683fae07a351c027d83b3a19deb0008f0564e908c242c8e080d0d7a62a6a77c1.

As quatro últimas correções são backend-only e não exigem nova publicação do frontend. Nenhuma migration, RLS, domínio, DNS, cron, oferta, planilha ou idioma de vídeo foi alterado. Os cinco recibos de deploy registraram 3,6 créditos de build no total; esse número não inclui a inspeção de runtime nem a geração editorial/imagens e não é uma estimativa do custo total.

Rollback de código: revert isolado da PR afetada e implantação nativa da função correspondente. Correções manuais preservam snapshots integrais nos eventos editorial_model_association_corrected, editorial_temporal_layout_corrected, editorial_rank_layout_corrected, editorial_rank_fidelity_corrected, editorial_opportunity_context_corrected e editorial_variant_label_corrected. Qualquer reversão de conteúdo público deve preservar a fonte, reter o rascunho afetado e revalidar capa/QA; não repetir writer ou imagem de saída incerta.

Conflitos resolvidos: catálogo não justifica trocar a variante da fonte; foram usados nomes sustentados, sem numeração de ranking inventada ou associação fictícia. O incidente 546 foi documentado sem presumir que a chamada de IA ocorreu ou não ocorreu. A nova revisão após correção real de layout recebeu QA independente e passou. Limites futuros de provedor continuam sendo tratados por retenção/reconciliação do fluxo, sem promessa de sucesso irrestrito.

Estado final: concluído. Sem Fail material pendente neste lote.
