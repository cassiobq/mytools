# Micro CRM

PWA de prospecção (pt-BR, celular primeiro): Next.js (export estático) + Supabase + Vercel.
Produção: https://micro-crm-virid.vercel.app (o CRM fica em `/new`) — projeto Vercel `micro-crm` (pasta `crm/`).
Supabase: projeto `micro-crm` (`oqxzggcmjqgrdfddgjwd`, São Paulo).

O card é a **negociação**; funil único Captação → Abordagem → Diagnóstico → Cotação → Vistoria → Venda (PF e PJ).
Decisões do usuário e regras de tela: [`docs/CRM-new.md`](docs/CRM-new.md).

A versão antiga (Registrar visita, Hoje, Empresas, Painel e Ações em `/`) foi retirada em dez/2026. Os endereços antigos
levam à tela equivalente em `/new` (`app/Ir.js`). As tabelas antigas (`leads`, `contatos`) ficam no banco, só como
histórico; nada foi apagado.

## Telas (`app/new/`)
- **Quadro** do mês (colunas por etapa), **Agenda** em blocos, **Painel** (velocímetros, funil, conversões, resumo do
  período e leitura do gestor pela IA), **Diário** (atividades e despesas) e **Ajustes** (metas, taxas, blocos, link dos gestores).
- **Painel dos gestores**: `/new/gestor/?t=<token>` (só leitura, sem telefone).
- `/oauth/consent/`: autorização do conector do Claude (endereço cadastrado no Supabase Auth); usa o login do CRM.

## Código
- `app/new/` telas; `app/new/_c/` componentes; `app/ui.js`, `app/componentes.js`, `app/CampoNumero.js` peças comuns.
- `lib/novo/` lógica pura do CRM (testes em `test/novo.test.mjs`); `lib/datas.js`, `lib/agenda.js`, `lib/acoes.js`, `lib/numero.js`, `lib/supabase.js` comuns.
- `lib/etapas.js`, `lib/painel.js`, `lib/pesquisa.js`, `lib/relacionamento.js`, `lib/situacao.js`: usados só pelo conector
  do Claude (`supabase/functions/mcp`, que ainda lê as tabelas antigas). Saem quando o conector passar a ler as tabelas novas.
- `supabase/migrations/` todo o histórico do banco; `supabase/functions/` Edge Functions (`analise`, `cotacao`,
  `formalizar`, `mcp`, `notificar`, `resumo`).

## Desenvolvimento
```bash
cp .env.example .env.local   # NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_KEY
npm install
npm run dev                  # http://localhost:3000/new/
npm test                     # testes de lógica
npm run build                # gera out/
```
Ponta a ponta (navegador + Supabase real; contas de teste com senha temporária):
```bash
python3 -m http.server 4400 -d out &
export CRM_URL=http://localhost:4400 SUPABASE_URL=... SUPABASE_KEY=... TESTE_EMAIL=... TESTE2_EMAIL=... TESTE_SENHA=...
node e2e/novo.cjs
```

## Login
Link ou código de 6 dígitos por e-mail; a sessão fica salva no aparelho.
No Supabase (Authentication > URL Configuration): Site URL = URL de produção; Redirect URLs inclui ela.
No modelo do e-mail "Magic Link", incluir `{{ .Token }}` para o código.

## Backup
`.github/workflows/backup-crm.yml`: todo dia 03:17 (Brasília), `pg_dump` cifrado com AES-256, guardado 90 dias
como artifact. Segredos do repositório: `CRM_DB_URL` (Session pooler) e `CRM_BACKUP_SENHA`.
Restaurar: `gpg -d crm-backup-AAAA-MM-DD.sql.gz.gpg | gunzip | psql "$URL"`.

## Dados de teste
Negociações, pessoas e empresas cujo nome começa com `_` são fictícias (criadas pelo `e2e/novo.cjs` nas contas de teste).
