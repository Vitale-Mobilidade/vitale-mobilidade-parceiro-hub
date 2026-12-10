# Senha temporária para primeiro acesso — 10/12/2026

Classificação: estrutural (autenticação, Supabase e contrato de primeiro acesso). Pedido atual: reutilizar a conta convidada e sua cortesia, permitir que o responsável compartilhe uma senha temporária pelo WhatsApp e exigir senha definitiva com regras visíveis/validadas. Nenhum novo e-mail ou envio de WhatsApp está autorizado. Preparação local; produção e emissão real somente depois do gate e autorização específica.

## Revisão prévia

| Perspectiva | Impacto | Risco | Dependência/recomendação |
|---|---|---|---|
| Produto | Segundo caminho de acesso na mesma conta | Criar duplicata ou nova cortesia | Uma identidade e benefício existentes; prosseguir |
| CTO | Auth oficial mantém as senhas; estado privado controla primeiro acesso | Bypass do frontend, concorrência ou falha entre Auth e banco | Gate no banco, estados transacionais e mudança via API oficial; prosseguir condicionado ao ensaio SQL |
| IA | Sem modelos, prompts ou geração | N/A | Não se aplica |
| Segurança | Senha de alta entropia entregue somente ao responsável | Reuso, vazamento, acesso privilegiado, confirmação fictícia de identidade | Apenas conta convidada sem ingresso, senha ou sessões; não permitir Admin; digest privado, sem senha em logs/Git; manter prova de identidade separada; prosseguir condicionado |
| UX/UI | Troca obrigatória e validação acessível | Entrar sem trocar; senha incompatível | Exibir 12–128 caracteres e confirmação, validar também servidor; manter falha na tela; prosseguir |
| CX | WhatsApp enviado pelo responsável; acesso por e-mail preservado | Acumular envios/tentativas ou presumir entrega | Não enviar nenhuma mensagem; não reemitir operação incerta; prosseguir |
| Growth | Ativação sem alterar monetização | Duplicar inscrições ou cobrança | Cortesia e newsletter preservadas; prosseguir |
| PMO/QA | Preparar patch revisável | Aplicar credencial antes do código/SQL | Unitários, concorrência SQL, smoke mobile e pnpm validate; publicação/SQL/credencial separados; prosseguir condicionado |

## Decisão consolidada

Não usar apenas redirecionamento ou metadado controlado pelo navegador. Criar estado privado mínimo do primeiro acesso, ligado ao Auth existente: emissão em andamento, troca pendente, troca em andamento, concluído ou incerto. Enquanto não concluído, bloquear os RPCs autenticados da comunidade, anúncios, identidade, favoritos e indicações, além do acesso privado à mídia. Billing e envio de códigos de identidade verificam a mesma sessão no backend. Sessões anteriores à troca continuam bloqueadas por seu identificador e data, mesmo enquanto o JWT não expira. A confirmação de envio do convite anterior não comprova definição de senha: nenhum novo envio será feito.

Emissão operacional server-side e restrita ao Admin ativo: conferir ID/endereço exatos e exigir conta convidada sem senha/login/adesão ou papel administrativo. Reservar um requestId, gerar uma credencial de recuperação com `auth.admin.generateLink(type=recovery)` sem enviar e-mail e gerar uma senha temporária independente com `randomBytes(32)` (256 bits, 43 caracteres base64url). O banco guarda somente dois digests privados: o da senha temporária aleatória e o da credencial de recuperação à qual ela está vinculada. Não guardar segredo em claro nem derivar a senha da OTP numérica. A resolução server-side exige correspondência desses dois digests e do endereço exato, e só então utiliza `verifyOtp` para abrir a sessão no mesmo Auth. O código do convite não é extraído, consumido, reemitido nem substituído durante a preparação.

As alternativas são para o primeiro acesso: o convite original enquanto válido ou a credencial temporária enquanto a recuperação vinculada estiver válida. Cada token é de uso único e tem a expiração definida pelo Auth. Depois que uma alternativa for usada e a senha definitiva for salva, tokens anteriores deixam de servir como acesso; isso não representa outro cadastro. A recuperação por e-mail existente continua disponível, sem nenhum envio automático nesta tarefa. As provas separadas em `member_identity_verifications`, os consentimentos e o ingresso são preservados. Testes locais usam somente sessões e provedores sintéticos; o comportamento do provedor será conferido no único provisionamento autorizado depois do release, sem mensagens de teste.

Base consultada: [geração administrativa de links sem transporte](https://supabase.com/docs/reference/javascript/auth-admin-generatelink), [implementação de geração do Auth](https://github.com/supabase/auth/blob/master/internal/api/mail.go) e [atualização de senha/revogação no Auth](https://github.com/supabase/auth/blob/master/internal/models/user.go). Não confundir o token de recuperação derivado de OTP com segredo aleatório de alta entropia: a senha temporária apresentada ao responsável é independente.
A troca definitiva é autenticada, serializada por usuário, valida 12–128 caracteres e confirmação no servidor, rejeita a própria senha temporária, usa o Auth oficial e só libera o gate após sucesso. Resultado incerto permanece bloqueado para conciliação, sem replay automático. Senha provisória aparece somente no retorno privado de emissão e não será gerada antes da liberação do fluxo. Nenhuma rota pública nova indexável, novo plano, e-mail, WhatsApp, cobrança ou benefício.

Aceite: impossibilidade de ingressar/anunciar chamando diretamente os RPCs enquanto pendente; duas trocas concorrentes não atualizam Auth duas vezes; erro de Auth não libera acesso; reuso da temporária é recusado; regras e confirmação funcionam no mobile; conta normal e recuperação de senha preservadas. SQL ficará em `docs/sql/member-temporary-access`, fora dos ledgers de migrations aplicadas.

Rollback: suspender emissão, preservar tabela/estados e os gates de contas pendentes até concluírem recuperação; não retirar o gate enquanto houver emissão/troca pendente/incerta. Reverter UI somente após conciliar essas contas. Sem apagar usuários/benefícios ou restaurar todo o banco. Antes de produção: backup das definições substituídas e prova sintética de restauração. Custo local nenhum; eventual implantação exclusiva do ambiente Lovable e emissão serão propostas ao responsável depois dos testes.


## Ordem de liberação e operação única

1. Revisar diff e guardar definições/grants das oito funções envolvidas; conferir estado atual da única conta e da cortesia sem expor dados/credenciais no relatório.
2. Aplicar somente `docs/sql/member-temporary-access/forward.sql` pelo fluxo oficial do projeto integrado, registrar a migration e conferir grants/RLS. Nenhum usuário é alterado por esse SQL.
3. Publicar o app e a Edge Function `member-identity-code` desta revisão. SQL precede o app; nunca emitir uma credencial antes do código estar operacional.
4. Executar uma vez `issueMemberTemporaryPassword` no backend, com o Admin ativo, a conta existente, endereço exato e requestId único. Retornar somente a senha temporária e o link de login ao responsável. Não enviar e-mail ou WhatsApp. Não salvar o segredo em arquivo/log/Git. Se a resposta for perdida ou o estado ficar incerto, conciliar antes de outra tentativa; não reemitir automaticamente.
5. Conferir uma única emissão, a mesma conta/cortesia, os digests, estado e ausência de novos envios. Não testar o login com a credencial real: o primeiro uso pertence ao destinatário. A prova de primeiro acesso é local/sintética até ele usar o fluxo.

Retorno operacional incerto requer conciliação com o Auth. Erro definitivo de força/reuso de senha devolve o estado a pendente e mantém o formulário editável. Se não for possível provar que houve ou não troca, preservar `uncertain`. Não disponibilizar rotas administrativas genéricas de emissão ou reemissão no browser.

## Revisão posterior

| Perspectiva | Status | Evidência |
|---|---|---|
| Produto | Pass local | Duas alternativas para primeiro acesso na mesma conta; nenhuma emissão ou cortesia nova em produção |
| CTO | Pass local | Mesmo Auth/store; oito entradas privadas protegidas, incluindo Storage com OID preservado; backend de billing/identidade verifica sessão; backup/restauração sintética passou |
| IA | N/A | Nenhum agente/modelo editorial ou custo de geração |
| Segurança | Pass local | Segredo temporário independente de 256 bits; apenas digests privados; grants/RLS fechados; emissão restrita a novo convidado sem papel Admin; troca com claim atômico e bloqueio de JWT/sessões anteriores |
| UX/UI | Pass local | Login temporário e callback de e-mail chegam à tela obrigatória; 12–128 e confirmação visíveis/validados; reuso recusado; erros corrigíveis permanecem editáveis; mobile 390px sem overflow |
| CX | Pass local | Sem transportes de e-mail/WhatsApp; sem reemissão automática; erro incerto exige conciliação; estado real da conta existente conferido por leitura |
| Growth | Pass local | Não altera assinatura, consentimentos, cobrança, cortesia, SEO, Radar ou links afiliados |
| PMO/QA | Pass local | 74 testes direcionados, PostgreSQL isolado/concorrência, UI bloqueando rede externa, lint direcionado e pnpm validate aprovados |

Validações finais:

- `pnpm test` dirigido: 4 arquivos, 74 testes aprovados. Inclui regras de senha, autenticação, payload forjado, proteção de status, claim, resultado incerto, emissão única sem e-mail, resolução de credencial e força de senha rejeitada definitivamente.
- `python3 tests/member-temporary-access-db.py`: backup/restauração de banco sintético antes da aplicação, grants, bloqueios diretos/Storage, conta normal/anon, idempotência, reuso, duas claims concorrentes, estados incertos, sessão antiga e gate de rollback aprovados.
- `tests/member-temporary-password-ui.mjs`: formulário normal → credencial temporária → troca obrigatória; callback de e-mail → mesma tela; tamanho, confirmação, reuso, edição, logout e mobile aprovados; nenhuma chamada externa real. Captura sintética: `artifacts/member-temporary-password/mobile.png`.
- Lint direcionado limpo; `pnpm validate` final com `pnpm_config_verify_deps_before_run=false`: typecheck, 71 regressões e build SSR aprovados. Essa configuração impede reinstalação automática de dependências pelo pnpm 11; não altera os testes. Nenhuma mudança de dependência/lockfile incluída.
- `git diff --check` aprovado. Logs locais `/tmp/vitale-temporary-password-{unit,db,ui,validate,lint}.log`.

Trade-offs e limites: o estado privado adicional é necessário para que a troca seja obrigatória no servidor, e não só na interface. A credencial é de uso único e expira com o token Auth correspondente; o convite anterior também conserva sua própria validade, que não é renovada por esta task. Troca concluída invalida tokens anteriores por segurança. Não prometer dois logins permanentes nem testar/consumir a credencial do titular. Se o titular já usar o convite antes da emissão, o preflight recusará emitir e a operação deverá ser conciliada, sem modificar sua senha.

Confirmação produtiva final somente leitura: uma conta, uma cortesia; ainda sem senha, login ou recuperação gerada; novo schema não aplicado. Nenhum novo e-mail, WhatsApp, senha real, push, merge, migration ou deploy nesta implementação. Estado **pronto localmente / GO condicionado** à aprovação específica de publicação, SQL oficial e emissão única, conforme `AGENTS.md` e `docs/EXECUTION_GUARDRAILS.md`. A aprovação deve abranger esse escopo concreto; não precisa reenviar o convite.


## Ajuste de integração autorizado — referências existentes

A regra do ambiente Lovable impede que novas tabelas operacionais criem FK direta para `auth.users`. Sem alteração produtiva prévia, as duas referências de `member_temporary_access` foram ajustadas para as entidades já existentes: `user_id → member_profiles(user_id)` e `created_by → editorial_admin_memberships(user_id)`. Ambas as chaves primárias foram confirmadas por leitura. A emissão agora exige perfil provisionado existente, sem adesão ou suspensão, além de continuar exigindo Admin ativo e Auth convidado sem senha/login. A conta desta operação já tem esse perfil. Não criar perfil, aceite, usuário ou consentimento para contornar a regra.

Reavaliação: CTO, Segurança, CX e PMO **Pass** condicionado à repetição do ensaio SQL; Produto, UX e Growth sem mudança; IA N/A. O ajuste respeita a autorização de aplicar/publicar e reduz a dependência direta do schema gerenciado. Não amplia permissões, benefícios, destinatários ou efeitos externos. SQL oficial e publicação continuam na mesma ordem; não há razão para solicitar nova aprovação. O primeiro turno de integração não alterou produção nem emitiu credencial; custo terminal informado pelo conector: 0,9 crédito. Um caractere de suporte a nomes de preview em `previewAuthStorage.ts` foi gerado pelo ambiente em `3f55309`; preservado, sem mudança do hosting ativo.

Revalidação do ajuste: ensaio PostgreSQL completo e `pnpm validate` (71 regressões, typecheck/build) aprovados; `git diff --check` limpo. OID produtivo de `member_media_access(text,text)` antes da migration: `73201`; tabela nova ainda ausente. Parecer das perspectivas afetadas: **Pass**. Autorização vigente do responsável: “pode aplicar e publicar essa mudança”.


## Compatibilidade do corpo SQL legado

A primeira aplicação oficial foi revertida integralmente por sintaxe no wrapper da mídia: o corpo real termina com ponto e vírgula seguido de quebra de linha; `btrim` sem conjunto explícito só remove espaços. Nenhuma tabela, RPC, alteração de ACL ou ledger permaneceu aplicada; OID 73201 e definições anteriores preservados, sem Edge/publicação/emissão. O forward agora remove somente o sufixo de ponto e vírgula/espaços em branco com `regexp_replace(source,'[;[:space:]]+$','','g')`. O teste passa a reproduzir exatamente um corpo SQL com quebra de linha após o terminador, além de validar a mesma política de Storage por OID. Não altera a consulta de mídia nem seu resultado.

Revisão CTO/Segurança/PMO/CX: prosseguir após ensaio local do caso real; Produto/UX/Growth sem mudança, IA N/A. A correção permanece no escopo de compatibilidade da publicação autorizada, sem contornar a ferramenta oficial. Custo terminal do segundo turno de integração: 2,7 créditos (3,6 acumulados com o primeiro); não somar as estimativas parciais contidas na resposta ao valor terminal.

O ensaio com o terminador legado `;\n` passou, incluindo a chamada real da política de Storage e o OID original. Rollback produtivo do erro confirmado independentemente por leitura: tabela ausente, zero wrappers novos, OID 73201 intacto. Apenas SQL/teste/documentação alterados; código do app/Edge continua sendo a revisão já validada com `pnpm validate`. Parecer final das perspectivas afetadas: **Pass**.
