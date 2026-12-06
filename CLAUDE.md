# Instruções para o Claude neste repositório (cassiobq/mytools)

Duas ferramentas, cada uma na sua pasta, com as próprias instruções:

| Pasta | O que é | Leia antes de mexer |
| --- | --- | --- |
| `crm/` | Micro CRM de prospecção (PWA Next.js + Supabase + Vercel) | `crm/CLAUDE.md` e `crm/README.md` |
| `ficha-empresa/` | Ficha de empresa por busca web + Receita (Vercel) | `ficha-empresa/README.md` |

Finan e Editor de PDF foram retirados em dez/2026 (obsoletos; continuam no histórico do git).

## Branch

Casa do código: **`main`** (dez/2026, migração em andamento). A `main` recebeu todo o trabalho da branch
`ccr-e4cdcbe4-x9r4lu`, que **continua sendo a fonte da produção** até o usuário dizer que a `main` está pronta.
- Toda sessão nova começa da `main`: `git fetch origin main && git checkout -B <sua-branch> origin/main`.
  Ao fim de cada etapa aprovada, junte na `main` (fast-forward) **e** na `ccr-e4cdcbe4-x9r4lu`, para as duas não se separarem.
- **Não apague a `ccr-e4cdcbe4-x9r4lu`** (pedido do usuário). As branches antigas (`claude/youthful-thompson-048mjl`,
  `ccr-1150bdfb-bm1hz9`, `visual-ios`) já estão contidas na `main` e serão apagadas só no fim da migração.
- `crm/vercel.json` e `ficha-empresa/vercel.json` têm `git.deploymentEnabled.main = false`: um envio à `main` **não**
  publica sozinho. Deploy de produção continua manual (ver "Regras gerais" abaixo e `crm/CLAUDE.md`), com `ref: "ccr-e4cdcbe4-x9r4lu"` até a virada.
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

## Regras gerais

- Supabase `oqxzggcmjqgrdfddgjwd` (projeto micro-crm). Ferramentas MCP do Supabase que mudam dados
  (`apply_migration`, `execute_sql` com insert/update/delete) **pedem aprovação do usuário e quase
  sempre expiram**. Para DDL ou deletes: escreva o SQL em `crm/supabase/migrations/` (próximo número),
  mande o link "raw" do GitHub para ele rodar no **SQL Editor**, e depois **confira com uma consulta de
  leitura**. Consultas só de leitura funcionam normalmente.
- Antes de apagar qualquer coisa, consulte e mostre o que será apagado, separando dados reais de teste.
- Segredos (chave Serper, ANTHROPIC_API_KEY, senha das contas de teste) **nunca** no repositório nem no
  chat: peça pelo formulário seguro (`request_credential`) ou para ele salvar no painel do serviço.
- Deploy: sempre manual, pelo MCP do Vercel (`create_deployment` com `gitSource` do GitHub). Time
  `team_YKrCqziCmlH5jPNTIhUnR9lQ`; projetos `micro-crm` (pasta `crm/`) e `ficha-empresa` (pasta `ficha-empresa/`).
