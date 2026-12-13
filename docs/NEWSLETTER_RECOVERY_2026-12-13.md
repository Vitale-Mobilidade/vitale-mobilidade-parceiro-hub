# Newsletter #26 — recuperação e alerta prematuro

Pedido: corrigir erros recorrentes e reagendar a edição de 14/12. Inspeção somente leitura no projeto Lovable ativo em 13/12: primeira preparação às 06h30 São Paulo rejeitada por repetição de ângulos/abertura; segunda preparação às 07h05 aprovada, com checkpoint da anterior. Draft 4967428a-3c32-4106-b109-3cd9d1c30ab3, revisão 2, agent, sem hold; preparação sem erro ou retry pendente. Automação enabled=true e cron vitale-newsletter ativo a cada cinco minutos. Nenhuma campanha de 14/12 formada. O e-mail da primeira falha não representa o estado atual.

## Revisão prévia e decisão

Classificação estrutural: observabilidade da integração editorial e dispatcher. Escopo limitado a alertas prematuros e escrita indevida de contenção de lease. A recuperação e o checkpoint de 11/12 funcionaram nesta edição; não regenerar nem alterar aprovação, destinatários ou calendário já corretos.

| Perspectiva | Impacto | Risco | Dependência | Recomendação |
| --- | --- | --- | --- | --- |
| Produto | Estado comunicado corresponde à necessidade de intervenção | Esconder falha definitiva | Alertar após orçamento esgotado | Prosseguir condicionado ao teste terminal |
| CTO | Não escrever erro de contenção sem lease | Suprimir erro real | Retorno 409 só para busy sem token | Prosseguir |
| IA | Reprovação recuperável permanece na auditoria | Liberar conteúdo rejeitado | Aprovação e dois usos preservados | Prosseguir sem alterar writer |
| Segurança | Evitar escrita sem propriedade do lease | Perder diagnóstico operacional | Erros financeiros/infra continuam alertando | Prosseguir |
| UX/UI | E-mail pede ação quando necessária | Estado antigo confundir operador | Agenda calculada pelo helper real | Prosseguir |
| CX/Operação | Recuperação automática precede escalonamento editorial | Falha terminal silenciosa | Testar falha dupla, janela e sucesso | Prosseguir condicionado |
| Growth/CRO | Preservar edição inédita aprovada e horário | Regeração repetir fontes | Não alterar seleção/conteúdo/ofertas | Prosseguir |
| PMO/QA | Patch mínimo revisável | Confundir código local com produção | Testes dirigidos, validate e publicação autorizada separada | Prosseguir localmente |

Trade-off: a primeira rejeição editorial deixa de gerar e-mail quando há retry persistido; auditoria, feedback e checkpoint continuam disponíveis. Falha terminal e bloqueios financeiros/infra continuam alertando. Não prometer que todo conteúdo será aprovado. Decisão: implementar apenas esse ajuste, provar recuperação/terminal/concorrência, conferir agenda sem criar automação duplicada. Rollback: reverter os arquivos do patch para 4a279098; nenhuma mudança de schema, writer, banco ou dados produtivos necessária. Não é necessária restauração de banco para este patch de notificação sem transformação de dados. Publicação/merge exigem autorização específica segundo EXECUTION_GUARDRAILS; o pedido atual já autoriza a agenda da edição, que está correta sem escrita.

Critérios: primeira reprovação recuperável sem e-mail; segunda falha com alerta; 402/429 e fonte indisponível ainda visíveis; busy não apaga erro existente nem pausa worker; edição #26 status scheduled pelo helper real; testes proporcionais e pnpm validate.

## Resultado e revisão posterior

Implementado: classificação editorial compartilhada com o agrupamento dos alertas; adiamento de e-mail apenas quando há retry editorial persistido; retorno 409 sem escrita quando o tick não obteve lease; limpeza condicional do marcador legado newsletter_busy pelo próximo proprietário do lease, comparando o código antes da atualização. Nenhuma limpeza de falha real, alteração de habilitação, pausa, conteúdo, público ou horário. Essa limpeza de um campo diagnóstico usa o próprio lease/CAS; não transforma dados editoriais nem altera o writer.

Replay somente leitura da edição real: schema, política editorial, imagens, foco Bike e renderer aprovados; cinco fontes distintas, inéditas entre 115 fontes históricas resolvidas. Helper newsletterSchedule retorna scheduled em 13/12 e imediatamente antes de 14/12 06h30 São Paulo; retorna in_window às 06h30. Preparação já aprovada automaticamente às 07h05 de 13/12, revisão 2 agent. approved_revision nulo é normal nesse modo: o contrato permite agent revisado, sem exigir aprovação humana adicional. Não usar UPDATE de aprovação para simular liberação. Cron ativo e nenhuma campanha duplicada. Ofertas serão relidas e validadas pelo dispatcher antes do envio, como já previsto; o replay não prova disponibilidade futura nem entrega.

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto e Estratégia | Pass | Edição recuperada preservada; escalonamento terminal permanece |
| CTO e Arquitetura | Pass | Teste de busy sem lease não escreve; limpeza do busy antigo somente sob lease e comparação do código |
| IA e Agent Engineering | Pass | Checkpoint/feedback preservados e recuperação real observada; nenhum limite ou revisor alterado |
| Segurança | Pass | Sem secrets/contatos nos artefatos; 402/429 continuam alertando, sem compras ou novos acessos |
| UX/UI | Pass | Agenda do draft real confirmada pelo helper; sem alteração visual |
| CX e Operação | Pass | Testes de primeira falha, recuperação, esgotamento e janela final; falha operacional continua visível |
| Growth e CRO | Pass | Cinco fontes inéditas, conteúdo e links existentes preservados; revalidação de oferta permanece |
| PMO e QA | Pass para corretivo local | 54 testes dirigidos, replay adicional, ESLint, TypeScript e gate validate; produção aguarda autorização |

Estado: agenda da edição #26 confirmada para 14/12/2026 06h30 America/Sao_Paulo. Não houve reagendamento artificial, geração paga, envio de e-mail, escrita produtiva nem nova automação. Correção de alertas preparada localmente; não publicada. Snapshot editorial e evidências em artifacts/newsletter-2026-12-13-{snapshot,validation}.json e prévia HTML local. Rollback do corretivo: reverter seu commit e republicar a base 4a279098; o marcador transitório removido não deve ser restaurado como erro real. A audiência e os recibos permanecem intactos.
