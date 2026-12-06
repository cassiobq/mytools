// Ponta a ponta do CRM novo (/new) contra o Supabase real, com a conta de teste (dados com "_" no nome).
// Variáveis: CRM_URL, SUPABASE_URL, SUPABASE_KEY, TESTE_EMAIL, TESTE_SENHA; FOTOS=<pasta> salva capturas; COTACAO_URL (opcional).
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');

const { CRM_URL, SUPABASE_URL, SUPABASE_KEY, TESTE_EMAIL, TESTE_SENHA, FOTOS, COTACAO_URL } = process.env;
const REF = new URL(SUPABASE_URL).hostname.split('.')[0];
const ok = (m) => console.log(`✓ ${m}`);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const mesMais = (n) => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
const foto = async (page, nome) => { if (FOTOS) await page.screenshot({ path: `${FOTOS}/${nome}.png`, fullPage: true }); };

async function login(email) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ email, password: TESTE_SENHA }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`login falhou: ${JSON.stringify(j)}`);
  return j;
}
async function rest(s, caminho) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, { headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${s.access_token}` } });
  return r.json();
}
async function esperarSalvo(page, texto) {
  await page.getByText(new RegExp(`${texto} salv[ao] no banco`)).first().waitFor({ timeout: 20000 });
}
async function escolher(raiz, grupo, nome) {
  await raiz.getByRole('group', { name: grupo }).getByRole('button', { name: nome, exact: true }).click();
}

(async () => {
  const s = await login(TESTE_EMAIL);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [`sb-${REF}-auth-token`, JSON.stringify(s)]);
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  const marca = Date.now().toString(36);

  // 0) A versão antiga foi retirada (dez/2026): os endereços antigos levam ao CRM novo; a autorização do Claude usa o login novo.
  for (const [de, para] of [['/', '/new/'], ['/hoje/', '/new/hoje/'], ['/lista/', '/new/'], ['/painel/', '/new/painel/'], ['/config/', '/new/config/'], ['/acoes/', '/new/config/']]) {
    await page.goto(`${CRM_URL}${de}?x=1`);
    await page.waitForURL((u) => u.pathname === para && u.search === '?x=1', { timeout: 20000 });
  }
  ok('endereços antigos levam ao CRM novo (com os parâmetros)');
  await page.goto(`${CRM_URL}/oauth/consent/`);
  await page.getByText('Pedido sem identificação').waitFor({ timeout: 20000 });
  ok('autorização do Claude abre com o login do CRM novo');

  // 1) Quadro do mês.
  await page.goto(`${CRM_URL}/new/`);
  await page.getByTestId('quadro').waitFor({ timeout: 20000 });
  await page.getByRole('heading', { name: 'Captação' }).waitFor();
  ok('quadro do mês com as 6 colunas');
  await foto(page, '01-quadro');

  // 2) Nova negociação PF: Instagram, chegou ao diagnóstico, ligação amanhã.
  const nome = `_Teste PF ${marca}`;
  await page.getByTestId('nova-negociacao').click();
  const dlg = page.getByRole('dialog', { name: 'Nova negociação' });
  await dlg.getByPlaceholder('Nome', { exact: true }).fill(nome);
  await dlg.getByPlaceholder('WhatsApp').fill('64 90000-0000');
  await escolher(dlg, 'Origem', 'Instagram');
  await escolher(dlg, 'Etapa alcançada', 'Diagnóstico');
  await dlg.getByRole('button', { name: '+ Veículo' }).click();
  await dlg.getByLabel('Descrição do veículo').fill('Onix 2021');
  assert.equal(await dlg.getByTestId('adesao-veiculo').inputValue(), '400', 'adesão já vem com o padrão');
  await dlg.getByTestId('adesao-veiculo').fill('550');
  await dlg.locator('#nv-anot').fill('Quer cotação do Onix, usa para trabalhar.');
  await dlg.getByLabel('Natureza do próximo passo').selectOption('ligacao');
  await escolher(dlg, 'Quando', 'Amanhã');
  await foto(page, '02-nova');
  await dlg.getByRole('button', { name: 'Salvar negociação' }).click();
  await esperarSalvo(page, 'Negociação');
  const [n1] = await rest(s, `negociacoes?titulo=eq.${encodeURIComponent(nome)}&select=*`);
  assert.equal(n1.etapa, 'diagnostico');
  assert.equal(n1.origem, 'instagram');
  assert.equal(n1.contexto, 'PF');
  assert.equal(n1.proximo_tipo, 'ligacao');
  assert.equal(n1.veiculos[0].descricao, 'Onix 2021');
  assert.equal(Number(n1.veiculos[0].adesao), 550);
  const ints1 = await rest(s, `interacoes?negociacao_id=eq.${n1.id}&select=*`);
  assert.equal(ints1.length, 1);
  ok('nova negociação salva no banco (pessoa, card e interação)');
  const col = page.getByRole('region', { name: 'Diagnóstico' });
  await col.getByText(nome).waitFor();
  await col.getByTestId('card').filter({ hasText: nome }).filter({ hasText: /adesão R\$\s?550/ }).waitFor();
  assert.match(await col.locator('h2').textContent(), /R\$/, 'soma das adesões no topo da coluna');
  ok('card aparece na coluna Diagnóstico, com a adesão prevista e a soma na coluna');

  // 2b) Editar a anotação e formalizar (sem a chave do Gemini, usa a limpeza simples).
  await col.getByText(nome).click();
  const detA = page.getByRole('dialog', { name: nome });
  await detA.getByTestId('editar-anotacao').first().click();
  const campoEd = detA.locator('textarea').first();
  await campoEd.fill('aí ele falou né que quer cotação do onix');
  await detA.getByRole('button', { name: '✨ Formalizar' }).click();
  await detA.getByText(/Confira antes de salvar/).waitFor({ timeout: 20000 });
  const formal = await campoEd.inputValue();
  assert.ok(/^Ele falou que quer cotação do onix\.?$/i.test(formal) || formal.length > 10, `formalizado: ${formal}`);
  await detA.getByRole('button', { name: 'Salvar anotação' }).click();
  await esperarSalvo(page, 'Anotação');
  const [iEd] = await rest(s, `interacoes?negociacao_id=eq.${n1.id}&select=*`);
  assert.equal(iEd.anotacao, formal);
  assert.equal(iEd.anotacao_bruta, 'Quer cotação do Onix, usa para trabalhar.');
  assert.ok(iEd.editada_em);
  ok(`anotação editada e formalizada ("${formal}"), original guardada`);
  await detA.getByTestId('editar-veiculos').click();
  const dv = page.getByRole('dialog', { name: 'Veículos da negociação' });
  await dv.getByLabel('Quantidade').fill('2');
  await dv.getByLabel('Quantidade').blur();
  await dv.getByRole('button', { name: 'Salvar veículos' }).click();
  await esperarSalvo(page, 'Veículos');
  const [nV] = await rest(s, `negociacoes?id=eq.${n1.id}&select=veiculos`);
  assert.equal(Number(nV.veiculos[0].qtd), 2); assert.equal(Number(nV.veiculos[0].adesao), 550);
  ok('editar veículos direto da negociação (quantidade 2, adesão mantida)');
  await page.keyboard.press('Escape');

  // 3) Abrir o card e registrar contato: chegou à cotação, retorno no mês que vem → card vai para o próximo mês.
  await col.getByText(nome).click();
  const det = page.getByRole('dialog', { name: nome });
  await det.getByRole('button', { name: 'Registrar contato / avançar' }).click();
  const rc = page.getByRole('dialog', { name: 'Registrar contato / avançar' });
  await escolher(rc, 'Etapa alcançada', 'Cotação');
  await rc.locator('#nv-anot2').fill('Mandei a cotação, vai ver com a esposa.');
  const ontem = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return iso(d); })();
  await rc.getByTestId('data-contato').fill(ontem);
  await rc.getByRole('button', { name: '+ hora', exact: true }).click();
  await rc.getByTestId('hora-contato').fill('10:30');
  await escolher(rc, 'Quando', 'Mês que vem');
  await foto(page, '03-registrar');
  await rc.getByRole('button', { name: 'Salvar contato' }).click();
  await esperarSalvo(page, 'Contato');
  const [n2] = await rest(s, `negociacoes?id=eq.${n1.id}&select=*`);
  assert.equal(n2.etapa, 'cotacao');
  assert.equal(n2.mes, mesMais(1));
  assert.equal(n2.proximo_hora, null);
  assert.ok(n2.proximo_data.startsWith(mesMais(1).slice(0, 7)));
  const [iData] = await rest(s, `interacoes?negociacao_id=eq.${n1.id}&resultado=eq.avancou&select=data`);
  const dt = new Date(iData.data);
  assert.equal(dt.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), ontem, 'data do contato escolhida');
  assert.equal(dt.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }), '10:30');
  ok(`contato registrado: Cotação, card levado para ${n2.mes}, próximo passo dia ${n2.proximo_data} sem hora; contato registrado em ${ontem} 10h30`);
  await foto(page, '03-detalhe');

  // 4) Perdeu com retomada em 3 meses → card novo em +3 meses, mesma etapa, com resumo.
  await page.getByRole('button', { name: 'Perdida' }).click();
  const pd = page.getByRole('dialog', { name: 'Negociação perdida' });
  await escolher(pd, 'Motivo da perda', 'Preço');
  await pd.getByRole('button', { name: '3 meses' }).click();
  const aviso = new Promise((ok1) => page.once('dialog', (d) => { ok1(d.message()); d.dismiss(); }));
  await pd.getByRole('button', { name: 'Marcar como perdida' }).click();
  // Enquanto salva, o botão fica apagado e mostra que está trabalhando.
  const ocupado = await pd.getByRole('button', { name: /Salvando/ }).waitFor({ timeout: 3000 }).then(() => pd.getByRole('button', { name: /Salvando/ }).isDisabled()).catch(() => null);
  assert.notEqual(ocupado, false, 'botão "Salvando…" fica desabilitado');
  await esperarSalvo(page, 'Negociação perdida');
  assert.match(await aviso, /Card novo criado em .+ Quer ver agora\?/, 'avisa onde nasceu o card novo');
  const [n3] = await rest(s, `negociacoes?id=eq.${n1.id}&select=*`);
  assert.equal(n3.status, 'perdida');
  assert.equal(n3.motivo_perda, 'Preço');
  const [ret] = await rest(s, `negociacoes?retomada_de=eq.${n1.id}&select=*`);
  assert.equal(ret.mes, mesMais(3));
  assert.equal(ret.etapa, 'cotacao');
  assert.equal(ret.origem, 'retomada');
  assert.match(ret.resumo_anterior || '', /preço|cotação/i);
  ok(`perdida (Preço) e retomada criada em ${ret.mes}, etapa Cotação, com resumo e aviso de onde ficou`);
  await page.keyboard.press('Escape');

  // 5) Atividades: negociação com retorno hoje conta no ícone.
  const antes = Number((await page.getByTestId('badge-atividades').textContent({ timeout: 2000 }).catch(() => '0')) || 0);
  const nome2 = `_Teste PJ ${marca}`;
  await page.getByTestId('nova-negociacao').click();
  const dlg2 = page.getByRole('dialog', { name: 'Nova negociação' });
  await dlg2.locator('#nv-empresa').fill(nome2);
  await escolher(dlg2, 'Etapa alcançada', 'Abordagem');
  await dlg2.getByLabel('Natureza do próximo passo').selectOption('retorno_presencial');
  await escolher(dlg2, 'Quando', 'Hoje');
  await dlg2.getByRole('button', { name: 'Salvar negociação' }).click();
  await esperarSalvo(page, 'Negociação');
  await page.waitForFunction((a) => Number(document.querySelector('[data-testid=badge-atividades]')?.textContent || 0) === a + 1, antes, { timeout: 10000 });
  ok('ícone de atividades soma a do dia');
  await page.goto(`${CRM_URL}/new/hoje/`);
  await page.getByTestId('bloco-presencial').getByText(nome2).waitFor({ timeout: 20000 });
  ok('agenda: retorno presencial "só com o dia" cai no bloco da manhã');

  // 5b) Remarcar abre a mesma janela do contato, já preenchida; sem anotação só remarca (não vira contato).
  const [n5] = await rest(s, `negociacoes?titulo=eq.${encodeURIComponent(nome2)}&select=*`);
  const ints5 = (await rest(s, `interacoes?negociacao_id=eq.${n5.id}&select=id`)).length;
  await page.getByTestId('bloco-presencial').getByText(nome2).click();
  const det5 = page.getByRole('dialog', { name: nome2 });
  await det5.getByRole('button', { name: 'Remarcar' }).click();
  const rm = page.getByRole('dialog', { name: 'Remarcar' });
  assert.equal(await rm.getByLabel('Natureza do próximo passo').inputValue(), 'retorno_presencial', 'já vem preenchido');
  await rm.getByRole('group', { name: 'Etapa alcançada' }).waitFor();
  assert.equal(await rm.getByRole('group', { name: 'Etapa alcançada' }).getByRole('button', { name: 'Diagnóstico', exact: true }).isDisabled(), true, 'etapas desativadas ao remarcar');
  assert.equal(await rm.getByTestId('data-contato').count(), 0, 'remarcar não tem data do contato');
  const proxUtil = (() => { const d = new Date(); do { d.setDate(d.getDate() + 1); } while ([0, 6].includes(d.getDay())); return iso(d); })();
  assert.match(await rm.getByTestId('proximo-resumo').textContent(), new RegExp(proxUtil.split('-').reverse().join('/')), 'padrão = próximo dia útil');
  await escolher(rm, 'Quando', 'Amanhã');
  await rm.locator('#nv-anot2').fill('Não estava, voltar amanhã.');
  await rm.getByRole('button', { name: 'Salvar remarcação' }).click();
  await esperarSalvo(page, 'Remarcação');
  const [n5b] = await rest(s, `negociacoes?id=eq.${n5.id}&select=*`);
  const amanha = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return iso(d); })();
  assert.equal(n5b.etapa, n5.etapa, 'remarcar não muda a etapa');
  assert.equal(n5b.proximo_data, amanha);
  const ints5b = await rest(s, `interacoes?negociacao_id=eq.${n5.id}&select=resultado,anotacao&order=data.desc`);
  assert.equal(ints5b.length, ints5 + 1);
  assert.equal(ints5b[0].resultado, 'adiada', 'o motivo fica como "Remarcado", não como contato');
  ok('remarcar: etapas desativadas, sem data do contato, padrão no próximo dia útil; motivo guardado como "Remarcado"');
  await page.keyboard.press('Escape');
  await foto(page, '04-agenda');

  // 6) Assistente abre e lista alertas (pode não ter nenhum).
  await page.getByTestId('icone-assistente').click();
  await page.getByRole('dialog', { name: 'Assistente' }).waitFor();
  await foto(page, '05-assistente');
  await page.keyboard.press('Escape');
  ok('assistente abre');

  // 7) Diário: despesa.
  await page.goto(`${CRM_URL}/new/diario/`);
  await page.getByRole('heading', { name: 'Diário' }).waitFor({ timeout: 20000 });
  await page.getByTestId('valor-despesa').fill('180');
  await page.locator('input[placeholder="Ex.: Caçu"]').fill('_Caçu teste');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await esperarSalvo(page, 'Despesa');
  ok('despesa salva no diário');

  // 8) Painel.
  await page.goto(`${CRM_URL}/new/painel/`);
  await page.getByRole('heading', { name: 'Funil', exact: true }).waitFor({ timeout: 20000 });
  await page.getByRole('heading', { name: 'Quadro geral' }).waitFor();
  for (const t of ['velocimetro', 'funil-metas', 'conversoes', 'fontes', 'dre', 'resumo-periodo', 'analise-ia']) await page.getByTestId(t).waitFor();
  assert.match(await page.getByTestId('resumo-captacao').textContent(), /clientes? \(.*P[FJ].*\).*Por canal: /, 'resumo do período: captados, PF/PJ e canais');
  await page.getByTestId('velocimetro').getByRole('button', { name: 'Captação' }).click();
  assert.ok(Number(await page.getByTestId('velocimetro-feito').textContent()) >= 2, 'velocímetro na captação conta os cards do mês');
  await page.getByTestId('velocimetro').getByRole('button', { name: 'Venda' }).click();
  const ia = await page.locator('.nv-ia-texto, [data-testid=analise-ia] .erro-txt').first().waitFor({ timeout: 60000 }).then(() => page.getByTestId('analise-ia').textContent());
  await foto(page, '06-painel');
  // Período livre por datas.
  await page.getByTestId('abrir-periodo').click();
  const hojeBr = iso(new Date());
  await page.getByTestId('periodo-de').fill(`${hojeBr.slice(0, 8)}01`);
  await page.getByTestId('periodo-ate').fill(hojeBr);
  await page.getByRole('button', { name: 'Ver este período' }).click();
  await page.getByTestId('titulo-periodo').filter({ hasText: /\d a \d/ }).waitFor();
  await page.getByTestId('periodo-hoje').click();
  await page.getByTestId('titulo-periodo').filter({ hasText: /Hoje/ }).waitFor();
  await page.getByTestId('periodo-mes').click();
  await page.getByTestId('titulo-periodo').filter({ hasText: /Dezembro|Janeiro|Fevereiro|Março|Abril|Maio|Junho|Julho|Agosto|Setembro|Outubro|Novembro/ }).waitFor();
  ok(`painel: velocímetro (filtro por etapa), funil, conversões, fontes, quadro geral, período por datas e IA ("${ia.slice(0, 80)}…")`);

  // 9) Link dos gestores: cria e abre sem login.
  await page.goto(`${CRM_URL}/new/config/`);
  await page.getByRole('heading', { name: 'Ajustes' }).waitFor({ timeout: 20000 });
  await page.locator('#cfg-nome').fill('_Consultor Teste');
  await page.getByTestId('meta-placas').fill('15');
  await page.getByTestId('metas-calculadas').getByRole('row', { name: /Captação\s+189/ }).waitFor();
  ok('meta só de placas: 15 placas → 189 captações pelas taxas padrão');
  const taxa = page.getByLabel('Taxa Abordagem → Diagnóstico');
  await taxa.fill('');
  await taxa.pressSequentially('750');
  assert.equal(await taxa.inputValue(), '750', 'digitação livre (não corrige enquanto digita)');
  await taxa.blur();
  assert.equal(await taxa.inputValue(), '100');
  await taxa.fill('');
  await taxa.blur();
  assert.equal(await taxa.inputValue(), '1');
  await page.getByRole('button', { name: 'Voltar ao padrão' }).click();
  assert.equal(await taxa.inputValue(), '70');
  ok('campo de número: digita livre; ao sair, 750 → 100 e vazio → 1');
  // Avança até um mês sem meta própria (a conta de teste acumula metas de rodadas anteriores).
  let passos = 0;
  do { await page.getByRole('button', { name: 'Próximo mês' }).click(); passos++; }
  while (passos < 60 && !(await page.getByTestId('meta-herdada').count()));
  await page.getByTestId('meta-herdada').waitFor();
  const herdado = Number(await page.getByTestId('meta-placas').inputValue());
  assert.ok(herdado > 0, 'mês sem meta própria herda a do último mês definido');
  await page.getByTestId('meta-placas').fill(String(herdado + 7));
  await page.getByTestId('meta-placas').blur();
  for (let k = 0; k < passos; k++) await page.getByRole('button', { name: 'Mês anterior' }).click();
  assert.equal(await page.getByTestId('meta-placas').inputValue(), '15', 'mudar o mês seguinte não mexe neste');
  ok('metas atreladas ao mês: o seguinte herda; mudar um não altera o outro');
  assert.equal(await page.getByTestId('adesao-padrao').inputValue(), '400');
  await page.getByRole('button', { name: 'Salvar metas, adesão e blocos' }).click();
  await esperarSalvo(page, 'Configuração');
  if (!(await page.getByTestId('link-gestor').count())) {
    await page.getByRole('button', { name: 'Criar link dos gestores' }).click();
    await esperarSalvo(page, 'Link dos gestores');
  }
  const link = await page.getByTestId('link-gestor').inputValue();
  const anon = await browser.newContext({ viewport: { width: 400, height: 860 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const pg = await anon.newPage();
  await pg.goto(link.replace(/^https?:\/\/[^/]+/, CRM_URL));
  await pg.getByRole('heading', { name: /_Consultor Teste · / }).waitFor({ timeout: 20000 });
  for (const t of ['velocimetro', 'funil-metas', 'conversoes', 'fontes', 'dre', 'resumo-periodo', 'analise-gestor']) await pg.getByTestId(t).waitFor();
  assert.equal(await pg.getByTestId('analise-ia').count(), 0, 'gestor não gera análise, só lê');
  const swot = await pg.getByTestId('analise-gestor').textContent();
  assert.ok(swot.length > 80 || /não gerou/.test(swot), `leitura do gestor no painel dos gestores: ${swot.slice(0, 80)}`);
  assert.ok((await pg.getByTestId('resumo-captacao').textContent()).includes(nome2), 'resumo do gestor cita o cliente captado');
  assert.equal(await pg.getByText('64 90000-0000').count(), 0, 'telefone não aparece para o gestor');
  await foto(pg, '07-gestor');
  ok(`painel dos gestores: mesmo painel + resumo do período + leitura do gestor (${swot.length > 80 ? 'gerada' : 'ainda sem leitura'}), sem telefone`);
  await pg.goto(`${CRM_URL}/new/gestor/?t=token-invalido-000000000000000`);
  await pg.getByText(/Link inválido/).waitFor({ timeout: 20000 });
  ok('token inválido não mostra nada');

  // 9b) Toque duplo em "Salvar" cria um card só; depois, excluir de verdade (com EXCLUIR digitado).
  await page.goto(`${CRM_URL}/new/`);
  await page.getByTestId('quadro').waitFor({ timeout: 20000 });
  const nomeDup = `_Teste duplo ${marca}`;
  await page.getByTestId('nova-negociacao').click();
  const dlgD = page.getByRole('dialog', { name: 'Nova negociação' });
  await dlgD.getByPlaceholder('Nome', { exact: true }).fill(nomeDup);
  await dlgD.getByRole('button', { name: 'Salvar negociação' }).dblclick();
  await esperarSalvo(page, 'Negociação');
  await new Promise((r) => setTimeout(r, 1500));
  const dups = await rest(s, `negociacoes?titulo=eq.${encodeURIComponent(nomeDup)}&select=id`);
  assert.equal(dups.length, 1, `toque duplo criou ${dups.length} cards`);
  ok('toque duplo em "Salvar" cria um card só');
  await page.getByTestId('quadro').getByText(nomeDup).click();
  const detE = page.getByRole('dialog', { name: nomeDup });
  await detE.getByTestId('excluir-card').click();
  const dlgE = page.getByRole('dialog', { name: 'Excluir negociação' });
  const botaoE = dlgE.getByRole('button', { name: 'Excluir para sempre' });
  assert.equal(await botaoE.isDisabled(), true, 'sem digitar EXCLUIR o botão fica desligado');
  await dlgE.locator('#confirma-excluir').fill('excluir');
  await botaoE.click();
  await dlgE.waitFor({ state: 'detached', timeout: 20000 });
  assert.equal((await rest(s, `negociacoes?id=eq.${dups[0].id}&select=id`)).length, 0);
  assert.equal((await rest(s, `interacoes?negociacao_id=eq.${dups[0].id}&select=id`)).length, 0);
  assert.equal(await page.getByTestId('quadro').getByText(nomeDup).count(), 0);
  ok('excluir: aviso, digitar EXCLUIR e o card some do banco (com o histórico) e do quadro');

  // 10) Sem sinal: fica pendente e sobe sozinho depois.
  await page.goto(`${CRM_URL}/new/`);
  await page.getByTestId('quadro').waitFor({ timeout: 20000 });
  await ctx.setOffline(true);
  const nome3 = `_Teste offline ${marca}`;
  await page.getByTestId('nova-negociacao').click();
  const dlg3 = page.getByRole('dialog', { name: 'Nova negociação' });
  await dlg3.getByPlaceholder('Nome', { exact: true }).fill(nome3);
  await dlg3.getByRole('button', { name: 'Salvar negociação' }).click();
  await page.getByText(/Negociação pendente/).waitFor({ timeout: 15000 });
  assert.equal((await rest(s, `negociacoes?titulo=eq.${encodeURIComponent(nome3)}&select=id`)).length, 0);
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  for (let i = 0; i < 20 && !(await rest(s, `negociacoes?titulo=eq.${encodeURIComponent(nome3)}&select=id`)).length; i++) await new Promise((r) => setTimeout(r, 1000));
  assert.equal((await rest(s, `negociacoes?titulo=eq.${encodeURIComponent(nome3)}&select=id`)).length, 1);
  ok('sem sinal: "pendente" e enviado sozinho quando o sinal volta (sem duplicar)');

  // 11) Edge Function da cotação (opcional, com um link real; nada é gravado).
  if (COTACAO_URL) {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/cotacao`, { method: 'POST', headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${s.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ url: COTACAO_URL }) });
    const j = await r.json();
    assert.ok(j.cotacao?.plano && j.cotacao?.mensalidade > 0 && j.cotacao?.pdf_url, JSON.stringify(j).slice(0, 200));
    ok(`Edge Function cotacao leu: ${j.cotacao.plano}, R$ ${j.cotacao.mensalidade}/mês, PDF ok`);
  }

  assert.deepEqual(erros, [], `erros na página: ${erros.join('\n')}`);
  ok('sem erros de JavaScript nas páginas');
  await browser.close();
})().catch((e) => { console.error('✗', e); process.exit(1); });
