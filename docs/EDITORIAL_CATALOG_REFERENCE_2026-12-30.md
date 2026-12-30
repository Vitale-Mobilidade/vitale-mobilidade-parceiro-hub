# Foto legítima do catálogo acima de 2 MB

## Revisão prévia e decisão

Classificação estrutural: integração de IA e catálogo. No lote autorizado, o ranking `nvwILAf2LbE` parou antes da chamada de imagem: D50 Cross está ready, PNG, 3.111.838 bytes. A rotina exige no máximo 2 MB por imagem, apesar do teto agregado de 8 MB. Não existe evento cover_generate_failed nem cover_generated: a guarda rejeitou os dados antes do provedor. Não repetir saída incerta.

| Perspectiva | Impacto / risco / dependência / recomendação |
| --- | --- |
| Produto e Estratégia | Permitir referências reais do catálogo; não excluir Bikes válidas para contornar capa; prosseguir. |
| CTO e Arquitetura | Compartilhar teto individual de 4 MB entre leitura e builder; manter total 8 MB, sete Bikes, MIME e storage privado; prosseguir. |
| IA e Agent Engineering | Referência oficial preserva identidade; sem mudança de modelo/prompt ou reaproveitamento de outra capa; prosseguir. |
| Segurança | Payload limitado; sem URL livre, segredo, RLS ou schema novo; prosseguir. |
| UX/UI | Nenhum controle novo; capa normal 16:9; prosseguir. |
| CX e Operação | Retomar somente a falha pré-provedor comprovada; manter writer, fonte e checkpoint; prosseguir condicionado à auditoria. |
| Growth e CRO | Preservar contexto comercial real e links atuais; não alterar afiliados; prosseguir. |
| PMO e QA | Regressão do tamanho real e limite superior; lint e pnpm validate antes do release; prosseguir condicionado. |

Trade-off: um item pode ocupar até metade do teto já existente; requisições cujo conjunto ultrapasse 8 MB continuam rejeitadas antes do custo. Escopo mínimo: limite individual 4 MB consistente nos dois pontos; nenhum resize, armazenamento ou geração alternativos. Aceite: PNG real de 3,1 MB aceito, vazio/MIME inválido/acima de 4 MB rejeitados, limite agregado preservado. Rollback: reverter esta mudança; artigo em revisão, sem repetir etapa paga incerta. Publicação e custo desta série autorizados na mesma conversa pelo responsável.

## Revisão posterior

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Ranking mantém as sete associações reais. |
| CTO e Arquitetura | Pass | Teto individual consistente, total 8 MB inalterado; nenhum armazenamento novo. |
| IA e Agent Engineering | Pass | Modelo/prompt/identidade oficiais preservados; não reutiliza capa alheia. |
| Segurança | Pass | MIME, limite, storage privado e sete referências continuam validados. |
| UX/UI | Pass | Fluxo e proporções inalterados. |
| CX e Operação | Pass | Falha pré-provedor conciliada por código e ausência de eventos de chamada; retomada restrita à fonte. |
| Growth e CRO | Pass | Associações e ofertas preservadas; sem mudanças de links. |
| PMO e QA | Pass | 12 testes dirigidos; lint sem erros (prettier desativado nos arquivos legados não formatados); pnpm validate: TypeScript, 71 testes e build cliente/SSR. |

Release backend-only autorizado no mesmo lote; nenhum outro canal ou arte existente será regenerado. Rollback: revert deste commit e retenção do ranking.

## Recibo de ativação

PR194 integrada em main (39fcfaa1241fe41d9e39db2985744eb8fa993759); backend implantado em 30/12 15:17:02 UTC, source hash 685f75f258b3675ab71c6c83051e264bacfabacfa9bb2c3ad702fd41a56cfced. O ranking retomou por CAS auditado depois de comprovar zero eventos de chamada de imagem; a capa foi gerada e salva normalmente. Nenhuma alteração de foto original, associação ou teto agregado. Resultado editorial final em EDITORIAL_BATCH_OPERATIONS_2026-12-30.md.
