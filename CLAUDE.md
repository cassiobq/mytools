# Instruções para o Claude neste repositório (cassiobq/mytools)

Projetos: `crm/` (micro CRM de prospecção — PWA Next.js + Supabase + Vercel), `ficha-empresa/`
(ficha de empresa por busca web + Receita), `finan/` (não mexer sem pedido).

## Branch

Casa do código: **`main`** (dez/2026, migração em andamento). A `main` recebeu todo o trabalho da branch
`ccr-e4cdcbe4-x9r4lu`, que **continua sendo a fonte da produção** até o usuário dizer que a `main` está pronta.
- Toda sessão nova começa da `main`: `git fetch origin main && git checkout -B <sua-branch> origin/main`.
  Ao fim de cada etapa aprovada, junte na `main` (fast-forward) **e** na `ccr-e4cdcbe4-x9r4lu`, para as duas não se separarem.
- **Não apague a `ccr-e4cdcbe4-x9r4lu`** (pedido do usuário). As branches antigas (`claude/youthful-thompson-048mjl`,
  `ccr-1150bdfb-bm1hz9`, `visual-ios`) já estão contidas na `main` e serão apagadas só no fim da migração.
- `crm/vercel.json` e `ficha-empresa/vercel.json` têm `git.deploymentEnabled.main = false`: um envio à `main` **não**
  publica sozinho. Deploy de produção continua manual (ver Deploy), com `ref: "ccr-e4cdcbe4-x9r4lu"` até a virada.
  Na virada: tirar essa trava e passar a publicar da `main`.

## Como trabalhar com o usuário (Cássio)

- Fale **português do Brasil**, simples e direto; nada de jargão técnico sem explicar. Ele usa pelo
  **celular** (Android), na maior parte do tempo.
- **Plano antes de construir:** para qualquer mudança de comportamento, mostre o plano e espere o "ok".
  Quando ele pedir só para planejar, **não modifique nada**.
- **Uma pergunta por vez** quando precisar de decisão; sempre com a sua recomendação.
- **Pare ao fim de cada etapa** do PRD e mostre o que foi feito e testado antes de seguir.
- Pense no **uso real em campo**: poucos toques, letras grandes, nada que atrase uma visita.
- Ao terminar: diga o que rodou e passou, o que **não** foi testado e o que falta ele fazer.
- O CRM é um **termômetro do processo de vendas e do mercado** e organiza a agenda. Ele **não diz ao
  vendedor o que fazer** (sem scripts, sem trilhas de mensagens). Cotações em si ficam no CRM da Valle.

## Regras do CRM que não mudam

- **Regra nº 1:** só mostrar "salvo" depois que o banco confirmou; sem sinal fica "pendente" na fila do
  aparelho e é reenviado sozinho; o id é gerado no cliente (reenvio nunca duplica).
- **Nada é apagado** pela aplicação: arquivar/bandeira/perdido. RLS em todas as tabelas, só o dono.
  Exceção pedida pelo usuário (dez/2026): no `/new`, **excluir negociação** de verdade, com aviso e "EXCLUIR" digitado,
  pela função `excluir_negociacao` (apaga o card e as interações; pessoa e empresa ficam). A API segue sem DELETE direto.
- Funil: Lead (empresa abordada) → MQL (2ª reunião agendada) → SQL (em cotação) → Venda → Associado.
  Lead e MQL em **empresas**; SQL, Venda e Associado em **veículos**. Tudo por eventos em `contatos`.
- Só PAP empresas. A cidade vem da **ação de vendas** ativa (a última criada).
- Dados fictícios de teste têm empresa começando com `_` e são removíveis por `crm/supabase/mock/`.

## Infra e lições aprendidas

- Supabase `oqxzggcmjqgrdfddgjwd` (projeto micro-crm). Ferramentas MCP do Supabase que mudam dados
  (`apply_migration`, `execute_sql` com insert/update/delete) **pedem aprovação do usuário e quase
  sempre expiram**. Para DDL ou deletes: escreva o SQL em `crm/supabase/manual/` (ou `migrations/`),
  mande o link "raw" do GitHub para ele rodar no **SQL Editor**, e depois **confira com uma consulta de
  leitura**. Consultas só de leitura funcionam normalmente.
- Antes de apagar qualquer coisa, consulte e mostre o que será apagado, separando dados reais de teste.
- Deploy do CRM: Vercel projeto `micro-crm` (prj_8izvE3mETDxr7yWbHrVeyFgDnc72, time
  team_YKrCqziCmlH5jPNTIhUnR9lQ), via `create_deployment` com `gitSource` `{type:"github", org:"cassiobq",
  repo:"mytools", ref:<branch>, sha:<commit>}` e `target:"production"`. URL: https://micro-crm-virid.vercel.app
- Edge Functions no Supabase: `relatorio`, `agenda` (deploy com `deploy_edge_function`, arquivos inteiros).
- Edge Function `mcp` (conector do Claude, OAuth do Supabase Auth): deploy com `verify_jwt: false` e TODOS os arquivos de
  `crm/supabase/functions/mcp/` (inclusive `lib/`). A pasta `mcp/lib/` é cópia de `crm/lib/`: depois de mudar a lógica, rode
  `node crm/scripts/copiar-lib-mcp.mjs` (o teste acusa cópia velha). Depois do deploy, baixe com `get_edge_function` e compare.
  Cabeçalhos HTTP (ex.: WWW-Authenticate) só com ASCII: acento faz o cabeçalho sumir.
- Segredos (chave Serper, ANTHROPIC_API_KEY, senha das contas de teste) **nunca** no repositório nem no
  chat: peça pelo formulário seguro (`request_credential`) ou para ele salvar no painel do serviço.
- O service worker (`crm/public/sw.js`) precisa de `VERSAO` nova e da lista `PAGINAS` atualizada quando
  uma tela nova é criada.

## Testes (rode antes de dizer que está pronto)

- `cd crm && npm test` (lógica pura, `TZ=America/Sao_Paulo`).
- Ponta a ponta com Playwright contra o Supabase real (contas teste1/teste2), em `crm/e2e/`:
  `persistencia.cjs`, `telas.cjs`, `relatorio.cjs`. Servir o build com
  `cd crm/out && python3 -m http.server 4400` e passar `CRM_URL`, `SUPABASE_URL`, `SUPABASE_KEY`,
  `TESTE_EMAIL`, `TESTE2_EMAIL`, `TESTE_SENHA`, `PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright`.
  Depois do deploy, rode de novo com `CRM_URL=https://micro-crm-virid.vercel.app`.

## CRM novo (`/new`) — dez/2026

Versão nova, no mesmo site, em `crm/app/new/` (a versão atual em `/` continua intacta; `app/Raiz.js` escolhe a moldura).
Especificação e decisões do usuário: `crm/docs/CRM-new.md` (não reabrir sem motivo).
- Banco: migração `0005_crm_new.sql` (tabelas novas, aditiva: `negociacoes`, `interacoes`, `pessoas`, `empresas`, `diario`,
  `config_new`, `push_inscricoes`, `segredos_internos`; funções `painel_gestor(token,…)` e `importar_legado()`) e
  `0006_agendador_push.sql` (pg_cron 8h30/17h → Edge Function `notificar`) `0007_anotacao_bruta.sql` (transcrição original da anotação) e `0008_excluir_e_duplo_clique.sql` (excluir negociação;
  2º card do mesmo usuário em menos de 1 s é descartado) e `0009_painel_adesao.sql` (origem "visita"; adesão por veículo no painel_gestor). `0010_analise_gestores.sql` (tabela `analises_ia`: última leitura do gestor (IA) do mês atual, lida pelo painel_gestor). Em dez/2026 o `apply_migration` funcionou direto.
- Lógica pura em `crm/lib/novo/` (testes `crm/test/novo.test.mjs`). `lib/novo/cotacao.js` é copiado para a Edge Function
  `cotacao` por `node crm/scripts/copiar-lib-cotacao.mjs` (o teste acusa cópia velha).
- Edge Functions: `cotacao` (lê o link checkout.cotacao.me), `resumo` (Gemini; segredo `GEMINI_API_KEY`, opcional
  `GEMINI_MODELO`; sem ele, tenta em ordem os modelos "lite" e passa ao próximo se um estiver sobrecarregado), `formalizar` (reescreve a anotação ditada em linguagem formal; mesmo segredo; sem ele o app usa
  `lib/novo/formalizar.js`), `notificar` (Web Push, `verify_jwt: false`, chaves VAPID geradas e guardadas em `segredos_internos`).
- Painel (dez/2026): lógica em `lib/novo/dashboard.js` (período: mês ou datas livres; velocímetro mês/semana÷4/dia÷5, funil meta/feito/esperado (meta÷20 × dias úteis concluídos, exato)/projeção,
  conversões alvo×real e fontes do período, "Quadro geral" com a adesão de cada veículo; padrão R$ 400 em `config_new.metas.adesao_padrao`).
  Edge Function `analise` (Gemini): "Leitura do gestor" — lê as negociações e anotações do período, ANÔNIMAS
  (`lib/novo/leitura.js`: Lead N, sem telefone/placa/documento, sem anotação "só para mim"; contas por perfil PF/PJ × canal) e
  escreve um retorno em texto corrido como um gestor, com perfis, diferenças entre canais, tendências e uma sugestão leve
  (só neste quadro o CRM sugere; pedido do usuário). Mês atual: 1×/dia sozinha e gravada em `analises_ia` (gestores leem). "Resumo do período" em texto (`resumoDoPeriodo`) no lugar
  da linha do tempo. O painel dos gestores é o mesmo, com a análise só leitura. Perder com retomada avisa onde o card nasceu,
  pede confirmação acima de 12 meses e não cria uma 2ª retomada aberta da mesma negociação.
- Ponta a ponta: `crm/e2e/novo.cjs` (mesmas variáveis; Node precisa de `NODE_USE_ENV_PROXY=1` e `TZ=America/Sao_Paulo` neste ambiente).
- O funil antigo (Lead → MQL → SQL…) vale só para a versão atual. No `/new` o funil é Captação → Abordagem → Diagnóstico →
  Cotação → Vistoria → Venda, igual para PF e PJ, e o card é a negociação.

## Trabalho em andamento

**Secretária CRM** (Claude no celular como interface do CRM): especificação em
`crm/docs/PRD-secretaria-crm.md` (decisões do usuário já fechadas — não reabrir sem motivo).
Comece pela etapa 0 e pare para aprovação ao fim de cada etapa.
