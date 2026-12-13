// Orçamento por categoria: limite mensal de gasto por categoria de despesa, com aviso
// ao chegar em 80% e ao passar de 100%. Os limites valem para todos os meses.

const ORC_ALERTA = 0.8;   // a partir de 80% do limite: "quase no limite"

// Gasto do mês visualizado em cada categoria de despesa (mesma conta do card "Despesas")
function gastosDoMes() {
  const mapa = {};
  getMonthTransactionsPorCategoria()
    .filter(t => t.type === 'expense' && !t.inactive)
    .forEach(t => { mapa[t.category] = (mapa[t.category] || 0) + (Number(t.amount) || 0); });
  return mapa;
}

// Executa fn como se o mês visualizado fosse ano/mes (as funções de mês usam currentDate)
function _noMes(ano, mes, fn) {
  const antes = currentDate;
  currentDate = new Date(ano, mes, 1);
  try { return fn(); } finally { currentDate = antes; }
}

// Média de gasto da categoria nos 3 meses anteriores ao visualizado (ajuda a escolher o limite)
function mediaUltimos3Meses(categoria) {
  let soma = 0;
  for (let i = 1; i <= 3; i++) {
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
    soma += _noMes(d.getFullYear(), d.getMonth(), () => gastosDoMes()[categoria] || 0);
  }
  return soma / 3;
}

// 0 = dentro do limite, 1 = 80% ou mais, 2 = passou do limite
function nivelOrcamento(gasto, limite) {
  if (!(limite > 0)) return 0;
  if (gasto > limite) return 2;
  return gasto >= limite * ORC_ALERTA ? 1 : 0;
}

function situacaoOrcamentos() {
  const gastos = gastosDoMes();
  return Object.entries(orcamentos)
    .filter(([, limite]) => limite > 0)
    .map(([categoria, limite]) => {
      const gasto = gastos[categoria] || 0;
      return { categoria, limite, gasto, pct: gasto / limite, nivel: nivelOrcamento(gasto, limite) };
    })
    .sort((a, b) => b.pct - a.pct);
}

function renderOrcamentos() {
  const lista = document.getElementById('orcamentoLista');
  if (!lista) return;
  const itens = situacaoOrcamentos();
  const vazio = document.getElementById('orcamentoVazio');
  vazio.style.display = itens.length ? 'none' : '';
  const cats = getAllCats('expense');
  lista.innerHTML = itens.map(o => {
    const icone = (cats.find(c => c.name === o.categoria) || { icon: '📦' }).icon;
    const classe = ['ok', 'alerta', 'estourou'][o.nivel];
    const resto = o.limite - o.gasto;
    const rodape = resto >= 0 ? `restam ${fmt(resto)}` : `passou ${fmt(-resto)}`;
    return `
      <div class="orc-item ${classe}">
        <div class="orc-linha">
          <span class="orc-nome">${esc(icone)} ${esc(o.categoria)}</span>
          <span class="orc-pct">${Math.round(o.pct * 100)}%</span>
        </div>
        <div class="orc-barra"><div style="width:${Math.min(o.pct, 1) * 100}%"></div></div>
        <div class="orc-linha orc-valores">
          <span>${fmt(o.gasto)} de ${fmt(o.limite)}</span>
          <span class="orc-resto">${rodape}</span>
        </div>
      </div>`;
  }).join('');
  const estourados = itens.filter(o => o.nivel === 2).length;
  const badge = document.getElementById('orcamentoBadge');
  badge.textContent = estourados ? `${estourados} estourado${estourados > 1 ? 's' : ''}` : '';
  badge.style.display = estourados ? '' : 'none';
}

// Avisa quando uma categoria sobe de nível no mês visualizado (depois de lançar, editar,
// definir valor variável…). Trocar de mês ou abrir o app não avisa: só guarda a referência.
let _orcReferencia = { mes: null, niveis: {} };
function verificarAlertasOrcamento() {
  const mes = `${currentDate.getFullYear()}-${currentDate.getMonth()}`;
  const itens = situacaoOrcamentos();
  const niveis = Object.fromEntries(itens.map(o => [o.categoria, o.nivel]));
  const anterior = _orcReferencia;
  _orcReferencia = { mes, niveis };
  if (anterior.mes !== mes) return;
  const subiram = itens.filter(o => o.nivel > (anterior.niveis[o.categoria] || 0));
  if (!subiram.length) return;
  const estourou = subiram.some(o => o.nivel === 2);
  const linhas = subiram.map(o =>
    `${o.categoria}: ${fmt(o.gasto)} de ${fmt(o.limite)} (${Math.round(o.pct * 100)}%)`).join('\n');
  avisar(linhas, {
    titulo: estourou ? 'Orçamento estourado' : 'Orçamento quase no limite',
    icone: estourou ? '🚨' : '⚠️',
  });
}

function abrirOrcamentos() {
  const cats = getAllCats('expense');
  // Primeiro as que já têm limite, depois as que mais gastam (média dos últimos 3 meses)
  const linhas = cats.map((c, i) => ({ c, i, media: mediaUltimos3Meses(c.name), tem: orcamentos[c.name] > 0 }))
    .sort((a, b) => (b.tem - a.tem) || (b.media - a.media));
  document.getElementById('orcamentoCampos').innerHTML = linhas.map(({ c, i, media }) => {
    const valor = orcamentos[c.name] > 0 ? orcamentos[c.name] : '';
    return `
      <label class="orc-campo">
        <span class="orc-campo-nome">${esc(c.icon)} ${esc(c.name)}
          <small>${media > 0 ? 'média 3 meses: ' + fmt(media) : 'sem gastos nos últimos 3 meses'}</small>
        </span>
        <input type="number" inputmode="decimal" min="0" step="0.01" placeholder="sem limite"
          data-categoria="${i}" value="${valor}">
      </label>`;
  }).join('');
  document.getElementById('orcamentoModal').style.display = 'flex';
}

function fecharOrcamentos(e) {
  if (e && e.target !== e.currentTarget) return;
  document.getElementById('orcamentoModal').style.display = 'none';
}

async function salvarOrcamentos() {
  const cats = getAllCats('expense');
  const novos = {};
  document.querySelectorAll('#orcamentoCampos input').forEach(inp => {
    const v = parseFloat(String(inp.value).replace(',', '.'));
    if (v > 0) novos[cats[+inp.dataset.categoria].name] = Math.round(v * 100) / 100;
  });
  orcamentos = novos;
  await storageSet(KEYS.orc, JSON.stringify(orcamentos));
  document.getElementById('orcamentoModal').style.display = 'none';
  _orcReferencia = { mes: null, niveis: {} };   // mudar o limite não dispara aviso
  renderOrcamentos();
  verificarAlertasOrcamento();
}
