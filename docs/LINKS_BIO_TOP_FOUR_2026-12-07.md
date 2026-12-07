# Link da bio: quatro destinos — 7 de dezembro de 2026

## Contexto e classificação

Pedido: limpar `/links`, mantendo os quatro destinos mais clicados da captura enviada pelo responsável. Evidência fornecida: Radar 20 cliques/18 sessões; Quiz 18/17; WhatsApp 12/11; vídeos YouTube 5/5; Instagram 1/1; newsletter, canal YouTube e Spotify 0. Os quatro concentram 55/56 cliques (98,2%); isso não é taxa de conversão nem sessões únicas somadas. Período da captura não informado; a amostra fundamenta a simplificação solicitada, sem prometer ganho.

Classificação conservadora: **estrutural**, por envolver entradas de Radar e Quiz e descrição SEO, embora a execução se limite à apresentação de `/links`. Base: `origin/main` `2197581` do projeto ativo `Vitale-Mobilidade/vitale-mobilidade-parceiro-hub`; o protótipo de referência não é alterado.

## Revisão pré-implementação

| Perspectiva | Impacto | Risco | Dependências | Recomendação |
| --- | --- | --- | --- | --- |
| Produto e Estratégia | Prioriza quatro escolhas observadas | Amostra pequena; perde exposição dos demais canais | Pedido e captura | Prosseguir; sem inferir receita ou resultado futuro |
| CTO e Arquitetura | Remove markup/imports/CSS locais | Quebrar SSR ou destinos | Rota TanStack e helpers atuais | Prosseguir mantendo links reais, SSR e contratos |
| IA e Agent Engineering | Nenhum fluxo de IA alterado | Acionar geração durante QA | Inspeção do diff | Prosseguir sem chamadas pagas ou automações |
| Segurança | Menos links externos; privacidade preservada | Perder proteção de nova aba | Helper externalLinkProps | Prosseguir preservando helper e rodapé de privacidade |
| UX/UI | Quatro cards em ordem Radar, Quiz, WhatsApp, YouTube | Excesso de CTAs persistir via banner | CSS e markup de /links | Prosseguir removendo banner apenas nesta rota; manter foco e áreas de toque |
| CX e Operação | WhatsApp continua no caminho atual | Remover operação ou grupo por engano | /grupodeofertas existente | Prosseguir sem alterar redirect, jobs ou conteúdo do grupo |
| Growth e CRO | Concentra 98,2% dos cliques observados | Perder série histórica ou atribuição | data-bio-choice e medição existentes | Prosseguir preservando IDs, destinos e analytics; remover apenas exposição |
| PMO e QA | Diff pequeno e reversível | Confundir local com publicado | lint, gate validate, smoke SSR | Prosseguir localmente; publicação depende de autorização específica |

## Conflitos e trade-offs

Alcance multicanal favoreceria manter redes/newsletter; simplificação e evidência fornecida favorecem quatro cards. Prevalece o pedido do responsável. Remover o banner Wosi somente de `/links` evita um quinto CTA promocional. Newsletter, redes, campanhas, analytics histórico e banner no restante do site continuam existentes. Marca/início e privacidade são navegação utilitária, não escolhas promocionais da bio. Nenhuma discordância material não mitigada identificada; não houve consulta a agentes independentes.

## Decisão consolidada antes da implementação

- Escopo: quatro cards, em ordem de cliques, com títulos/subtítulos e destinos existentes; remover newsletter, seção social e banner apenas de `/links`; remover CSS sem uso e atualizar descrição da própria página.
- Dependências: base atual do repositório sincronizado com Lovable, reutilização local das dependências instaladas; sem usar Lovable ou dados produtivos.
- Aceite: HTML SSR contém exatamente `radar`, `quiz`, `whatsapp`, `youtube_video` nessa ordem; URLs preservadas; sem newsletter, seção social ou banner promocional; foco/teclado e estilos mobile preservados; validação passa.
- Fora de escopo: alterar Radar/Quiz, rotas, ofertas, schema, RLS, cookies, consentimentos, eventos, painel/histórico, jobs, integrações, campanhas ou publicar.
- Rollback: restaurar apenas `src/routes/links.tsx` e `src/routes/-links.css` da base `2197581`; em release posterior, reverter o commit frontend e republicar a versão anterior. Não há rollback de dados.
- Custo externo: nenhum; testes locais e ferramentas existentes.

## Revisão pós-implementação

| Perspectiva | Status | Evidência ou justificativa |
| --- | --- | --- |
| Produto e Estratégia | Pass | Quatro escolhas solicitadas em ordem de cliques; a captura não foi tratada como previsão de conversão |
| CTO e Arquitetura | Pass | HTML SSR real via HTTP local contém quatro anchors e os destinos exatos; typecheck e build aprovados |
| IA e Agent Engineering | N/A | Nenhum prompt, modelo, automação ou contrato de IA modificado ou acionado |
| Segurança | Pass | Helper externo, noreferrer/noopener e link Privacidade preservados; nenhuma alteração de dados ou secrets |
| UX/UI | Pass | Inspeção visual desktop/390/320 px; sem overflow horizontal nos dois mobiles; cards de pelo menos 96 px; Tab passa Radar → Quiz → WhatsApp → YouTube com foco visível |
| CX e Operação | Pass | Destino /grupodeofertas e reloadDocument mantidos; nenhum código operacional alterado |
| Growth e CRO | Pass | IDs e URLs mantidos; 11 testes existentes de links-journey e links-campaign passam; histórico e backend intactos; noindex/canonical preservados no HTML |
| PMO e QA | Pass | ESLint do arquivo, formatação, diff-check, pnpm validate e smoke SSR concluídos; rollback limitado aos dois arquivos frontend |

### Fechamento

- Alterado e validado: `src/routes/links.tsx`, `src/routes/-links.css`. Este documento registra revisão, decisão e evidências.
- Validação: ESLint direcionado; Prettier; 11 testes em dois arquivos de medição; `pnpm validate` (typecheck, regressões de rotas/Quiz/Radar e build); HTTP SSR; inspeção visual desktop e mobile; teclado.
- O primeiro reaproveitamento de dependências locais apontou para uma instalação incompleta e falhou por módulos ausentes. O link local foi corrigido para a instalação completa já existente; lint, testes e o gate completo passaram em seguida. Nenhuma dependência, lockfile ou configuração do produto foi alterada para contornar falhas.
- Build emite avisos já existentes de depreciação inputValidator e bundling; não impede a conclusão do gate. Logs locais: `/private/tmp/vitale-links-top-four-validate.log`; HTML SSR: `/private/tmp/vitale-links-top-four-ssr.html`.
- Herdados e preservados pelo diff: Radar, Quiz, WhatsApp, Supabase, newsletter, campanhas e analytics. Não houve disparo, clique externo real ou alteração de produção durante QA.
- Risco residual: amostra de período desconhecido; a nova ordem pode mudar comportamento, a ser acompanhado na medição existente após eventual publicação. Risco técnico baixo e reversível.
- Estado: **GO local / GO condicionado para release**, aguardando autorização explícita de publicação no mesmo projeto Lovable. Nenhum merge em main, push, crédito Lovable ou publicação executado.
