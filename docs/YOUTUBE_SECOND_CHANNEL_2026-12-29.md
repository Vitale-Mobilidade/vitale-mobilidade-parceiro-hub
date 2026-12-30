# Vitale Analisa — autorização editorial por canal

## Revisão pré-implementação

Classificação: estrutural, por alterar integração YouTube/OAuth e validação de fonte editorial. Objetivo: processar vídeos dos dois canais próprios mantendo credenciais e rastreabilidade por canal. Base: `origin/main` em `dd8660fb`; nenhum deploy autorizado nesta etapa.

| Perspectiva | Impacto | Risco | Dependências e recomendação |
| --- | --- | --- | --- |
| Produto e Estratégia | Segundo canal alimenta os artigos pela mesma planilha. | Duplicar artigos ou confundir fontes. | Preservar YouTube ID e reservas existentes; prosseguir condicionado. |
| CTO e Arquitetura | Captura e checkpoints passam a reconhecer dois IDs explícitos. | Aceitar na captura e rejeitar na publicação; substituir token principal. | Revisar captura, retomada, reescrita, publicação e descrição; credenciais separadas; prosseguir. |
| IA e Agent Engineering | Mesma fonte original e writer. | Usar descrição como substituto de transcrição ou gerar sem fonte. | Continuar exigindo VTT original e evidência literal; testes offline; prosseguir. |
| Segurança | Novo consentimento OAuth para o Analisa. | Token do canal errado, segredo em logs ou ampliação arbitrária de canais. | Dois IDs fixos; confirmar `channels.list(mine=true)` antes de salvar token; arquivo privado exclusivo; prosseguir condicionado. |
| UX/UI | Admin explica falha de canal/conexão. | Orientar retentativa que sempre falha ou expor resposta do provedor. | Mensagens controladas em português; consultar código de erro seguro da auditoria; prosseguir. |
| CX e Operação | Liberação e retomada dos vídeos já importados. | Reconectar principal no lugar do Analisa e repetir saídas existentes. | Consentimento separado, verificação de identidade e piloto de captura sem IA; prosseguir condicionado. |
| Growth e CRO | Conteúdo novo mantém fluxo e links atuais. | Mudança de assunto, links ou SEO durante reparo de integração. | Sem alterar writer, links ou páginas públicas; prosseguir. |
| PMO e QA | Entrega local e roteiro de ativação. | Declarar liberação só porque testes simulados passaram. | Testes direcionados, `pnpm validate`, consentimento real e captura piloto separados do release; prosseguir condicionado. |

Conflitos e trade-offs: uma lista de canais sozinha remove o primeiro bloqueio, mas não concede acesso às legendas. Usar o mesmo refresh token implicitamente para ambos oculta a dependência de autorização. Decisão: credencial própria para o Analisa, sem fallback para o principal na leitura de suas legendas. A API exige `youtube.force-ssl`, mais amplo que leitura; o consentimento será exibido ao responsável, com uso restrito a operações GET de captura. Referências: https://developers.google.com/youtube/v3/docs/captions/download e https://developers.google.com/youtube/v3/docs/channels/list .

## Decisão consolidada

- Escopo: permitir apenas Mobilidade `UC9LuObKw8ZLoQBk6qHydEeg` e Analisa `UC7dXUd7jwDpCkj709LWfIYg`; selecionar token de legendas pelo canal identificado na API; preservar todos os checkpoints e mostrar a causa no Admin.
- Dependências: implementar e validar localmente; consentimento Google selecionando Analisa; verificar identidade antes de salvar; piloto de captura sem modelos; somente depois propor configuração dos secrets e deploy.
- Aceite: dois canais passam pelos mesmos gates; terceiros continuam bloqueados; ausência/revogação da conexão Analisa tem mensagem específica; principal permanece independente; fonte e idempotência preservadas; nenhum token em Git/logs/frontend.
- Fora de escopo: novos canais arbitrários, alteração de idioma dos vídeos, migrations, disparos, geração paga, merge e deploy automáticos. A retomada dos bloqueados requer a integração implantada e validação real.
- Rollback: reverter os arquivos alterados; preservar credenciais principais, fontes e artigos. Secret adicional pode ficar sem uso após reversão; não apagar ou reprocessar saídas existentes.

## Como conectar o Analisa

O cliente desktop existente foi localizado em `~/.config/vitale-youtube/oauth-client.json` (0600); seu conteúdo não foi exposto. O novo arquivo será separado do token principal.

```sh
node scripts/youtube-authorize.ts \
  ~/.config/vitale-youtube/oauth-client.json \
  ~/.config/vitale-youtube/oauth-tokens-analisa-production.json \
  UC7dXUd7jwDpCkj709LWfIYg
```

Abrir o URL oficial de autorização gerado pelo script, entrar com a conta proprietária e selecionar **Vitale Analisa**, não Vitale Mobilidade. Conferir o aplicativo e concluir o consentimento do Google. O scope oficial `youtube.force-ssl` autoriza ações mais amplas que leitura; nesta integração são usados GETs para identificar o canal e capturar as legendas, sem editar ou excluir vídeos. O callback verifica o ID escolhido por `channels.list(mine=true)` antes de gravar credenciais; uma escolha incorreta é rejeitada sem persistência. Arquivo exclusivo 0600 e callback loopback com validade de 10 minutos.

Depois do consentimento, validar somente a captura, sem modelos, artigos, alertas ou escrita no banco:

```sh
node scripts/youtube-capture.ts \
  ~/.config/vitale-youtube/oauth-tokens-analisa-production.json \
  1zLFLbWuNkE \
  ~/.config/vitale-youtube/captures-analisa-production
```

Resultado esperado: fonte original VTT, ID do Analisa conferido e metadados da captura. Não confundir autorização salva com legenda capturada: a permissão efetiva e a disponibilidade das legendas dependem do piloto real.

## Ativação posterior no projeto ativo

Somente após consentimento e piloto, preparar o secret **`YOUTUBE_ANALISA_REFRESH_TOKEN`** a partir do arquivo privado, sem colar seu valor na conversa, no frontend ou em arquivos versionados. O cliente padrão é o atual `YOUTUBE_CLIENT_ID`/`YOUTUBE_CLIENT_SECRET`; caso o cliente do novo consentimento seja diferente, configurar também `YOUTUBE_ANALISA_CLIENT_ID`/`YOUTUBE_ANALISA_CLIENT_SECRET`. Conferir identidade do cliente com segurança antes do release. **Nunca substituir `YOUTUBE_REFRESH_TOKEN`** pelo grant do Analisa.

Implantar o backend `editorial-admin` e seus módulos compartilhados junto do frontend após autorização específica. Não precisa de migration. O parser de descrição do podcast reconhece os dois canais; a descoberta de metadados públicos/não listados continua usando a conexão principal. Vídeos privados de outro canal não são prometidos por esse fluxo.

Retomar os seis IDs bloqueados somente após a integração validada, pelas ações existentes do Admin. A reserva exclusiva e a consulta de artigos existentes permanecem intactas. Não zerar inventário, apagar fontes, reprocessar artigos publicados ou iniciar geração paga como parte do consentimento.

## Revisão pós-implementação local

| Perspectiva | Status | Evidência ou justificativa |
| --- | --- | --- |
| Produto e Estratégia | Pass | Dois canais explícitos; identidade por vídeo e reservas preservadas. |
| CTO e Arquitetura | Pass | Captura, retomada, reescrita e publicação usam a mesma política; provider com caches separados. |
| IA e Agent Engineering | Pass | VTT original e evidência literal permanecem obrigatórios; testes sem modelo ou fallback de fonte. |
| Segurança | Pass | Grant separado, identidade do Analisa confirmada antes de salvar em 0600; consentimento real concluído e canal principal verificado novamente. Terceiros continuam bloqueados. |
| UX/UI | Pass | Causa segura da última falha é exibida no Admin; restrição histórica é descrita como última tentativa. |
| CX e Operação | Pass | Consentimento e captura reais exercitados; seis vídeos com legenda disponível e autorização principal preservada. |
| Growth e CRO | Pass | Sem alteração de conteúdo, writer, SEO ou destinos afiliados. |
| PMO e QA | Pass | Testes e gate local aprovados; consentimento, captura piloto e verificação dos seis vídeos concluídos. Release e retomada aguardam autorização específica. |

Validações finais: 146 testes direcionados passaram, incluindo captura, OAuth, servidor real em VM offline, recuperação do Admin e fila editorial. Lint dos adaptadores/scripts, typecheck estrito dos scripts e `git diff --check` passaram. `pnpm validate` passou com typecheck, 71 testes de regressão e build client/SSR. A primeira execução encontrou dependências ausentes no conjunto antigo reutilizado; resolvido com dependências locais completas, sem mudar manifestos ou locks. Avisos de depreciação TanStack e configuração de paths são preexistentes. A alteração posterior apenas na explicação da falha histórica foi coberta pela verificação direcionada final.

## Autorização e piloto reais — 29/12/2026

O responsável concluiu o consentimento no Google e informou “pronto”. Callback confirmou `youtube_authorization_saved`, com `channel_id=UC7dXUd7jwDpCkj709LWfIYg`, refresh token presente e arquivo privado 0600 às 15:44:39 UTC. Nenhum valor de credencial foi exposto. O cliente OAuth coincide com o cliente da autorização principal salva.

Captura real do vídeo `1zLFLbWuNkE`: fonte `youtube_captions`, idioma da legenda `pt`, track ASR, 733 cues e 13.883 caracteres. VTT e JSON privados salvos em `~/.config/vitale-youtube/captures-analisa-production/`. O campo “Idioma do vídeo” não foi alterado.

Preflight real às 15:45:48 UTC: a conexão principal renovou seu access token e confirmou o próprio canal por `mine=true`; com esse grant foi possível identificar os seis vídeos do lote como pertencentes ao Analisa. Com o grant separado do Analisa, os seis retornaram uma legenda portuguesa disponível (`serving`, não draft): `1mn_7TBDrtk`, `1zLFLbWuNkE`, `a_cbO0o5rKU`, `aJ1PvpiBA7k`, `iEFutPpCago`, `kMtdljuk4lE`. Recibo em `~/.config/vitale-youtube/analisa-preflight-2026-12-29.json`. As cinco legendas restantes não foram baixadas neste preflight.

Consulta SELECT ao Supabase integrado confirmou os seis ainda em `needs_review`, sem captura, transcrição, artigo ou retry agendado. Não houve geração, escrita no banco ou envio de alertas. Conexão Google liberada é diferente de ativação da integração em produção.

Material de configuração preparado fora do checkout, em `~/.config/vitale-youtube/analisa-backend-secrets.env` (0600), somente com os três secrets `YOUTUBE_ANALISA_*`. Nenhum secret principal foi substituído. Esse arquivo não deve ser versionado nem enviado à conversa ou ao agente Lovable.

## Proposta concreta de release — ainda não executada

- Ação: integrar a correção revisada, configurar os três secrets Analisa por canal seguro e implantar `editorial-admin`/módulos compartilhados e frontend no mesmo projeto Lovable; depois retomar exclusivamente os seis IDs pelo fluxo existente, um por vez, com deduplicação e gates de QA/publicação atuais.
- Motivo: o Google já permite a captura, mas o backend produtivo ainda tem a restrição de canal único.
- Impacto: artigos futuros dos dois canais podem ser processados; os seis bloqueados passam pelo writer, capa e QA e só são publicados se aprovados. Credenciais principais, artigos publicados e políticas de fonte permanecem preservados.
- Risco: médio, por envolver integração produtiva e publicação editorial automática. Mitigação: tokens separados, IDs fixos, reservas existentes, primeiro artigo verificado antes de continuar o lote e interrupção sem replay em caso de resultado incerto.
- Custo externo: baixo para implantação via ambiente Lovable integrado; variável/moderado para geração de seis textos, capas e QA, conforme modelos e revisões necessários. Não confundir créditos de construção com uso da IA editorial. Nenhuma geração paga realizada até aqui.
- Testes já feitos: 146 testes direcionados, lint dos adaptadores/scripts, typecheck estrito dos scripts, `pnpm validate` (typecheck, 71 regressões, client/SSR build), diff check, autorização e captura reais, fonte e permissões dos seis vídeos conferidas.
- Rollback: reverter o commit de código e reimplantar a versão anterior; pausar a retomada dos seis sem apagar fontes ou artigos. Preservar capturas e saídas concluídas para conciliação; nenhuma tentativa paga incerta deve ser repetida. Secret adicional pode permanecer inativo após reversão.

Estado: preparação e autorização Google concluídas. Não houve merge, deploy ou geração paga. Liberação produtiva e retomada do lote aguardam autorização explícita nos termos de `docs/EXECUTION_GUARDRAILS.md` do checkout de referência.

## Autorização do release e vídeos sem Bike no catálogo

O responsável autorizou nesta thread: “pode publicar e fazer” e acrescentou que vídeos sem Bike na lista também precisam ser publicados. A autorização cobre o merge da PR191, configuração segura Analisa, deploy do backend/frontend e retomada dos seis vídeos com geração editorial e publicação após QA.

A associação é opcional no contrato atual: `generateInto` aceita lista vazia e grava `primary_bike_id=null`; sem correspondência real no catálogo, a detecção pode retornar zero Bikes; `radarPlanIssue` não exige Radar quando não há ofertas associadas. A capa sem referência de produto usa o assunto editorial, sem inventar um modelo. Os testes de publicação para ambos os canais já usam artigo sem Bike associada e mantêm os gates factuais. Vídeos sem entidade do catálogo devem conservar o assunto da transcrição e publicar sem vínculo comercial inventado; não criar uma Bike nem bloquear por essa ausência.

Checks remotos da PR191 antes do release: Vercel e Netlify preview aprovados; nenhum preview promovido. Rollback permanece `dd8660fb7879cbd67aa5c99a1e62841495ae7e05`, preservando todas as fontes e artigos. Estado desta atualização: release autorizado, execução em andamento.

## Recibo de ativação

PR191 integrada em main (fd9d867e). Captura foi ativada com OAuth separado do Analisa e validação do canal. Backend implantado em 29/12 15:51:20 UTC; interface publicada pelo fluxo nativo do Lovable. Credenciais do principal preservadas. As 12 fontes da série confirmam channelId Analisa e igualdade entre transcrição persistida e captura. O estado final de publicação consta em EDITORIAL_BATCH_OPERATIONS_2026-12-30.md.
