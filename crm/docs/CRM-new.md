# CRM novo (`/new`) — o que o usuário decidiu (dez/2026)

Objetivo: o micro-crm vira o **sistema-guia** do consultor (PJ, vende proteção veicular pela VALLE). Tudo o que é
relacionamento fica aqui; o CRM da VALLE (PowerCRM) é só **cotação e vistoria**. Leads do Instagram entram **à mão**
até a captação digital ser validada (não automatizar antes de provar o canal).

## Premissas
- **A ferramenta apoia, quem conduz é o consultor.** Sem roteiro, sem SPIN/BANT no app, sem pesquisa passo a passo.
- **O card é a negociação** (não a pessoa, nem a empresa, nem o veículo). Pode ter 1+ pessoas e, se houver, uma empresa;
  PF, PJ ou os dois. Veículos e valores mudam livremente. Outra oportunidade = o consultor abre outro card.
- **Metas:** atreladas ao mês (mês sem meta herda a do último definido; mudar um mês não mexe nos outros). Só a de vendas concretizadas (placas); as das etapas saem de trás para frente pelas taxas de cada passagem
  (editáveis; padrão 70/70/60/30/90% ≈ 8% de ponta a ponta). O painel mostra a taxa real medida ao lado.
- **Funil único** (PF e PJ): Captação → Abordagem (falou com o decisor) → Diagnóstico → Cotação → Vistoria → Venda concretizada.
  Estratégia de **fechamento no ato**: em cada conversa tenta ir até o fim; se não fechar, o card **para na etapa mais longe**.
- O card termina **ganho (azul-claro)** ou **perdido (rosa, com motivo)**. Cards são **do mês**: saem do quadro na virada;
  exceção (negociação longa): o consultor **leva para o mês seguinte** ou **encerra**.
- **Próximo passo obrigatório** em card aberto (padrão: próximo dia útil); card aberto sem próximo passo conta como
  pendência no ✅. **Remarcar** usa a janela do contato, mas sem data do contato e com as etapas desativadas (nada
  aconteceu); o motivo fica no histórico como "Remarcado" e não conta como contato.
- **O lead nunca morre, só a negociação.** Ao perder, pode agendar a retomada (3 ou 6 meses, vencimento do seguro, outro mês):
  o card novo já nasce no mês escolhido, **na etapa em que parou**, com a cotação (como referência) e um **resumo da negociação
  anterior** (Gemini; sem chave, resumo simples).
- **Jogou para outro mês → dia 1º (útil), sem hora.** O dia 1º é o dia de planejar; os cards ficam lá à vista (sem lembrete).
- **Agenda em dois níveis:** blocos de tempo só no CRM (☀️ presencial 9–12: visita, PAP, retorno presencial; 🏢 escritório
  14–17: ligação, WhatsApp, cotação, vídeo). Follow-up "só com o dia" cai no bloco pela natureza. **Compromisso com hora**
  marcado com a pessoa → botão "Adicionar ao Google Agenda".
- Cards do **mesmo tamanho** (anotação cortada em 2 linhas).
- **Dois ícones:** ✅ atividades (hoje + atrasadas, some ao registrar/remarcar) e 🧭 assistente (mini coach por **regras**, sem IA:
  dia cheio, esfriando, sem próximo passo, cotação vencendo, vistoria parada, mês passado em aberto, ritmo da meta, queda de
  atividade contra a média de 4 semanas). O coach fala de ritmo e organização, nunca de como negociar.
- **Notificações push** no celular: 8h30 (atividades do dia) e 17h (o que falta), seg–sex.
- **Cotação da VALLE pelo link** (checkout.cotacao.me): o app lê plano, valores, veículo, validade (7 dias) e o PDF.
  Status depois da cotação (aceitou, vistoria, venda) é manual. Integração com o PowerCRM fica para o futuro.
- **Painel do consultor** (celular primeiro) e **painel dos gestores** por link secreto e revogável, sem login: produtividade,
  linha do tempo com anotações (menos as "só para mim"), diário e pedidos de apoio. Nunca telefone nem placa.
- **Diário de bordo:** despesas de acompanhamento (combustível, pedágio...) e atividades que não são venda. Reembolso é à parte.
- **Anotações editáveis** no histórico do card. Botão **✨ Formalizar** reescreve a transcrição bruta do áudio em linguagem
  formal (Gemini; sem chave, limpeza simples); o consultor confere antes de salvar e a transcrição original fica guardada.
- **Excluir negociação** (irreversível): aviso + digitar EXCLUIR; apaga o card e o histórico. Toque duplo não cria card
  repetido (trava no app + regra no banco: 2º card em menos de 1 s é descartado).
- IA para texto: **Gemini** (Google), não a Anthropic.

## Onde está
Telas `crm/app/new/` (quadro, agenda, painel, diário, config, gestor); lógica `crm/lib/novo/`; banco `0005`/`0006`.

## Painel novo (dez/2026, decisões do usuário)
- Um velocímetro com filtro por etapa (padrão: Venda concretizada, em placas): mês, meta semanal = mês ÷ 4, diária = semana ÷ 5.
- Funil do mês: Meta, Feito, Esperado até hoje, Projeção no ritmo atual (sem paradas/perdidas).
- Conversões: taxa alvo (Ajustes) × real, com o gargalo destacado. Fontes de captação (entraram → cotação → venda), só do período (sem opção de 3 meses).
- Análise da IA (Gemini) no fim do seu painel: volume de atividade e gargalos; gerada 1×/dia, botão Atualizar. Não vai para os gestores.
- Quadro geral (antes "DRE"): adesões dos veículos vendidos − despesas do diário; projeção se bater a meta e no ritmo atual; perspectiva das abertas do Diagnóstico em diante.
- Cada veículo tem "Adesão (R$)", padrão R$ 400 (editável em Ajustes), já preenchida e editável na negociação.
- Nova origem "Visita à empresa". Painel dos gestores = o mesmo painel + "Resumo do período" em texto (captados PF/PJ e canais, avanços, vendas, perdas, na mesa, despesas) + "Leitura do gestor" (IA lê negociações e anotações do período, anônimas, e escreve como um gestor: perfis dos leads, diferenças entre canais PF/PJ, tendências e uma sugestão leve — exceção pedida pelo usuário à regra de não sugerir; a do mês atual aparece para os gestores, só leitura). A SWOT saiu. A linha do tempo saiu (pedido do usuário, dez/2026).
- Ajustes (dez/2026): coluna "Esperado" com número exato = meta diária (mês ÷ 20) × dias úteis já concluídos (2 dias, 15 placas → 1,5);
  Projeção também exata; Meta e Feito inteiros. Conversões só do período. Período livre De/Até no painel (meta proporcional).
- Card mostra a adesão prevista ("adesão R$ …"); o topo de cada coluna do quadro soma as adesões. "Editar veículos" direto na
  negociação. Painel com botões HOJE / Mês atual / Datas….
- Mover o card de etapa: "Registrar contato / avançar" → "Até onde chegou" (todas as etapas visíveis, sem rolar para o lado).
