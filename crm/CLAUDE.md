# Instruções para o Claude: Micro CRM (`crm/`)

Leia também o `CLAUDE.md` da raiz (branch, jeito de trabalhar com o usuário, regras gerais).

- O CRM é um **termômetro do processo de vendas e do mercado** e organiza a agenda. Ele **não diz ao
  vendedor o que fazer** (sem scripts, sem trilhas de mensagens). Cotações em si ficam no CRM da Valle.

## Regras do CRM que não mudam

- **Regra nº 1:** só mostrar "salvo" depois que o banco confirmou; sem sinal fica "pendente" na fila do
  aparelho e é reenviado sozinho; o id é gerado no cliente (reenvio nunca duplica).
- **Nada é apagado** pela aplicação: arquivar/bandeira/perdido. RLS em todas as tabelas, só o dono.
  Exceção pedida pelo usuário (dez/2026): no `/new`, **excluir negociação** de verdade, com aviso e "EXCLUIR" digitado,
  pela função `excluir_negociacao` (apaga o card e as interações; pessoa e empresa ficam). A API segue sem DELETE direto.
- Dados fictícios de teste têm nome começando com `_` (contas de teste teste1/teste2).

## Infra e lições aprendidas

- Deploy do CRM: Vercel projeto `micro-crm` (prj_8izvE3mETDxr7yWbHrVeyFgDnc72, time
  team_YKrCqziCmlH5jPNTIhUnR9lQ), via `create_deployment` com `gitSource` `{type:"github", org:"cassiobq",
  repo:"mytools", ref:<branch>, sha:<commit>}` e `target:"production"`. URL: https://micro-crm-virid.vercel.app
- Edge Functions: deploy com `deploy_edge_function`, arquivos inteiros. `relatorio` e `agenda` (versão antiga) saíram do
  repositório em dez/2026; se ainda aparecerem no Supabase, podem ser apagadas no painel.
- Edge Function `mcp` (conector do Claude, v2 desde 07/12/2026; OAuth do Supabase Auth, tudo com o login do usuário e RLS):
  lê e grava nas tabelas do CRM novo. v2.1 (09/12/2026, pedido do usuário: "permissão total", tudo o que o app faz):
  leitura `agenda`, `buscar`, `ficha`, `numeros`, `ver_diario`, `ver_ajustes`; gravação `nova_negociacao`, `registrar_contato`,
  `remarcar`, `marcar_venda`, `marcar_perda`, `editar_negociacao` (inclui cotação por link ou ditada), `editar_pessoa`,
  `editar_empresa`, `editar_anotacao`, `apoio`, `levar_adiante`, `reabrir`, `lancar_diario`, `ajustes`, `nova_acao_vendas`
  (ids estáveis por `id_operacao`; Regra nº 1) e `excluir_negociacao` (rpc `excluir_negociacao`; só apaga com
  `confirmacao_titulo` igual ao título, depois do "sim" do usuário). Ficam só na tela: notificações e link dos gestores.
  A pasta `mcp/lib/` é cópia de `crm/lib/` (lista em `scripts/copiar-lib-mcp.mjs`): depois de mudar a lógica, rode
  `node crm/scripts/copiar-lib-mcp.mjs` (o teste acusa cópia velha). Testes: `test/mcp.test.mjs` (Brasília e UTC).
  **Deploy:** o pacote passa de 60 KB, então a função publicada é só o `index.ts` com uma diferença do repositório: importa
  `tratarCorpo` de `https://raw.githubusercontent.com/cassiobq/mytools/<sha>/crm/supabase/functions/mcp/protocolo.js`
  (commit já enviado e testado; os imports relativos vêm do mesmo commit). Para atualizar: envie o commit, troque o
  `<sha>` e faça `deploy_edge_function` (`verify_jwt: false`). Teste com o token da conta de teste (`tools/list` e uma
  gravação com nome começando com `_`). Cabeçalhos HTTP (ex.: WWW-Authenticate) só com ASCII: acento faz o cabeçalho sumir.
- O service worker (`crm/public/sw.js`) precisa de `VERSAO` nova e da lista `PAGINAS` atualizada quando
  uma tela nova é criada.

## Testes (rode antes de dizer que está pronto)

- `cd crm && npm test` (lógica pura, `TZ=America/Sao_Paulo`).
- Ponta a ponta: `crm/e2e/novo.cjs` com Playwright contra o Supabase real (contas teste1/teste2). Servir o build com
  `cd crm/out && python3 -m http.server 4400` e passar `CRM_URL`, `SUPABASE_URL`, `SUPABASE_KEY`, `TESTE_EMAIL`,
  `TESTE2_EMAIL`, `TESTE_SENHA`, `PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright`, `NODE_USE_ENV_PROXY=1` e
  `TZ=America/Sao_Paulo`. Senha das contas de teste: defina uma temporária por SQL (`extensions.crypt`) e troque por
  uma aleatória ao terminar. Depois do deploy, rode de novo com `CRM_URL=https://micro-crm-virid.vercel.app`.

## CRM (`/new`) — dez/2026

O CRM fica em `crm/app/new/` (endereço `/new`). A versão antiga foi retirada em dez/2026: os endereços antigos só
redirecionam (`app/Ir.js`); `/oauth/consent` usa a moldura do CRM (`app/Raiz.js`). Tabelas antigas ficam no banco, só histórico.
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
- O funil é Captação → Abordagem → Diagnóstico →
  Cotação → Vistoria → Venda, igual para PF e PJ, e o card é a negociação.

## Trabalho em andamento

**Secretária CRM** (Claude no celular como interface do CRM): especificação em
`crm/docs/PRD-secretaria-crm.md` (decisões do usuário já fechadas — não reabrir sem motivo).
Comece pela etapa 0 e pare para aprovação ao fim de cada etapa. O PRD foi escrito para o modelo antigo (leads/visitas);
o conector v2 (dez/2026) já cobre o básico sobre as negociações. Antes de seguir o PRD, alinhe com o usuário o que ainda falta.
