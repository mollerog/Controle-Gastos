// Carteira: contas e cartões vindos do banco (Open Finance, via sincronização Pluggy).
// Só leitura: os dados chegam por window.Nuvem.banco = { resumo, movimentos }.
//
// Cartão: as compras ficam aqui, agrupadas por fatura. A fatura fechada é que vira conta
// a pagar (etapa 4); as compras alimentam só os gráficos por categoria.
// Conta corrente: saídas (Pix, débito, boleto, TED) já estão pagas; entradas são receitas.
// Pagamento de fatura e transferência entre contas da mesma pessoa não contam.

let carteiraAba = 'cartoes';        // 'cartoes' | 'contas'
let carteiraCartao = null;          // id do cartão mostrado
let carteiraFatura = null;          // id da fatura escolhida ('aberta' = fatura atual)
let carteiraConta = null;           // id da conta corrente mostrada

// Categorias da Pluggy (em inglês) → nome curto em português. O que não estiver aqui aparece como veio.
const CATEGORIAS_BANCO = {
  'Income': 'Receitas', 'Salary': 'Salário', 'Retirement': 'Aposentadoria', 'Entrepreneurial activities': 'Trabalho autônomo',
  'Government aid': 'Benefícios', 'Non-recurring income': 'Receita eventual', 'Loans and financing': 'Empréstimos',
  'Late payment and overdraft costs': 'Juros e atrasos', 'Interests charged': 'Juros', 'Financing': 'Financiamento',
  'Investments': 'Investimentos', 'Automatic investment': 'Investimentos', 'Fixed income': 'Renda fixa',
  'Mutual funds': 'Fundos', 'Variable income': 'Renda variável', 'Proceeds interests and dividends': 'Rendimentos',
  'Pension': 'Previdência', 'Same person transfer': 'Entre suas contas', 'Transfers': 'Transferências',
  'Transfer - Bank slip': 'Boleto', 'Transfer - Cash': 'Dinheiro', 'Transfer - TED': 'TED', 'Transfer - DOC': 'DOC',
  'Transfer - Internal': 'Transferência', 'Transfer - PIX': 'Pix', 'Third party transfers': 'Transferências',
  'Credit card payment': 'Pagamento de fatura', 'Services': 'Serviços', 'Telecommunications': 'Telefone e internet',
  'Internet': 'Internet', 'Mobile': 'Celular', 'TV': 'TV', 'Education': 'Educação', 'Online courses': 'Cursos',
  'Wellness and fitness': 'Saúde e bem-estar', 'Gyms and fitness centers': 'Academia', 'Wellness': 'Bem-estar',
  'Tickets': 'Ingressos', 'Cinema, theater and concerts': 'Cinema e shows', 'Shopping': 'Compras',
  'Online shopping': 'Compras online', 'Electronics': 'Eletrônicos', 'Pet supplies and vet': 'Pet', 'Clothing': 'Roupas',
  'Kids and toys': 'Crianças', 'Bookstore': 'Livraria', 'Gifts': 'Presentes', 'Digital services': 'Serviços digitais',
  'Gaming': 'Jogos', 'Video streaming': 'Streaming', 'Music streaming': 'Streaming', 'Groceries': 'Mercado',
  'Food and drinks': 'Alimentação', 'Eating out': 'Restaurantes', 'Food delivery': 'Delivery', 'Travel': 'Viagem',
  'Airport and airlines': 'Passagens', 'Accomodation': 'Hospedagem', 'Donations': 'Doações', 'Gambling': 'Apostas',
  'Lottery': 'Loteria', 'Online bet': 'Apostas', 'Taxes': 'Impostos', 'Income taxes': 'Imposto de renda',
  'Bank fees': 'Tarifas', 'Account fees': 'Tarifas', 'Credit card fees': 'Tarifas do cartão', 'Housing': 'Moradia',
  'Rent': 'Aluguel', 'Utilities': 'Contas da casa', 'Water': 'Água', 'Electricity': 'Luz', 'Gas': 'Gás',
  'Healthcare': 'Saúde', 'Dentist': 'Dentista', 'Pharmacy': 'Farmácia', 'Hospital clinics and labs': 'Clínicas e exames',
  'Transportation': 'Transporte', 'Taxi and ride-hailing': 'Táxi e apps', 'Public transportation': 'Transporte público',
  'Automotive': 'Carro', 'Gas stations': 'Combustível', 'Parking': 'Estacionamento', 'Tolls and in vehicle payment': 'Pedágio',
  'Vehicle maintenance': 'Manutenção do carro', 'Insurance': 'Seguros', 'Leisure': 'Lazer', 'Other': 'Outros',
};
const catBanco = c => (c ? CATEGORIAS_BANCO[c] || c : 'Sem categoria');

const METODOS = { PIX: 'Pix', BOLETO: 'Boleto', TED: 'TED', TEF: 'Transferência', DOC: 'DOC', DEBIT: 'Débito', CREDIT: 'Crédito' };

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dataCurta = d => (d ? `${+d.slice(8, 10)} ${MESES_CURTOS[+d.slice(5, 7) - 1]}` : '—');
const mesCurto = d => (d ? `${MESES_CURTOS[+d.slice(5, 7) - 1]}/${d.slice(2, 4)}` : '—');
const hojeISO = () => { const h = new Date(); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`; };
const maisUmMes = d => { const [y, m, dd] = d.split('-').map(Number); const x = new Date(y, m, Math.min(dd, 28)); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${d.slice(8, 10)}`; };
const fmtBanco = v => fmt(Math.abs(v || 0));

// Pagamento da fatura lançado dentro do cartão ("Pagamento recebido"): não é compra nem estorno
const ehPagamentoNoCartao = m => m.valor < 0 && (m.pagFatura || /pagamento recebido|pagamento de fatura|pagamento efetuado/i.test(m.desc || ''));

function dadosBanco() {
  const b = window.Nuvem && window.Nuvem.banco;
  return b && b.resumo ? b : null;
}

// ─── Faturas de um cartão ────────────────────────────────────────
// Fechadas: vêm da Pluggy (/bills). A atual (aberta) é montada com as compras que ainda
// não pertencem a nenhuma fatura fechada.
function faturasDoCartao(cartao, b) {
  const movs = b.movimentos.filter(m => m.conta === cartao.id);
  const fechadas = (b.resumo.faturas || []).filter(f => f.conta === cartao.id)
    .sort((x, y) => String(x.vencimento).localeCompare(String(y.vencimento)));
  const ids = new Set(fechadas.map(f => f.id));
  const lista = fechadas.map(f => ({ ...f, aberta: false, compras: movs.filter(m => m.fatura === f.id) }));

  const soltas = movs.filter(m => !m.fatura || !ids.has(m.fatura));
  let venc = cartao.vencimento;
  while (venc && fechadas.some(f => f.vencimento && f.vencimento >= venc)) venc = maisUmMes(venc);
  if (soltas.length || cartao.vencimento) {
    lista.push({
      id: 'aberta', conta: cartao.id, aberta: true, fechamento: cartao.fechamento, vencimento: venc,
      total: Math.round(soltas.filter(m => !ehPagamentoNoCartao(m)).reduce((s, m) => s + m.valor, 0) * 100) / 100,
      pago: 0, compras: soltas,
    });
  }
  lista.forEach(f => f.compras.sort((x, y) => String(y.data).localeCompare(String(x.data))));
  return lista;
}

function statusFatura(f) {
  if (f.aberta) return { txt: 'Aberta', cls: 'aberta' };
  const total = f.total || 0;
  if (total <= 0 || (f.pago || 0) >= total - 0.01) return { txt: 'Paga', cls: 'paga' };
  if (f.vencimento && f.vencimento < hojeISO()) return { txt: (f.pago > 0 ? 'Paga em parte' : 'Vencida'), cls: 'vencida' };
  return { txt: f.pago > 0 ? 'Paga em parte' : 'Fechada', cls: 'fechada' };
}

// Fatura mostrada ao abrir: a fechada que ainda vai vencer; senão a atual
function faturaPadrao(faturas) {
  const hoje = hojeISO();
  const aPagar = faturas.find(f => !f.aberta && statusFatura(f).cls === 'fechada' && f.vencimento >= hoje);
  return (aPagar || faturas.find(f => f.aberta) || faturas[faturas.length - 1] || {}).id || null;
}

// ─── Tela ────────────────────────────────────────────────────────
function trocarCarteira(aba) {
  carteiraAba = aba;
  renderCarteira();
}

function escolherCartao(id) { carteiraCartao = id; carteiraFatura = null; renderCarteira(); }
function escolherFatura(id) { carteiraFatura = id; renderCarteira(); }
function escolherConta(id) { carteiraConta = id; renderCarteira(); }

function renderCarteira() {
  const raiz = document.getElementById('carteiraConteudo');
  if (!raiz) return;
  document.querySelectorAll('#carteiraSeletor button').forEach(bt =>
    bt.classList.toggle('active', bt.dataset.aba === carteiraAba));
  document.getElementById('carteiraSeletor').style.setProperty('--seg', carteiraAba === 'contas' ? 1 : 0);

  const b = dadosBanco();
  const atual = document.getElementById('carteiraAtualizada');
  if (!b) {
    atual.textContent = '';
    raiz.innerHTML = `<div class="carteira-vazia">
      <div class="carteira-vazia-ic">🏦</div>
      <strong>Nenhum banco conectado</strong>
      <p>Quando um banco estiver conectado pelo Open Finance, suas contas e cartões aparecem aqui sozinhos.</p>
    </div>`;
    return;
  }
  const quando = new Date(b.resumo.atualizadoEm);
  atual.textContent = !isNaN(quando)
    ? 'Atualizado ' + quando.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '';
  raiz.innerHTML = carteiraAba === 'contas' ? htmlContas(b) : htmlCartoes(b);
  const sel = raiz.querySelector('.fatura-chip.active');
  if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'center' });
}

function htmlCartoes(b) {
  const cartoes = (b.resumo.contas || []).filter(c => c.tipo === 'cartao');
  if (!cartoes.length) return '<div class="carteira-vazia"><strong>Nenhum cartão de crédito conectado</strong></div>';
  if (!cartoes.some(c => c.id === carteiraCartao)) carteiraCartao = cartoes[0].id;
  const cartao = cartoes.find(c => c.id === carteiraCartao);

  const visuais = cartoes.map(c => {
    const usado = c.limite != null && c.disponivel != null ? c.limite - c.disponivel : null;
    const pct = c.limite ? Math.max(0, Math.min(100, (usado / c.limite) * 100)) : 0;
    return `<button class="cartao-visual${c.id === carteiraCartao ? ' active' : ''}" onclick="escolherCartao('${esc(c.id)}')">
      <div class="cartao-topo"><span class="cartao-banco">${esc(c.banco || 'Cartão')}</span><span class="cartao-bandeira">${esc(c.bandeira || '')}</span></div>
      <div class="cartao-nome">${esc(c.nome)}</div>
      <div class="cartao-final">•••• ${esc(c.final || '')}</div>
      ${c.limite ? `<div class="cartao-limite">
        <div class="cartao-barra"><span style="width:${pct.toFixed(1)}%"></span></div>
        <div class="cartao-limite-txt"><span>Usado ${fmtBanco(usado)}</span><span>Disponível ${fmtBanco(c.disponivel)}</span></div>
      </div>` : ''}
    </button>`;
  }).join('');

  const faturas = faturasDoCartao(cartao, b);
  if (!faturas.some(f => f.id === carteiraFatura)) carteiraFatura = faturaPadrao(faturas);
  const fatura = faturas.find(f => f.id === carteiraFatura);

  const chips = faturas.map(f => `<button class="fatura-chip${f.id === carteiraFatura ? ' active' : ''}" onclick="escolherFatura('${esc(f.id)}')">
      ${esc(mesCurto(f.vencimento))}<small>${esc(statusFatura(f).txt)}</small></button>`).join('');

  return `<div class="cartoes-carrossel">${visuais}</div>
    ${cartao.limite ? `<div class="cartao-limite-total">Limite total <strong>${fmtBanco(cartao.limite)}</strong></div>` : ''}
    <div class="faturas-chips">${chips}</div>
    ${fatura ? htmlFatura(fatura, b) : '<div class="carteira-vazia"><strong>Sem faturas ainda</strong></div>'}`;
}

function htmlFatura(f, b) {
  const st = statusFatura(f);
  const compras = f.compras.filter(m => !ehPagamentoNoCartao(m));
  const pagamentos = f.compras.filter(ehPagamentoNoCartao);
  // Compras de antes do período sincronizado não vêm da Pluggy: avisa se a soma não fecha
  const soma = compras.reduce((s, m) => s + m.valor, 0);
  const incompleta = !f.aberta && f.total > 0 && Math.abs(soma - f.total) > 0.5;

  const porCat = {};
  compras.filter(m => m.valor > 0).forEach(m => { const c = catBanco(m.cat); porCat[c] = (porCat[c] || 0) + m.valor; });
  const cats = Object.entries(porCat).sort((x, y) => y[1] - x[1]);
  const maior = cats.length ? cats[0][1] : 1;

  const linhas = compras.map(m => `<div class="mov">
      <div class="mov-info">
        <div class="mov-desc">${esc(m.desc)}</div>
        <div class="mov-meta">${esc(dataCurta(m.compra || m.data))} · ${esc(catBanco(m.cat))}${m.parcelas > 1 ? ` · <span class="mov-parcela">${m.parcela}/${m.parcelas}</span>` : ''}</div>
      </div>
      <div class="mov-valor${m.valor < 0 ? ' credito' : ''}">${m.valor < 0 ? '+ ' : ''}${fmtBanco(m.valor)}</div>
    </div>`).join('');

  return `<div class="fatura-card">
      <div class="fatura-topo">
        <span class="fatura-titulo">${f.aberta ? 'Fatura atual' : 'Fatura de ' + esc(mesCurto(f.vencimento))}</span>
        <span class="fatura-status ${st.cls}">${st.txt}</span>
      </div>
      <div class="fatura-total">${fmtBanco(f.total)}</div>
      <div class="fatura-datas">
        <div><label>${f.aberta ? 'Fecha' : 'Fechou'}</label><span>${esc(dataCurta(f.fechamento))}</span></div>
        <div><label>Vence</label><span>${esc(dataCurta(f.vencimento))}${f.aberta ? ' <small>(previsão)</small>' : ''}</span></div>
        ${!f.aberta ? `<div><label>Pago</label><span>${fmtBanco(f.pago)}</span></div>` : ''}
        ${f.minimo ? `<div><label>Mínimo</label><span>${fmtBanco(f.minimo)}</span></div>` : ''}
      </div>
      ${incompleta ? `<p class="fatura-aviso">Parte das compras desta fatura é de antes de ${esc(mesCurto(b.resumo.desde))}, quando a sincronização começou, por isso a lista abaixo não soma o total.</p>` : ''}
    </div>
    ${cats.length ? `<div class="carteira-bloco"><div class="carteira-bloco-titulo">Por categoria</div>
      ${cats.map(([c, v]) => `<div class="cat-barra"><div class="cat-barra-txt"><span>${esc(c)}</span><span>${fmtBanco(v)}</span></div>
        <div class="cat-barra-fundo"><span style="width:${((v / maior) * 100).toFixed(1)}%"></span></div></div>`).join('')}
    </div>` : ''}
    <div class="carteira-bloco"><div class="carteira-bloco-titulo">Compras (${compras.length})</div>
      ${linhas || '<p class="carteira-nada">Nenhuma compra nesta fatura.</p>'}
      ${pagamentos.length ? `<div class="mov-rodape">Pagamentos recebidos: ${fmtBanco(pagamentos.reduce((s, m) => s + m.valor, 0))}</div>` : ''}
    </div>`;
}

// Linha de detalhe: forma de pagamento · categoria (sem repetir) ou a etiqueta de "fora do saldo"
function metaConta(m, tag) {
  const metodo = METODOS[m.metodo] || (m.valor > 0 ? 'Entrada' : 'Saída');
  if (tag) return `${esc(metodo)} · <span class="mov-tag">${tag}</span>`;
  const cat = catBanco(m.cat);
  return esc(cat === metodo || !m.cat ? metodo : `${metodo} · ${cat}`);
}

// Conta corrente: o que conta como entrada/saída de verdade
const contaNoSaldo = m => !m.pagFatura && !m.mesmoTitular;

function htmlContas(b) {
  const contas = (b.resumo.contas || []).filter(c => c.tipo === 'conta');
  if (!contas.length) return '<div class="carteira-vazia"><strong>Nenhuma conta corrente conectada</strong></div>';
  if (!contas.some(c => c.id === carteiraConta)) carteiraConta = contas[0].id;
  const conta = contas.find(c => c.id === carteiraConta);

  const mes = currentMonthKey();
  const movs = b.movimentos.filter(m => m.conta === conta.id && String(m.data).startsWith(mes))
    .sort((x, y) => String(y.data).localeCompare(String(x.data)));
  const entradas = movs.filter(m => contaNoSaldo(m) && m.valor > 0).reduce((s, m) => s + m.valor, 0);
  const saidas = movs.filter(m => contaNoSaldo(m) && m.valor < 0).reduce((s, m) => s + m.valor, 0);

  const contasHtml = contas.map(c => `<button class="conta-visual${c.id === carteiraConta ? ' active' : ''}" onclick="escolherConta('${esc(c.id)}')">
      <span class="conta-banco">${esc(c.banco || 'Banco')}</span>
      <span class="conta-nome">${esc(c.nome)}</span>
      <label>Saldo</label>
      <strong class="conta-saldo${(c.saldo || 0) < 0 ? ' negativo' : ''}">${(c.saldo || 0) < 0 ? '− ' : ''}${fmtBanco(c.saldo)}</strong>
    </button>`).join('');

  const dias = {};
  movs.forEach(m => (dias[m.data] ||= []).push(m));
  const lista = Object.entries(dias).map(([d, ms]) => `<div class="mov-dia">${esc(dataCurta(d))}</div>` + ms.map(m => {
    const fora = !contaNoSaldo(m);
    const tag = m.pagFatura ? 'Pagamento de fatura' : m.mesmoTitular ? 'Entre suas contas' : '';
    return `<div class="mov${fora ? ' fora' : ''}">
      <div class="mov-info">
        <div class="mov-desc">${esc(m.desc)}</div>
        <div class="mov-meta">${metaConta(m, tag)}</div>
      </div>
      <div class="mov-valor${m.valor > 0 ? ' credito' : ''}">${m.valor > 0 ? '+ ' : '− '}${fmtBanco(m.valor)}</div>
    </div>`;
  }).join('')).join('');

  const nomeMes = MONTH_NAMES[currentDate.getMonth()] + ' ' + currentDate.getFullYear();
  const antes = b.resumo.desde && mes < b.resumo.desde.slice(0, 7);

  return `<div class="contas-carrossel">${contasHtml}</div>
    <div class="month-nav">
      <button onclick="changeMonth(-1)" aria-label="Mês anterior"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>
      <span>${esc(nomeMes)}</span>
      <button onclick="changeMonth(1)" aria-label="Próximo mês"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>
    </div>
    <div class="conta-resumo">
      <div><label>Entradas</label><strong class="entrada">+ ${fmtBanco(entradas)}</strong></div>
      <div><label>Saídas</label><strong class="saida">− ${fmtBanco(saidas)}</strong></div>
    </div>
    <div class="carteira-bloco"><div class="carteira-bloco-titulo">Movimentações (${movs.length})</div>
      ${lista || `<p class="carteira-nada">${antes ? 'Este mês é anterior ao início da sincronização.' : 'Nenhuma movimentação neste mês.'}</p>`}
    </div>`;
}

// ─── Integração com o resto do app (saldo, A pagar, gráficos) ────
// Só entram faturas com vencimento a partir deste mês: o que venceu antes já foi lançado à mão.
const BANCO_VALE_DESDE = '2027-01';

// Categoria da Pluggy → categoria padrão do app (o que não casar vai para "Outros")
const GRUPOS_CATEGORIA = {
  'Alimentação': ['Groceries', 'Food and drinks', 'Eating out', 'Food delivery'],
  'Moradia': ['Housing', 'Rent', 'Urban land and building tax', 'Home insurance'],
  'Contas': ['Utilities', 'Water', 'Electricity', 'Gas', 'Telecommunications', 'Internet', 'Mobile', 'TV', 'Services', 'Bank fees', 'Account fees', 'Credit card fees'],
  'Transporte': ['Transportation', 'Taxi and ride-hailing', 'Public transportation', 'Car rental', 'Bicycle', 'Automotive', 'Gas stations', 'Parking', 'Tolls and in vehicle payment', 'Vehicle ownership taxes and fees', 'Vehicle maintenance', 'Traffic tickets', 'Vehicle insurance'],
  'Saúde': ['Healthcare', 'Dentist', 'Pharmacy', 'Optometry', 'Hospital clinics and labs', 'Wellness and fitness', 'Gyms and fitness centers', 'Sports practice', 'Wellness', 'Health insurance'],
  'Lazer': ['Leisure', 'Tickets', 'Stadiums and arenas', 'Landmarks and museums', 'Cinema, theater and concerts', 'Gaming', 'Video streaming', 'Music streaming', 'Digital services', 'Travel', 'Airport and airlines', 'Accomodation', 'Mileage programs', 'Bus tickets', 'Gambling', 'Lottery', 'Online bet'],
  'Educação': ['Education', 'Online courses', 'University', 'School', 'Kindergarten', 'Bookstore', 'Student loan'],
  'Vestuário': ['Clothing'],
};
const CATEGORIA_DO_APP = Object.fromEntries(Object.entries(GRUPOS_CATEGORIA).flatMap(([app, lista]) => lista.map(c => [c, app])));
function categoriaDoApp(catPluggy) {
  const nome = CATEGORIA_DO_APP[catPluggy] || 'Outros';
  return getAllCats('expense').some(c => c.name === nome) ? nome : 'Outros';
}

const chaveMes = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;

// Faturas (de todos os cartões) que vencem no mês y/m (m de 0 a 11), já no formato de lançamento
function _faturasQueVencemEm(y, m) {
  const b = dadosBanco();
  const k = chaveMes(y, m);
  if (!b || k < BANCO_VALE_DESDE) return [];
  const r = [];
  (b.resumo.contas || []).filter(c => c.tipo === 'cartao').forEach(cartao => {
    faturasDoCartao(cartao, b).forEach(f => {
      if (String(f.vencimento || '').slice(0, 7) === k) r.push({ cartao, f });
    });
  });
  return r;
}

// Lançamentos de fatura: contam no saldo do mês e no A pagar (não nos gráficos por categoria)
function faturasDoBanco(y, m) {
  return _faturasQueVencemEm(y, m)
    .filter(({ f }) => !f.aberta || f.total > 0 || f.compras.length)
    .map(({ cartao, f }) => {
      const st = statusFatura(f);
      const total = Math.max(0, f.total || 0);
      return {
        id: `bf-${cartao.id}-${f.id}`,
        desc: `Fatura ${cartao.banco || cartao.nome}${cartao.final ? ' •••• ' + cartao.final : ''}`,
        amount: total, category: 'Cartão de Crédito', type: 'expense', recurrence: 'once',
        year: y, month: m, date: f.vencimento,
        isBanco: true, bancoFatura: true, faturaAberta: !!f.aberta,
        pagoBanco: !f.aberta && st.cls === 'paga',
        pagoParcial: !f.aberta && st.cls !== 'paga' && (f.pago || 0) > 0 ? f.pago : 0,
      };
    });
}

// Compras do cartão no mês da fatura em que caem: alimentam gráficos por categoria e orçamentos.
// (Mesmo mês da fatura, para a soma das categorias bater com o que sai no saldo.)
function comprasDoBanco(y, m) {
  return _faturasQueVencemEm(y, m).flatMap(({ f }) => f.compras
    .filter(c => !ehPagamentoNoCartao(c))
    .map(c => ({
      id: `bc-${c.id}`, desc: c.desc, amount: c.valor, category: categoriaDoApp(c.cat),
      type: 'expense', recurrence: 'once', year: y, month: m, date: c.data,
      isBanco: true, bancoCompra: true,
    })));
}

// ─── Menu "Mais" (Fixas e A receber) ─────────────────────────────
function abrirMenuMais(ev) {
  ev && ev.stopPropagation();
  const menu = document.getElementById('menuMais');
  const abrir = menu.hidden;
  menu.hidden = !abrir;
  document.getElementById('abaMais').setAttribute('aria-expanded', String(abrir));
}
function fecharMenuMais() {
  const menu = document.getElementById('menuMais');
  if (menu && !menu.hidden) { menu.hidden = true; document.getElementById('abaMais').setAttribute('aria-expanded', 'false'); }
}
function irParaMais(tab) {
  fecharMenuMais();
  switchTab(tab, document.getElementById('abaMais'));
  const nomes = { recorrentes: 'Fixas', futuras: 'A receber' };
  document.querySelector('#abaMais span').textContent = nomes[tab] || 'Mais';
}
document.addEventListener('click', e => { if (!e.target.closest('#menuMais')) fecharMenuMais(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharMenuMais(); });
