# Modelo ausente do catálogo — Smart MT2

## Evidência e decisão antes da implementação

O responsável determinou que vídeos sem Bike no catálogo também sejam publicados. No lote real, `QR3Xp9hfJDA` nomeia Smart MT2 no título e na abertura da transcrição. O catálogo não contém MT2, mas a detecção por palavras da transcrição associou a entidade distinta `scooter` e duas comparações (`v8_pro`, `v9_max`). O primeiro texto foi salvo, porém seu card Radar apontava para Scooter. A fonte foi colocada em `needs_review` com CAS antes de capa/publicação; texto e VTT preservados. Nenhuma repetição de saída incerta foi autorizada por essa pausa.

Classificação estrutural: detecção editorial de entidades e integração de fonte comercial. Correção mínima: se o título nomeia um código de modelo ausente do catálogo, não usar outro modelo citado incidentalmente como substituto. Seleção explícita válida continua tendo prioridade; títulos gerais sem código de modelo mantêm a detecção atual. No salvamento durante geração de artigo, usar a mesma detecção contextual e permitir limpar um vínculo antigo não sustentado.

| Perspectiva | Impacto / risco | Dependência / recomendação |
| --- | --- | --- |
| Produto e Estratégia | Modelo desconhecido pode virar artigo sem entidade; risco de perder links opcionais. | Fidelidade prevalece sobre vínculo comercial; prosseguir. |
| CTO e Arquitetura | Guarda localizada na detecção; risco de afetar cadastro manual. | `saveVideo` tem somente um caller, a geração de artigo, e pode usar a detecção contextual; cadastro manual separado preservado; testar persistência; prosseguir. |
| IA e Agent Engineering | Writer recebe Bikes vazias para produto sem correspondência; risco de manter título genérico anterior. | Correção editorial restrita com a mesma transcrição e QA independente; prosseguir condicionado. |
| Segurança | Sem novo dado, segredo, RLS ou permissão; risco de aceitar ID não validado. | Seleções explícitas continuam validadas contra catálogo; prosseguir. |
| UX/UI | Evita Radar da Bike errada; nenhum novo controle necessário. | Preservar edição atual e seleção opcional; prosseguir. |
| CX e Operação | Smart MT2 retoma sem cadastro fictício; risco de replay do writer/capa. | Texto anterior concluído conhecido e capa ainda não iniciada; reparo limitado, sem duplicar fonte; prosseguir. |
| Growth e CRO | Retirar link comercial incorreto, manter tema e identidade do produto. | Não inventar oferta nem transformar Smart em outro produto; prosseguir. |
| PMO e QA | Novo caso real no mesmo escopo autorizado. | Regressões para modelo conhecido, desconhecido, título genérico e vínculo antigo; gate local e revisão produtiva; prosseguir condicionado. |

Trade-off explícito: um título com código desconhecido pode citar Bikes conhecidas para comparação. A correção conserva o texto da fonte e evita escolher uma delas como produto principal automaticamente; vínculos comerciais opcionais podem ser definidos explicitamente quando sustentados. Não inventar Bike para preencher o Radar.

Aceite: Smart MT2 não vira Scooter/V8/V9; artigo e metadados do vídeo podem permanecer sem Bike; modelos conhecidos e títulos editoriais gerais preservam comportamento; seleção explícita válida continua funcionando. Não alterar prompts/modelos, esquema, ofertas, títulos ou mídia já publicados. Rollback: reverter a correção para `cf9245fb`; manter Smart em revisão até fonte e vínculos serem conciliados.

## Revisão pós-implementação local

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Modelo desconhecido é preservado como assunto, sem substituição comercial. |
| CTO e Arquitetura | Pass | Guarda pequena na detecção; `saveVideo` é exclusivo da geração editorial e agora usa a mesma política. |
| IA e Agent Engineering | Pass | Teste com Smart MT2/Scooter/V8/V9 retorna zero Bikes; fonte continua obrigatória e writer não muda. |
| Segurança | Pass | Seleção explícita continua validada; sem segredo, permissão ou schema novo. |
| UX/UI | Pass | Nenhum controle novo; ausência de vínculo é válida e não força Radar. |
| CX e Operação | Pass no escopo local | Persistência limpa associação antiga não sustentada e respeita seleção explícita; saída concluída é preservada para correção limitada. |
| Growth e CRO | Pass | Impede oferta de produto diferente; títulos gerais e modelos conhecidos preservados por regressão. |
| PMO e QA | Pass no escopo local | 144 testes dirigidos, lint direcionado, `git diff --check` e `pnpm validate` com 71 regressões/TypeScript/build passaram. |

Estado: pronto para implantação isolada no mesmo escopo autorizado. O artigo Smart MT2 segue retido até retirar os vínculos incorretos, revisar o nome/modelo no texto e passar pelo QA final independente. Nenhum `Pass` local equivale a aprovação desse rascunho produtivo.

## Recibo de ativação

PR193 integrada em main (010daa35); backend implantado em 30/12 15:07:22 UTC, source hash 5aa4b8d9d48176823220d55772a49afd88cf15f18ac66c230a6792c2dc8342d9. Smart MT2 teve associações de artigo/vídeo limpas com CAS e snapshot integral em editorial_model_association_corrected. Capa própria já gerada, sem vínculo fictício; revisão final segue no fluxo de correção do contexto de preço. Fechamento em EDITORIAL_BATCH_OPERATIONS_2026-12-30.md.

Fechamento: Smart MT2 publicada com QA aprovado (95), sem primary/related no artigo ou vídeo e zero Radar. URL: https://vitalemobilidade.com/conteudos/smart-mt2-onde-esta-a-pegadinha-da-bicicleta-eletrica-barata .
