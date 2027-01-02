# Origem das jornadas de /links

## Revisão prévia

Classificação estrutural. A origem fixa do painel Campanhas confunde Instagram com qualquer acesso a /links. A mudança envolve o coletor, o relatório administrativo, o Supabase integrado e a origem usada pelos cadastros que já leem a atribuição do Quiz.

| Perspectiva | Impacto, risco, dependência e decisão |
| --- | --- |
| Produto | A mesma página atende às duas bios. Mostrar canal sem evidência geraria decisões de aquisição erradas. Usar as origens observáveis e uma opção sem identificação. |
| CTO | Preservar SSR e o pipeline existente. Uma entrada social com URL ausente ou incorretamente marcada requer normalização antes da renderização. Restringir eventual redirecionamento temporário a /links e usar SQL aditivo compatível com clientes anteriores. |
| IA | N/A. Nenhuma inferência por modelo ou agente. |
| Segurança | Origem fechada e capturada na entrada. Depende de validação no cliente, Edge e SQL, permissões service_role/admin e opt-out existente. Rejeitar hosts semelhantes e manter o referenciador bruto fora da telemetria. |
| UX/UI | Dar filtro por origem e rotular visualizações agregadas como gerais. Manter o layout público e os destinos da bio. |
| CX | O cadastro continua recorrendo à atribuição existente. Usar uma entrada diferente em cada perfil e evitar recategorizar contatos antigos sem evidência. |
| Growth | Um referenciador TikTok ou Instagram reconhecido corrige a reutilização de uma URL marcada para o outro canal. Sem referenciador, usar a etiqueta explícita. Entradas sem sinal ficam sem atribuição de canal. |
| PMO/QA | Validar origem de ponta a ponta, consentimento, isolamento, filtro e histórico em testes locais. Release condicionado à aplicação autorizada do SQL, implantação das Edges e publicação web nessa ordem. |

O referenciador pode ser omitido pelo aplicativo. Para limitar o risco de usar o mesmo parâmetro nos dois perfis, publicar um link com UTM por canal. Um link marcado compartilhado fora da rede sem referenciador ainda representa a etiqueta do link. As conversões do funil são eventos anônimos, e a mudança não cria vínculo entre uma jornada e um contato.

Escopo aprovado para implementação local. Registrar apenas a origem da entrada na jornada, permitir filtro no relatório e aproveitar a propagação de campanha existente para cadastros. Preservar agregados, idempotência, permissões e retenção. Os eventos históricos ficam sem origem identificada; conciliação de cadastros antigos e alterações nos perfis sociais ficam fora desta etapa. Rollback por frontend e Edges anteriores, mantendo a coluna aditiva e os eventos capturados.

## Links por perfil

- Instagram usa `https://vitalemobilidade.com/links?utm_source=instagram&utm_medium=social&utm_campaign=bio`.
- TikTok usa `https://vitalemobilidade.com/links?utm_source=tiktok&utm_medium=social&utm_campaign=bio`.

O site usa a rede identificada no referenciador HTTPS, quando disponível, e em seguida a UTM explícita. O referenciador bruto não entra no payload. O relatório filtra a coorte de sessões pela origem da entrada, com os eventos seguintes ligados pela mesma chave anônima. O total de visualizações representa todos os acessos à página.

## Revisão pós-implementação local

| Perspectiva | Status | Evidência |
| --- | --- | --- |
| Produto | Pass | Instagram, TikTok e origens não identificadas aparecem no filtro e nos detalhes. |
| CTO | Pass | Smoke HTTP SSR verificou UTMs nas âncoras do Quiz e Radar e o redirecionamento temporário quando o TikTok encaminha o link marcado para Instagram. Deno verificou as duas Edges. |
| IA | N/A | Nenhum componente de IA no fluxo. |
| Segurança | Pass | Allowlist de canais, validação Edge/SQL e casos de domínio parecido. Ensaio conferiu ausência de privilégios públicos nas novas RPCs e no store. |
| UX/UI | Pass | Filtro com rótulo, paginação reinicia ao trocar de origem e visualizações gerais têm legenda. |
| CX | Pass | Teste preserva TikTok no payload do Quiz e limpa a origem antiga em entrada da bio sem marcação. Links por canal documentados. |
| Growth | Pass | PostgreSQL local verificou resultados distintos para Instagram, TikTok e desconhecida e manteve os eventos históricos na contagem geral. |
| PMO/QA | Pass | 48 testes direcionados, `pnpm validate` com 71 regressões, types e build, smoke SSR, Deno check e ensaio SQL isolado. |

A mudança está pronta localmente. Para liberar, conferir o schema de produção e obter snapshot proporcional no projeto Lovable. Em seguida, aplicar o SQL aditivo pelo mecanismo oficial, implantar as duas Edges, publicar o frontend e conferir cada link com jornadas anônimas, sem submeter lead ou abrir afiliado. A publicação depende da autorização desta thread. As duas assinaturas anteriores das RPCs permanecem disponíveis para o rollback. O custo de integração Lovable depende do mecanismo autorizado e não foi consumido nesta etapa.
