# Retomada dos vídeos importados — exportação atual incompleta

## Evidência e autorização

Release anterior autorizado pelo responsável (“pode publicar e fazer”; “pode seguir”), PR191 integrada em `fd9d867e`, backend implantado em 29/12 às 15:51:20 UTC. As três credenciais Analisa foram salvas pelo formulário seguro nativo em 30/12, sem expor valores, e a publicação solicitada. O site informa `published_commit_sha=fd9d867e` e os assets do novo Admin retornam 200. Nenhuma geração paga foi concluída ainda.

A tentativa real do V9 Max, pelo Admin autenticado, retornou “Vídeo não encontrado na planilha. Nenhum artigo foi gerado.” antes de reservar/capturar. A exportação atual tem 217 vídeos, enquanto os seis solicitados já estão no catálogo persistido e no inventário não histórico desde 29/12, ativos, sem captura/artigo e em `needs_review`. Os seis IDs estão ausentes do CSV atual. Isso não é falha de legenda nem prova de exclusão intencional: o catálogo público já usa persistência para não encolher diante de exportações filtradas. A retomada ainda dependia exclusivamente do CSV corrente.

## Revisão pré-implementação

Classificação estrutural: integração Sheets, Supabase e geração editorial. Mudança mínima: retomar um vídeo já importado e ativo quando ele não aparece na exportação válida atual.

| Perspectiva | Impacto | Risco | Dependência e recomendação |
| --- | --- | --- | --- |
| Produto e Estratégia | Concluir os seis artigos expressamente solicitados. | Usar um vídeo desconhecido ou excluído. | Exigir inventário não histórico e registro ativo; prosseguir condicionado. |
| CTO e Arquitetura | Metadados persistidos completam lookup da geração. | Converter CSV inválido em autorização ou duplicar writer. | Manter parser estrito, lookup de artigos e reservas; fallback só para ID ausente de snapshot válido; prosseguir. |
| IA e Agent Engineering | Mesma captura original e writer. | Reusar resumo ou transcrição inventada. | Capturar VTT pelo grant do canal e preservar QA atual; prosseguir. |
| Segurança | Nenhuma credencial nova ou mudança de RLS. | Aceitar URL externa arbitrária. | ID validado, URL canônica correspondente, dois canais permitidos; Admin existente; prosseguir. |
| UX/UI | Botão de retomada funciona com registro já importado. | Erro genérico esconder nova falha. | Progresso explícito de uso do cadastro importado; motivos seguros; prosseguir. |
| CX e Operação | Nenhuma necessidade de recolocar linhas apenas para repetir captura. | Alterar planilha ou excluir registros históricos por engano. | Leitura limitada, sem editar planilha nem resetar fila; prosseguir. |
| Growth e CRO | Conteúdo mantém assunto real, mesmo sem Bike. | Inserir associação ou oferta sem correspondência. | Metadados opcionais, zero Bikes válido e nenhum vínculo inventado; prosseguir. |
| PMO e QA | Correção adicional no mesmo escopo autorizado. | Declarar artigo publicado antes do runtime. | Testes offline de elegibilidade e regressão, gate local, deploy e piloto real antes do lote; prosseguir condicionado. |

Trade-off: o snapshot atual continua prevalecendo quando contém o vídeo; quando não contém, a importação anterior já conhecida pode ser retomada com autorização administrativa. Não aceitar vídeos sem registro ativo e inventário não histórico, não transformar erro de snapshot em fallback, não copiar fonte de outro vídeo. Não exigir Bike para liberar conteúdo.

Decisão consolidada: acrescentar lookup privado e limitado para metadados já importados; preservar geração, fonte original, associação opcional, idempotência e QA. Aceite: os seis conhecidos podem ser localizados; registros externos/inativos/históricos ou com URL divergente são rejeitados; sem nova transcrição ou conteúdo inventado. Fora de escopo: mudar planilha, baseline, migração, auth, modelos ou política de publicação. Rollback: reverter somente esta correção para `fd9d867e`, mantendo a autorização Analisa, capturas e artigos salvos.

## Revisão pós-implementação local

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Somente registros ativos já importados e não históricos podem ser retomados; fonte desconhecida segue rejeitada. |
| CTO e Arquitetura | Pass | CSV atual válido tem prioridade; fallback apenas na ausência do ID; reservas e dedupe existentes preservadas. |
| IA e Agent Engineering | Pass | Teste do gerador real em VM confirma persistência da captura original e rejeição do resumo enviado pelo cliente. |
| Segurança | Pass | ID/URL canônica, status e inventário conferidos; erros de banco falham fechados; nenhuma credencial no diff. |
| UX/UI | Pass | Progresso específico explica retomada pelo catálogo; falha de consulta tem mensagem segura. |
| CX e Operação | Pass | Não modifica planilha, baseline, artigos existentes ou inventário; não exige recolocar uma linha para retomar. |
| Growth e CRO | Pass | Zero Bikes permanece válido e sem oferta inventada; writer e QA não foram alterados. |
| PMO e QA | Pass no escopo local | 128 testes direcionados e `pnpm validate` (TypeScript, 71 regressões e client/SSR build) passaram. Piloto produtivo precede conclusão do lote. |

Sem conflito material remanescente no escopo local. A ausência de uma linha no CSV não é tratada como revogação de um registro ativo já importado para uma geração explicitamente solicitada pelo responsável. Registros inativos, históricos ou com metadados divergentes não entram no fallback. Estado: pronto para implantar no mesmo escopo já autorizado; nenhum artigo declarado gerado ou publicado por esta validação offline.

ESLint direcionado passou com as regras de formatação e `any` legadas desabilitadas, mantendo as demais regras. Um `prefer-const` preexistente na variável `generated` foi corrigido sem alterar comportamento. `git diff --check` passou. Nenhum manifesto, lock, credencial, modelo, contrato de auth ou migration foi alterado.

## Recibo de ativação

PR192 integrada em main (cf9245fb); backend implantado em 30/12 14:54:05 UTC, source hash adc9f5bf618594e3b368a9ed9376056024445dc631217b491b10ddd3b30c7af1. Piloto V9 Max e as demais fontes foram gerados pelo cadastro importado quando ausentes do CSV válido. Nenhuma linha da planilha foi alterada. Seis artigos já publicados até15:31 UTC; fechamento do lote em EDITORIAL_BATCH_OPERATIONS_2026-12-30.md.
