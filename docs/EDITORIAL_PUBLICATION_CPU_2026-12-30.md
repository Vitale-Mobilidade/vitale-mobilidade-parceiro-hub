# Publicação longa — orçamento de CPU

## Evidência e decisão prévia

Classificação estrutural: pipeline editorial/IA. O ranking completo dos30 modelos está salvo com capa própria. A publicação pg_net72919 retornou546 WORKER_RESOURCE_LIMIT, sem novo QA persistido. Logs internos confirmam CPUTime,2255 ms acumulados no isolate30321397-034d-42fa-bfef-9fe443e17eba após7 requisições; memória33 MB, execução3 s. Não há prova de qual estágio terminou nem de chamada de IA iniciada. Fonte retida com CAS em needs_review, sem repetir writer/capa ou marcar aprovação.

O caminho de publicação calcula screenDiversity para o corpus inteiro e depois reviewPeers, que repete screenDiversity para cada artigo apenas para registrar reviewedPeerCount. Nenhum peer integra o reviewPayload ou a chave de cache desde a política que impede similaridade de bloquear um vídeo novo. O contador atual não corresponde a peers efetivamente enviados ao revisor.

| Perspectiva | Impacto / risco / dependência / recomendação |
| --- | --- |
| Produto e Estratégia | Remover trabalho redundante que não aprova conteúdo; preservar cada vídeo; prosseguir. |
| CTO e Arquitetura | Eliminar somente reviewPeers da publicação automática, manter screenDiversity informativo; nenhuma mudança de infra; prosseguir. |
| IA e Agent Engineering | Review factual, fonte integral e cache exato inalterados; reviewedPeerCount deve ser0 porque o payload não contém peers; prosseguir. |
| Segurança | Autenticação, lease, evidência literal e CAS intactos; sem secrets/schema novo; prosseguir. |
| UX/UI | Nenhuma alteração de interface/arte; prosseguir. |
| CX e Operação | Preservar rascunho/capa; resultado incerto não prova QA aprovado; retomar só com revisão independente necessária, auditada, sem repetir etapas concluídas; prosseguir condicionado. |
| Growth e CRO | Similaridade segue informativa, não restringe publicação; conteúdo fiel e links mantidos; prosseguir. |
| PMO e QA | Regressão funcional demonstra0 rankings redundantes e QA real mantido; gate local, deploy e smoke necessários; prosseguir condicionado. |

Trade-off: o relatório deixa de contar peers que nunca foram enviados ao revisor. O diagnóstico não atribui todo o uso de CPU a essa função: limite era acumulado no isolate. A mitigação remove custo concreto desnecessário sem mudar política. Escopo: caminho automático apenas; planner/manual preservam reviewPeers. Aceite: função de ranking redundante não chamada; score informativo persistido; rejeição factual e cache/revisão continuam guardados. Rollback: revert para39fcfaa1, rascunho em revisão até nova conciliação.

## Revisão posterior local

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Aprovação continua dependendo da fidelidade de cada vídeo. |
| CTO e Arquitetura | Pass | Eliminada somente comparação N vezes redundante da publicação; score informativo permanece. |
| IA e Agent Engineering | Pass | Payload/modelo/chave de cache/rejeição factual intactos; teste funcional exige chamada real ao revisor. |
| Segurança | Pass | Fonte, lease, CAS, evidência literal e capa mantidos pelos testes. |
| UX/UI | Pass | Sem novo controle ou mídia. |
| CX e Operação | Pass no escopo local | Artigo retido; nenhuma imagem ou writer reexecutado por esta correção. Validação produtiva precede encerramento. |
| Growth e CRO | Pass | Similaridade continua informativa e não bloqueia vídeo novo. |
| PMO e QA | Pass no escopo local | 128 testes dirigidos; lint direcionado, diff check e pnpm validate71/TypeScript/build passaram. |

A entrega produtiva continua condicionada ao QA final do ranking e dos demais rascunhos; somente implantar esta mitigação não comprova sucesso da publicação.

## Recibo e validação produtiva

PR195 integrada em main d566fa94b2010b8e580e5f290dd34a983a015a6f e backend implantado em 30/12 15:41:26 UTC, hash 683fae07a351c027d83b3a19deb0008f0564e908c242c8e080d0d7a62a6a77c1. O QA do ranking concluiu após a mitigação e persistiu os apontamentos factuais; após correções auditadas de nomes/ordenação, o ranking foi publicado com QA aprovado. Os 12 artigos do lote estão publicados. Ver fechamento em EDITORIAL_BATCH_OPERATIONS_2026-12-30.md.
