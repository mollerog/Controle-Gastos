// Painel inicial: resumos, gráficos, projeção, A Pagar / A Receber
function getAccumulatedBalance() {
  const cy = currentDate.getFullYear();
  const cm = currentDate.getMonth();
  const startY = 2026, startM = 0; // Janeiro 2026

  const monthSet = new Set();
  // Always iterate from Jan/2026 to currentDate
  for (let y = startY; y <= cy; y++) {
    const mStart = (y === startY) ? startM : 0;
    const mEnd   = (y === cy)     ? cm     : 11;
    for (let m = mStart; m <= mEnd; m++) {
      monthSet.add(`${y}-${m}`);
    }
  }

  let totalIncome = 0, totalExpense = 0;
  const savedDate = new Date(currentDate);
  monthSet.forEach(key => {
    const [y, m] = key.split('-').map(Number);
    currentDate = new Date(y, m, 1);
    const txs = getMonthTransactions().filter(t => !t.inactive);

    // Income: only count non-futura OR futura that's been confirmed as received
    totalIncome += txs
      .filter(t => t.type === 'income' && (!t.futura || futurasConf[String(t.id)]))
      .reduce((s, t) => s + t.amount, 0);

    totalExpense += txs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  });
  currentDate = savedDate;

  return { balance: totalIncome - totalExpense, totalIncome, totalExpense, minY: startY, minM: startM };
}

let accDetailVisible = false;
function toggleAccumulatedDetail() {
  accDetailVisible = !accDetailVisible;
  const detail = document.getElementById('accumulatedDetail');
  const chevron = document.getElementById('accumulatedChevron');
  const card = document.getElementById('accumulatedCard');
  if (accDetailVisible) {
    detail.style.maxHeight = detail.scrollHeight + 'px';
    detail.style.opacity = '1';
    chevron.style.transform = 'rotate(180deg)';
    // glow based on balance value
    const { balance } = getAccumulatedBalance();
    card.classList.remove('glow-income', 'glow-expense');
    card.classList.add(balance >= 0 ? 'glow-income' : 'glow-expense');
  } else {
    detail.style.maxHeight = '0';
    detail.style.opacity = '0';
    chevron.style.transform = 'rotate(0deg)';
    card.classList.remove('glow-income', 'glow-expense');
  }
}

function updateAccumulated() {
  const { balance, totalIncome, totalExpense, minY, minM } = getAccumulatedBalance();
  const el = document.getElementById('accumulatedAmt');
  el.textContent = fmt(balance);
  el.style.color = balance >= 0 ? 'var(--income)' : 'var(--expense)';
  document.getElementById('accTotalIncome').textContent  = fmt(totalIncome);
  document.getElementById('accTotalExpense').textContent = fmt(totalExpense);
  const cy = currentDate.getFullYear();
  const cm = currentDate.getMonth();
  const period = 'Jan/2026 → ' + MONTH_SHORT[cm] + '/' + cy;
  document.getElementById('accPeriod').textContent = period;
  // Refresh height and glow if panel is open
  if (accDetailVisible) {
    const detail = document.getElementById('accumulatedDetail');
    detail.style.maxHeight = detail.scrollHeight + 'px';
    const card = document.getElementById('accumulatedCard');
    card.classList.remove('glow-income', 'glow-expense');
    card.classList.add(balance >= 0 ? 'glow-income' : 'glow-expense');
  }
}

function updateSummary() {
  const txs = getMonthTransactions().filter(t => !t.inactive);
  const overdueIncome = getOverdueFuturas().filter(t => futurasConf[String(t.id)]).reduce((s, t) => s + t.amount, 0);
  const income  = txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0) + overdueIncome;
  const expense = txs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const balance = income - expense;

  const balEl  = document.getElementById('balanceAmt');
  const incEl  = document.getElementById('incomesAmt');
  const expEl  = document.getElementById('expensesAmt');

  balEl.textContent = fmt(balance);
  incEl.textContent = fmt(income);
  expEl.textContent = fmt(expense);

  balEl.style.color = balance >= 0 ? 'var(--income)' : 'var(--expense)';
  document.querySelector('.card.balance').classList.toggle('negative', balance < 0);

  const label = MONTH_NAMES[currentDate.getMonth()] + ' ' + currentDate.getFullYear();
  document.getElementById('currentMonthLabel').textContent = label;
  document.getElementById('balanceMonth').textContent = label;
  updateAccumulated();
}

function updateDonut() {
  const txs = getMonthTransactionsPorCategoria().filter(t => t.type === 'expense' && !t.inactive);
  const catMap = {};
  txs.forEach(t => { catMap[t.category] = (catMap[t.category] || 0) + t.amount; });

  const isEmpty = Object.keys(catMap).length === 0;
  const donutCard = document.getElementById('donutChart').closest('.chart-card');
  document.getElementById('donutChart').style.display = isEmpty ? 'none' : '';
  document.getElementById('donutEmpty').style.display = isEmpty ? '' : 'none';
  document.getElementById('donutLegend').innerHTML = '';
  if (isEmpty) {
    donutCard.style.cssText += ';display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:0';
    if (donutChart) { donutChart.destroy(); donutChart = null; }
    return;
  }
  donutCard.style.display = '';
  donutCard.style.flexDirection = '';
  donutCard.style.alignItems = '';
  donutCard.style.justifyContent = '';
  donutCard.style.minHeight = '';

  if (donutChart) donutChart.destroy();
  const ctx = document.getElementById('donutChart').getContext('2d');
  donutChart = new Chart(ctx, {
    type: 'doughnut',
    data: { labels: Object.keys(catMap), datasets: [{ data: Object.values(catMap), backgroundColor: COLORS, borderWidth: 0, hoverOffset: 6 }] },
    options: {
      cutout: '68%',
      maintainAspectRatio: false,
      responsive: false,
      layout: { padding: 20 },
      plugins: {
        legend: { display: false },
        tooltip: {
          position: 'nearest',
          callbacks: { label: c => ' ' + fmt(c.raw) },
          bodyFont: { family: 'Jakarta' },
          backgroundColor: '#18181c',
          borderColor: '#2e2e38',
          borderWidth: 1,
          xAlign: 'center',
          yAlign: 'bottom',
        }
      }
    }
  });

  // Legenda
  const legend = document.getElementById('donutLegend');
  const labels = Object.keys(catMap);
  if (labels.length) {
    legend.innerHTML = labels.map((name, i) =>
      `<div class="legend-item">
        <div class="legend-dot" style="background:${COLORS[i % COLORS.length]}"></div>
        <span>${esc(name)}</span>
      </div>`
    ).join('');
  } else {
    legend.innerHTML = '';
  }
}

function updateIncomeDonut() {
  const txs = getMonthTransactions().filter(t => t.type === 'income' && !t.inactive);
  const catMap = {};
  txs.forEach(t => { catMap[t.category] = (catMap[t.category] || 0) + t.amount; });

  const isEmpty = Object.keys(catMap).length === 0;
  const card = document.getElementById('incomeDonutChart').closest('.chart-card');
  document.getElementById('incomeDonutChart').style.display = isEmpty ? 'none' : '';
  document.getElementById('incomeDonutEmpty').style.display = isEmpty ? '' : 'none';
  document.getElementById('incomeDonutLegend').innerHTML = '';
  if (isEmpty) {
    if (incomeDonutChart) { incomeDonutChart.destroy(); incomeDonutChart = null; }
    return;
  }

  if (incomeDonutChart) incomeDonutChart.destroy();
  const ctx = document.getElementById('incomeDonutChart').getContext('2d');
  const INCOME_COLORS = ['#c8f135','#64b5f6','#81c784','#ffb74d','#e040fb','#4dd0e1','#f06292','#aed581','#ffcc02','#80cbc4'];
  incomeDonutChart = new Chart(ctx, {
    type: 'doughnut',
    data: { labels: Object.keys(catMap), datasets: [{ data: Object.values(catMap), backgroundColor: INCOME_COLORS, borderWidth: 0, hoverOffset: 6 }] },
    options: {
      cutout: '68%',
      maintainAspectRatio: false,
      responsive: false,
      layout: { padding: 20 },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ' ' + fmt(ctx.raw)
          }
        }
      }
    }
  });

  const total = Object.values(catMap).reduce((a,b) => a+b, 0);
  const legend = document.getElementById('incomeDonutLegend');
  Object.entries(catMap)
    .sort((a,b) => b[1]-a[1])
    .forEach(([cat, val], i) => {
      const pct = total > 0 ? Math.round(val/total*100) : 0;
      const div = document.createElement('div');
      div.className = 'legend-item';
      div.innerHTML = `<span class="legend-dot" style="background:${INCOME_COLORS[i % INCOME_COLORS.length]}"></span><span class="legend-label">${esc(cat)}</span><span class="legend-pct">${pct}%</span>`;
      legend.appendChild(div);
    });
}

function updateRanking() {
  const txs = getMonthTransactionsPorCategoria().filter(t => t.type === 'expense' && !t.inactive);
  const rankingList = document.getElementById('rankingList');
  const rankingEmpty = document.getElementById('rankingEmpty');

  if (!txs.length) {
    rankingList.style.display = 'none';
    rankingEmpty.style.display = '';
    return;
  }

  rankingList.style.display = '';
  rankingEmpty.style.display = 'none';

  const sorted = [...txs].sort((a,b) => b.amount - a.amount).slice(0, 3);
  const max = sorted[0].amount;
  const allCats = getAllCats('expense');

  rankingList.innerHTML = sorted.map((t, i) => {
    const cat = allCats.find(c => c.name === t.category) || { icon: '📦' };
    const pct = max > 0 ? (t.amount / max * 100) : 0;
    const medals = ['🥇','🥈','🥉'];
    const medal = medals[i] || `<span style="font-family:var(--ui);font-size:0.65rem;color:var(--muted)">${i+1}</span>`;
    return `
      <div style="display:flex;flex-direction:column;gap:4px">
        <div style="display:flex;align-items:center;gap:0.5rem">
          <span style="font-size:0.9rem;width:20px;text-align:center;flex-shrink:0">${medal}</span>
          <span style="font-size:0.75rem;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(cat.icon)} ${esc(t.desc)}</span>
          <span style="font-family:var(--num);font-size:0.85rem;font-weight:600;color:var(--expense);flex-shrink:0">${fmt(t.amount)}</span>
        </div>
        <div style="height:3px;background:var(--surface2);border-radius:2px;margin-left:28px">
          <div style="height:3px;width:${pct}%;background:var(--expense);border-radius:2px;transition:width 0.4s ease"></div>
        </div>
      </div>`;
  }).join('');
}

function toggleCatBreakdown() {
  const wrap = document.getElementById('categoryBreakdownWrap');
  const chevron = document.getElementById('catBreakdownChevron');
  const open = wrap.style.display === 'none';
  wrap.style.display = open ? '' : 'none';
  chevron.style.transform = open ? 'rotate(180deg)' : '';
}

function updateCategoryBreakdown() {
  const txs = getMonthTransactionsPorCategoria().filter(t => t.type === 'expense');
  const catMap = {};
  txs.forEach(t => { catMap[t.category] = (catMap[t.category] || 0) + t.amount; });
  const total = Object.values(catMap).reduce((s, v) => s + v, 0) || 1;
  const sorted = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
  const el = document.getElementById('categoryBreakdown');
  if (!sorted.length) { el.innerHTML = '<div class="empty-state" style="padding:1rem 0">Sem despesas neste mês</div>'; return; }
  el.innerHTML = sorted.map(([name, val], i) => `
    <div class="cat-row">
      <span class="cat-name">${esc(name)}</span>
      <div class="cat-bar-wrap"><div class="cat-bar" style="width:${(val/total*100).toFixed(1)}%;background:${COLORS[i%COLORS.length]}"></div></div>
      <span class="cat-val">${fmt(val)}</span>
    </div>
  `).join('');
}

function updateBarChart() {
  const months = [], incD = [], expD = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
    months.push(MONTH_SHORT[d.getMonth()]);
    const m = d.getMonth(), y = d.getFullYear();

    // Real transactions — exclude skips and unconfirmed futuras
    const base = transactions.filter(t => {
      const ty = t.year !== undefined ? t.year : new Date(t.date + 'T12:00:00').getFullYear();
      const tm = t.year !== undefined ? t.month : new Date(t.date + 'T12:00:00').getMonth();
      if (ty !== y || tm !== m) return false;
      if (t.type === 'skip') return false;
      if (t.futura && !futurasConf[String(t.id)]) return false; // futura não confirmada
      return true;
    });

    // Add virtual fixed recurrents not yet confirmed as real this month
    recurrents.forEach(r => {
      if (r.recurrence !== 'fixed' || recNoMes(r, y, m) !== 'ativa') return;
      const already = transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type !== 'skip');
      const skipped = transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type === 'skip');
      if (already || skipped) return;
      if (r.futura && !futurasConf[`v-${r.id}-${y}-${m}`]) return; // futura virtual não confirmada
      const amt = (r.valueType === 'variable') ? 0 : r.amount; // variable undefined = 0
      base.push({ type: r.type, amount: amt });
    });
    if (typeof faturasDoBanco === 'function') base.push(...faturasDoBanco(y, m));

    incD.push(base.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0));
    expD.push(base.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0));
  }
  if (barChart) barChart.destroy();
  const ctx = document.getElementById('barChart').getContext('2d');
  barChart = new Chart(ctx, {
    type: 'bar',
    data: { labels: months, datasets: [
      { label: 'Receitas', data: incD, backgroundColor: 'rgba(200,241,53,0.7)', borderRadius: 4, borderSkipped: false },
      { label: 'Despesas', data: expD, backgroundColor: 'rgba(255,107,107,0.7)', borderRadius: 4, borderSkipped: false }
    ]},
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#888', font: { family: 'Jakarta', size: 10 }, boxWidth: 10 } }, tooltip: { callbacks: { label: c => ' ' + fmt(c.raw) }, bodyFont: { family: 'Jakarta' }, backgroundColor: '#18181c', borderColor: '#2e2e38', borderWidth: 1 } },
      scales: {
        x: { ticks: { color: '#666', font: { family: 'Jakarta', size: 10 } }, grid: { color: '#2e2e38' } },
        y: { beginAtZero: true, ticks: { color: '#666', font: { family: 'Jakarta', size: 10 }, callback: v => {
          if (v >= 1000000) return 'R$' + (v/1000000).toFixed(1) + 'M';
          if (v >= 1000) return 'R$' + (v/1000).toFixed(v % 1000 === 0 ? 0 : 1) + 'k';
          return 'R$' + v.toFixed(0);
        }}, grid: { color: '#2e2e38' } }
      }
    }
  });
}

// ─── EVOLUÇÃO DO SALDO (linha 6 meses) ───────────────────────────────────────
let saldoLineChart;
function updateSaldoLine() {
  const labels = [], data = [];
  const refDate = new Date(currentDate);

  for (let i = 5; i >= 0; i--) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1);
    const y = d.getFullYear(), m = d.getMonth();
    labels.push(MONTH_SHORT[m] + '/' + String(y).slice(2));

    // Real transactions for this month
    const real = transactions.filter(t => {
      if (t.type === 'skip') return false;
      const ty = t.year !== undefined ? t.year : new Date(t.date + 'T12:00:00').getFullYear();
      const tm = t.year !== undefined ? t.month : new Date(t.date + 'T12:00:00').getMonth();
      if (ty !== y || tm !== m) return false;
      if (t.inactive) return false;
      if (t.futura && !futurasConf[String(t.id)]) return false;
      return true;
    });

    // Virtual fixed recurrents not yet in real transactions
    const virtuals = [];
    recurrents.forEach(r => {
      if (r.recurrence !== 'fixed' || recNoMes(r, y, m) !== 'ativa') return;
      if (alreadyExists(r.id, y, m)) return;
      if (r.futura && !futurasConf[`v-${r.id}-${y}-${m}`]) return;
      virtuals.push({ type: r.type, amount: r.amount });
    });

    const all = [...real, ...virtuals, ...(typeof faturasDoBanco === 'function' ? faturasDoBanco(y, m) : [])];
    const inc = all.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const exp = all.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    data.push(inc - exp);
  }

  // Trend badge
  const last = data[data.length - 1], prev = data[data.length - 2];
  const badge = document.getElementById('saldoTrendBadge');
  if (prev !== undefined && last !== undefined) {
    const diff = last - prev;
    const positive = diff >= 0;
    badge.textContent = (positive ? '▲ +' : '▼ ') + fmt(Math.abs(diff));
    badge.style.background = positive ? 'rgba(200,241,53,0.12)' : 'rgba(255,107,107,0.12)';
    badge.style.color = positive ? 'var(--income)' : 'var(--expense)';
  } else { badge.textContent = ''; }

  if (saldoLineChart) saldoLineChart.destroy();
  const ctx = document.getElementById('saldoLineChart').getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 140);
  grad.addColorStop(0, 'rgba(200,241,53,0.3)');
  grad.addColorStop(1, 'rgba(200,241,53,0)');
  saldoLineChart = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets: [{ label: 'Saldo', data, borderColor: 'rgba(200,241,53,0.9)', backgroundColor: grad, borderWidth: 2, pointRadius: 3, pointBackgroundColor: 'var(--accent)', tension: 0.4, fill: true }]},
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + fmt(c.raw) }, bodyFont: { family: 'Jakarta' }, backgroundColor: '#18181c', borderColor: '#2e2e38', borderWidth: 1 }},
      scales: {
        x: { ticks: { color: '#666', font: { family: 'Jakarta', size: 9 } }, grid: { color: '#2e2e38' } },
        y: { beginAtZero: true, ticks: { color: '#666', font: { family: 'Jakarta', size: 9 }, callback: v => {
          if (Math.abs(v) >= 1000000) return 'R$' + (v/1000000).toFixed(1) + 'M';
          if (Math.abs(v) >= 1000) return 'R$' + (v/1000).toFixed(v % 1000 === 0 ? 0 : 1) + 'k';
          return 'R$' + v.toFixed(0);
        }, maxTicksLimit: 5 }, grid: { color: '#2e2e38' } }
      }
    }
  });
}

// ─── COMPARATIVO MÊS ANTERIOR ────────────────────────────────────────────────
function updateComparativo() {
  const savedDate = new Date(currentDate);
  const cy = currentDate.getFullYear(), cm = currentDate.getMonth();

  // Current month
  const txsCur = getMonthTransactions().filter(t => !t.inactive);
  const curInc = txsCur.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const curExp = txsCur.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const catCur = {};
  getMonthTransactionsPorCategoria().filter(t => t.type === 'expense' && !t.inactive).forEach(t => { catCur[t.category] = (catCur[t.category] || 0) + t.amount; });

  // Previous month
  currentDate = new Date(cy, cm - 1, 1);
  const txsPrev = getMonthTransactions().filter(t => !t.inactive);
  const prevInc = txsPrev.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const prevExp = txsPrev.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const catPrev = {};
  getMonthTransactionsPorCategoria().filter(t => t.type === 'expense' && !t.inactive).forEach(t => { catPrev[t.category] = (catPrev[t.category] || 0) + t.amount; });
  currentDate = savedDate;

  const diffExp = curExp - prevExp;
  const diffInc = curInc - prevInc;
  const badge = document.getElementById('comparativoBadge');
  badge.textContent = diffExp >= 0 ? `▲ +${fmt(diffExp)} despesas` : `▼ ${fmt(Math.abs(diffExp))} despesas`;
  badge.style.background = diffExp <= 0 ? 'rgba(200,241,53,0.12)' : 'rgba(255,107,107,0.12)';
  badge.style.color      = diffExp <= 0 ? 'var(--income)' : 'var(--expense)';

  const allCats = [...new Set([...Object.keys(catCur), ...Object.keys(catPrev)])];
  const rows = [
    { label: '💰 Receitas', cur: curInc, prev: prevInc, isIncome: true },
    { label: '💸 Despesas', cur: curExp, prev: prevExp, isIncome: false },
    ...allCats.sort((a, b) => (catCur[b] || 0) - (catCur[a] || 0)).slice(0, 4).map(cat => ({
      label: cat, cur: catCur[cat] || 0, prev: catPrev[cat] || 0, isIncome: false, isCat: true
    }))
  ];

  document.getElementById('comparativoList').innerHTML = rows.map(r => {
    const diff = r.cur - r.prev;
    const pct  = r.prev > 0 ? Math.round((diff / r.prev) * 100) : (r.cur > 0 ? 100 : 0);
    const up   = diff > 0;
    const color = r.isIncome ? (up ? 'var(--income)' : 'var(--expense)') : (up ? 'var(--expense)' : 'var(--income)');
    const arrow = diff === 0 ? '─' : (up ? '▲' : '▼');
    return `
      <div style="display:flex;align-items:center;gap:0.5rem">
        <span style="flex:1;font-family:var(--ui);font-size:${r.isCat ? '0.62' : '0.68'}rem;color:${r.isCat ? 'var(--muted)' : 'var(--text)'};${r.isCat ? 'padding-left:0.5rem' : ''}">${esc(r.label)}</span>
        <span style="font-family:var(--ui);font-size:0.62rem;color:var(--muted)">${fmt(r.cur)}</span>
        <span style="font-family:var(--ui);font-size:0.62rem;color:${color};min-width:52px;text-align:right">${arrow} ${Math.abs(pct)}%</span>
      </div>`;
  }).join('');
}

// ─── PROJEÇÃO DO MÊS ─────────────────────────────────────────────────────────
function updateProjecao() {
  const m = currentDate.getMonth(), y = currentDate.getFullYear();

  // Already launched this month (exclui recorrentes virtuais: essas entram em "pendentes" abaixo)
  const txs = getMonthTransactions().filter(t => !t.inactive && !t.isVirtual);
  const realInc = txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const realExp = txs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

  // Pending recurrents not yet real this month
  let projInc = 0, projExp = 0;
  recurrents.filter(r => r.recurrence === 'fixed' && recNoMes(r, y, m) === 'ativa').forEach(r => {
    const already = transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type !== 'skip');
    const skipped = transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type === 'skip');
    if (already || skipped) return;
    const amt = (r.valueType === 'variable') ? 0 : r.amount;
    if (r.type === 'income') projInc += amt;
    else projExp += amt;
  });

  const totalInc = realInc + projInc;
  const totalExp = realExp + projExp;
  const saldo = totalInc - totalExp;
  const positive = saldo >= 0;

  const badge = document.getElementById('projecaoBadge');
  badge.textContent = positive ? '✓ Positivo' : '⚠ Negativo';
  badge.style.background = positive ? 'rgba(200,241,53,0.12)' : 'rgba(255,107,107,0.12)';
  badge.style.color      = positive ? 'var(--income)' : 'var(--expense)';

  const rows = [
    { label: 'Receitas confirmadas', value: realInc,  color: 'var(--income)' },
    { label: 'Receitas pendentes',   value: projInc,  color: 'rgba(200,241,53,0.5)' },
    { label: 'Despesas lançadas',    value: realExp,  color: 'var(--expense)' },
    { label: 'Despesas pendentes',   value: projExp,  color: 'rgba(255,107,107,0.5)' },
  ];

  document.getElementById('projecaoList').innerHTML = rows.map(r => `
    <div style="display:flex;justify-content:space-between;align-items:center">
      <span style="font-family:var(--ui);font-size:0.62rem;color:var(--muted)">${esc(r.label)}</span>
      <span style="font-family:var(--ui);font-size:0.7rem;color:${r.color};font-weight:600">${fmt(r.value)}</span>
    </div>`).join('');

  const el = document.getElementById('projecaoSaldo');
  el.textContent = fmt(saldo);
  el.style.color = positive ? 'var(--income)' : 'var(--expense)';
}

// Linha de conta (A Pagar / A Receber): todas com a mesma altura e o dia sempre visível.
// Grade: [check][ícone][descrição  valor] / [dia · categoria] / [etiquetas]
function contaDia(t) {
  return 'Dia ' + new Date(t.date + 'T12:00:00').getDate().toString().padStart(2, '0');
}
function contaDescricao(t) {
  // "Capital de Giro (2/24)" → "Capital de Giro": a parcela já aparece na etiqueta
  return t.recurrence === 'installment' ? String(t.desc).replace(/\s*\(\d+\/\d+\)\s*$/, '') : t.desc;
}

function recTags(t, extra = '') {
  const rec = t.recurrence || 'once';
  let recTag = '';
  if (rec === 'once')             recTag = '<span class="rec-badge once">1× Única</span>';
  else if (rec === 'fixed')       recTag = '<span class="rec-badge fixed">🔁 Fixa</span>';
  else if (rec === 'installment') {
    const parc = t.parcel && t.totalParcels ? ` ${t.parcel}/${t.totalParcels}` : '';
    recTag = `<span class="rec-badge installment">🗓️ Parcela${parc}</span>`;
  }
  let valTag = '';
  if (rec === 'fixed') {
    valTag = (t.valueType === 'variable')
      ? '<span class="rec-badge variable">✏️ Variável</span>'
      : '<span class="rec-badge val-fixed">💰 Fixo</span>';
  }
  return `<div class="conta-tags">${extra}${recTag}${valTag}</div>`;
}

function getOverdueFuturas() {
  const curY = currentDate.getFullYear();
  const curM = currentDate.getMonth();
  const overdue = [];
  const seen = new Set();

  // Transações reais futura=true (única, parcelada) de meses ANTERIORES ao mês visualizado
  transactions.forEach(t => {
    if (t.type !== 'income') return;
    if (!t.futura) return;
    if (t.paid || t.year === -1) return;
    const origId = String(t.id);
    if (futurasConf[origId] || futurasConf[`overdue-${origId}`]) return;
    const ty = t.year !== undefined ? t.year : new Date(t.date + 'T12:00:00').getFullYear();
    const tm = t.month !== undefined ? t.month : new Date(t.date + 'T12:00:00').getMonth();
    // Mês da transação é anterior ao mês visualizado
    if (ty > curY || (ty === curY && tm >= curM)) return;
    const key = `overdue-${origId}`;
    if (seen.has(key)) return;
    seen.add(key);
    overdue.push({ ...t, id: key, origId, overdue: true, overdueMonth: tm, overdueYear: ty });
  });

  // Recorrentes fixas futura=true de receitas — gera virtual para meses anteriores não confirmados
  recurrents.forEach(r => {
    if (r.recurrence !== 'fixed' || !r.futura || r.type !== 'income') return;
    const startY = r.createdYear ?? curY;
    const startM = r.createdMonth ?? curM;
    const day = r.day || 1;

    let y = startY, m = startM;
    while (y < curY || (y === curY && m < curM)) {
      if (recNoMes(r, y, m) !== 'ativa') { m++; if (m > 11) { m = 0; y++; } continue; }
      const real = transactions.find(tx => tx.recId === r.id &&
        (tx.year !== undefined ? tx.year === y && tx.month === m
          : new Date(tx.date + 'T12:00:00').getFullYear() === y && new Date(tx.date + 'T12:00:00').getMonth() === m)
        && tx.type !== 'skip');
      if (real) {
        const origId = String(real.id);
        const key = `overdue-${origId}`;
        if (!futurasConf[origId] && !futurasConf[key] && !seen.has(key)) {
          seen.add(key);
          overdue.push({ ...real, id: key, origId, overdue: true, overdueMonth: m, overdueYear: y });
        }
      } else {
        const vid = `v-${r.id}-${y}-${m}`;
        const key = `overdue-${vid}`;
        if (!futurasConf[vid] && !futurasConf[key] && !seen.has(key)) {
          seen.add(key);
          overdue.push({
            id: key, origId: vid, recId: r.id, desc: r.desc, amount: r.amount,
            category: r.category, type: 'income', recurrence: r.recurrence,
            futura: true, year: y, month: m,
            date: `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
            isVirtual: true, overdue: true, overdueMonth: m, overdueYear: y
          });
        }
      }
      m++;
      if (m > 11) { m = 0; y++; }
    }
  });

  return overdue;
}

function renderFuturas() {
  const m = currentDate.getMonth();
  const y = currentDate.getFullYear();
  document.getElementById('futurasMonthLabel').textContent = MONTH_NAMES[m] + ' ' + y;

  const allCats = [...getAllCats("income"), ...getAllCats("expense")];

  // Inclui: receitas com futura=true E parcelas de receita do mês
  const futuras = getMonthTransactionsIncludingFutura().filter(t =>
    t.type === 'income' && (t.futura || t.recurrence === 'installment')
  );

  // Receitas atrasadas de meses anteriores
  const overdue = getOverdueFuturas();
  const allFuturas = [...overdue, ...futuras];

  const list = document.getElementById('futurasList');

  if (!allFuturas.length) {
    list.innerHTML = '<div class="empty-contas">Nenhuma entrada futura neste mês</div>';
    document.getElementById('futurasTotal').textContent = fmt(0);
    document.getElementById('futurasConfirmadas').textContent = fmt(0);
    document.getElementById('futurasPendentes').textContent = fmt(0);
    document.getElementById('futurasPercent').textContent = '0%';
    document.getElementById('futurasProgressBar').style.width = '0%';
    return;
  }

  const sorted = [...allFuturas].sort((a, b) => {
    // Atrasadas primeiro, depois pendentes, confirmadas por último
    if (a.overdue && !b.overdue) return -1;
    if (!a.overdue && b.overdue) return 1;
    return (futurasConf[String(a.id)] ? 1 : 0) - (futurasConf[String(b.id)] ? 1 : 0);
  });

  list.innerHTML = sorted.map(t => {
    const cat = allCats.find(c => c.name === t.category) || { icon: '💼' };
    const confirmada = !!futurasConf[String(t.id)];
    const isVariablePending = t.valueType === 'variable' && t.amount === 0;
    const amountDisplay = confirmada
      ? '✓ ' + fmt(t.amount)
      : isVariablePending
        ? '<span style="color:var(--muted);font-size:0.75rem">A definir</span>'
        : '+' + fmt(t.amount);
    const overdueTag = t.overdue
      ? `<span style="font-size:0.6rem;font-family:var(--ui);letter-spacing:.02em;background:rgba(255,165,0,0.12);color:#ffaa00;border:1px solid rgba(255,165,0,0.3);border-radius:20px;padding:0.15rem 0.45rem">⏰ ${MONTH_NAMES[t.overdueMonth]}</span>`
      : '';
    return `
      <div class="conta-item conta-grade ${confirmada ? 'paga' : ''}" style="${t.overdue && !confirmada ? 'border-left:2px solid #ffaa00;padding-left:0.5rem' : ''}">
        <button class="conta-check" onclick="toggleFutura('${t.id}')" ${isVariablePending ? 'disabled style="opacity:0.3"' : ''}>${confirmada ? '✓' : ''}</button>
        <div class="conta-cat-icon">${esc(cat.icon)}</div>
        <div class="conta-desc">${esc(contaDescricao(t))}${t.isVirtual ? ' <span style="font-size:0.6rem;color:var(--muted)">⚡</span>' : ''}</div>
        <div class="conta-amount income" style="${isVariablePending ? 'color:var(--muted)' : confirmada ? '' : t.overdue ? 'color:#ffaa00' : ''}">${amountDisplay}</div>
        <div class="conta-meta"><span class="conta-dia">${contaDia(t)}</span><span class="conta-cat">${esc(t.category)}</span></div>
        ${recTags(t, overdueTag)}
      </div>
    `;
  }).join('');

  const total = allFuturas.reduce((s, t) => s + t.amount, 0);
  const confirmadas = allFuturas.filter(t => futurasConf[String(t.id)]).reduce((s, t) => s + t.amount, 0);
  const pendentes = total - confirmadas;
  const pct = total > 0 ? Math.round((confirmadas / total) * 100) : 0;

  document.getElementById('futurasTotal').textContent = fmt(total);
  document.getElementById('futurasConfirmadas').textContent = fmt(confirmadas);
  document.getElementById('futurasPendentes').textContent = fmt(pendentes);
  document.getElementById('futurasPercent').textContent = pct + '%';
  document.getElementById('futurasProgressBar').style.width = pct + '%';
}

async function toggleFutura(id) {
  const sid = String(id);
  // Para atrasadas, salva com o ID overdue- para não colidir com o mês original
  futurasConf[sid] = !futurasConf[sid];
  if (!futurasConf[sid]) delete futurasConf[sid];
  await storageSet(KEYS.fut, JSON.stringify(futurasConf));
  renderFuturas();
  await updateAll();
}

// Etiquetas da fatura do cartão no A pagar
function tagsFatura(t) {
  let tag;
  if (t.faturaAberta) tag = '<span class="rec-badge fatura-aberta">Prévia · pode mudar</span>';
  else if (t.pagoBanco) tag = '<span class="rec-badge fatura-paga">Paga pelo banco</span>';
  else if (pagamentos[String(t.id)]) tag = '<span class="rec-badge fatura-paga">Paga por você</span>';
  else if (t.pagoParcial) tag = `<span class="rec-badge fatura-parcial">Pago ${fmt(t.pagoParcial)}</span>`;
  else tag = '<span class="rec-badge fatura-fechada">Fatura fechada</span>';
  return `<div class="conta-tags">${tag}</div>`;
}

function renderContas() {
  const m = currentDate.getMonth();
  const y = currentDate.getFullYear();

  // Label do mês
  document.getElementById('contasMonthLabel').textContent = MONTH_NAMES[m] + ' ' + y;

  // Todas as despesas do mês (reais + virtuais de fixas)
  const despesas = getMonthTransactionsIncludingFutura().filter(t => t.type === 'expense' && !t.inactive);

  const allCats = [...getAllCats("income"), ...getAllCats("expense")];
  const list = document.getElementById('contasList');

  if (!despesas.length) {
    list.innerHTML = '<div class="empty-contas">Nenhuma despesa neste mês</div>';
    document.getElementById('contasTotal').textContent = fmt(0);
    document.getElementById('contasPagas').textContent = fmt(0);
    document.getElementById('contasAberto').textContent = fmt(0);
    document.getElementById('contasPercent').textContent = '0%';
    document.getElementById('contasProgressBar').style.width = '0%';
    return;
  }

  // Ordena: em aberto primeiro (do vencimento mais próximo ao mais distante), pagas depois
  // (as pagas mantêm a ordem de antes; empates mantêm a ordem de cadastro)
  const sorted = [...despesas].sort((a, b) => {
    const ap = estaPaga(a) ? 1 : 0;
    const bp = estaPaga(b) ? 1 : 0;
    if (ap !== bp) return ap - bp;
    if (ap) return 0;
    return String(a.date || '').localeCompare(String(b.date || ''));
  });

  list.innerHTML = sorted.map(t => {
    const cat = t.bancoFatura ? { icon: '💳' } : (allCats.find(c => c.name === t.category) || { icon: '📦' });
    const paga = estaPaga(t);
    const isVariablePending = t.valueType === 'variable' && t.amount === 0;
    const amountDisplay = paga
      ? '✓ ' + fmt(t.amount)
      : isVariablePending
        ? '<span style="color:var(--muted);font-size:0.75rem">A definir</span>'
        : '−' + fmt(t.amount);
    return `
      <div class="conta-item conta-grade ${paga ? 'paga' : ''}" id="conta-${t.id}">
        <button class="conta-check" onclick="togglePaga('${t.id}')" ${isVariablePending ? 'disabled style="opacity:0.3"' : t.pagoBanco ? 'disabled title="Pagamento confirmado pelo banco"' : ''}>${paga ? '✓' : ''}</button>
        <div class="conta-cat-icon">${esc(cat.icon)}</div>
        <div class="conta-desc">${esc(contaDescricao(t))}${t.isVirtual ? ' <span style="font-size:0.6rem;color:var(--muted)">⚡</span>' : ''}</div>
        <div class="conta-amount">${amountDisplay}</div>
        <div class="conta-meta"><span class="conta-dia">${contaDia(t)}</span><span class="conta-cat">${esc(t.category)}</span></div>
        ${t.bancoFatura ? tagsFatura(t) : recTags(t)}
      </div>
    `;
  }).join('');

  // Totais
  const total = despesas.reduce((s, t) => s + t.amount, 0);
  const pagas = despesas.filter(estaPaga).reduce((s, t) => s + t.amount, 0);
  const aberto = total - pagas;
  const pct = total > 0 ? Math.round((pagas / total) * 100) : 0;

  document.getElementById('contasTotal').textContent = fmt(total);
  document.getElementById('contasTotal').style.color = 'var(--expense)';
  document.getElementById('contasPagas').textContent = fmt(pagas);
  document.getElementById('contasAberto').textContent = fmt(aberto);
  document.getElementById('contasPercent').textContent = pct + '%';
  document.getElementById('contasProgressBar').style.width = pct + '%';
}

// Paga: marcada à mão ou (fatura do cartão) confirmada pelo banco
function estaPaga(t) {
  return !!pagamentos[String(t.id)] || !!t.pagoBanco;
}

async function togglePaga(id) {
  const sid = String(id);
  pagamentos[sid] = !pagamentos[sid];
  if (!pagamentos[sid]) delete pagamentos[sid];
  await storageSet(KEYS.pag, JSON.stringify(pagamentos));
  renderContas();
  renderRecurrents();
  updateSummary();
  renderTransactions();
}

function updatePendingAlert() {
  const m = currentDate.getMonth();
  const y = currentDate.getFullYear();
  // Count active variable recurrents with no value defined for current month
  const count = recurrents.filter(r =>
    recNoMes(r, y, m) === 'ativa' &&
    r.recurrence === 'fixed' &&
    r.valueType === 'variable' &&
    !transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type !== 'skip')
  ).length;
  const btn = document.getElementById('pendingAlertBtn');
  document.getElementById('pendingAlertCount').textContent = count;
  btn.style.display = count > 0 ? 'flex' : 'none';
}

async function updateAll() {
  await renderRecurringBanners();
  updateSummary();
  renderTransactions();
  updateDonut();
  updateIncomeDonut();
  updateRanking();
  updateCategoryBreakdown();
  updateBarChart();
  updateSaldoLine();
  updateComparativo();
  updateProjecao();
  renderOrcamentos();
  verificarAlertasOrcamento();
  renderContas();
  renderFuturas();
  renderRecurrents();
  renderCarteira();
  updatePendingAlert();
}
