// Transações do mês, adicionar e excluir
// Transações do mês atual, incluindo recorrentes fixas ainda não lançadas (virtuais).
// incluirFuturasNaoConfirmadas: true para as telas A Pagar / A Receber.
// Situação de uma fixa no mês y/m (m de 0 a 11):
// 'antes'     — mês anterior à criação
// 'ativa'     — vale no mês
// 'encerrada' — desativada: valeu até r.ate (último mês) e não vale mais daí em diante
// 'pausada'   — desativada no app antigo (sem r.ate): aparece riscada em todos os meses
function recNoMes(r, y, m) {
  const cy = r.createdYear ?? 0, cm = r.createdMonth ?? 0;
  if (y < cy || (y === cy && m < cm)) return 'antes';
  if (r.active) return 'ativa';
  if (!r.ate) return 'pausada';
  return (y < r.ate.y || (y === r.ate.y && m <= r.ate.m)) ? 'ativa' : 'encerrada';
}

function _buildMonthTransactions(incluirFuturasNaoConfirmadas) {
  const m = currentDate.getMonth();
  const y = currentDate.getFullYear();
  const all = [...transactions];

  recurrents.forEach(r => {
    if (r.recurrence !== 'fixed') return;
    const situacao = recNoMes(r, y, m);
    if (situacao === 'antes' || situacao === 'encerrada') return;
    if (alreadyExists(r.id, y, m)) return;
    all.push({
      id: `v-${r.id}-${y}-${m}`,
      recId: r.id,
      desc: r.desc,
      amount: r.amount,
      category: r.category,
      type: r.type,
      recurrence: r.recurrence,
      valueType: r.valueType || 'fixed',
      futura: r.futura || false,
      inactive: situacao === 'pausada',
      year: y, month: m,
      date: `${y}-${String(m+1).padStart(2,'0')}-${String(r.day||1).padStart(2,'0')}`,
      isVirtual: true
    });
  });

  // Faturas de cartão vindas do banco (Open Finance)
  if (typeof faturasDoBanco === 'function') all.push(...faturasDoBanco(y, m));

  return all.filter(t => {
    if (t.year !== undefined) return t.year === y && t.month === m && t.type !== 'skip' && (incluirFuturasNaoConfirmadas || !(t.futura && !futurasConf[String(t.id)] && !t.inactive));
    const d = new Date(t.date + 'T12:00:00');
    return d.getMonth() === m && d.getFullYear() === y && t.type !== 'skip' && (incluirFuturasNaoConfirmadas || !(t.futura && !futurasConf[String(t.id)] && !t.inactive));
  });
}

function getMonthTransactions() {
  return _buildMonthTransactions(false);
}

// Para gráficos por categoria e orçamentos: no lugar da fatura do cartão (um valor só),
// entram as compras dela, cada uma na sua categoria. Assim nada é contado duas vezes.
function getMonthTransactionsPorCategoria() {
  const y = currentDate.getFullYear(), m = currentDate.getMonth();
  const compras = typeof comprasDoBanco === 'function' ? comprasDoBanco(y, m) : [];
  return getMonthTransactions().filter(t => !t.bancoFatura).concat(compras);
}

// Igual ao getMonthTransactions mas inclui futuras não confirmadas (para renderFuturas e renderContas)
function getMonthTransactionsIncludingFutura() {
  return _buildMonthTransactions(true);
}

async function addTransaction() {
  const desc = document.getElementById('desc').value.trim();
  const recurrence = document.querySelector('input[name="recurrence"]:checked').value;
  const isVariable = recurrence !== 'once' && currentValueType === 'variable';
  // Read amount from the active row's input
  const amountRaw = isVariable
    ? 0
    : parseFloat((recurrence === 'fixed'
        ? document.getElementById('amountFixed')
        : document.getElementById('amount')).value);
  const amountVariableRaw = parseFloat(document.getElementById('amountVariable').value);
  const category = document.getElementById('category').value;
  const amount = isVariable ? 0 : amountRaw;
  const initialAmount = isVariable && !isNaN(amountVariableRaw) && amountVariableRaw > 0 ? amountVariableRaw : null;

  // ── Validações comuns ──
  if (!desc) {
    showFieldError('desc', 'Informe a descrição.');
    return;
  }
  if (!category) {
    showFieldError('categoryBtn', 'Selecione uma categoria.');
    return;
  }
  if (!isVariable && recurrence !== 'installment' && (!amountRaw || amountRaw <= 0)) {
    showFieldError(recurrence === 'fixed' ? 'amountFixed' : 'amount', 'Informe um valor válido.');
    return;
  }
  if (recurrence === 'installment' && (!amountRaw || amountRaw <= 0)) {
    showFieldError('amount', 'Informe o valor de cada parcela.');
    return;
  }

  const isFutura = currentType === 'income' ? document.getElementById('isFutura').checked : false;

  if (recurrence === 'once') {
    const date = document.getElementById('date').value;
    if (!date) { showFieldError('date', 'Informe a data.'); return; }
    const d = new Date(date + 'T12:00:00');
    transactions.push({ id: Date.now(), desc, amount, date, category, type: currentType, recurrence: 'once', year: d.getFullYear(), month: d.getMonth(), futura: isFutura });

  } else if (recurrence === 'fixed') {
    const dayEl = isVariable ? document.getElementById('dayOfMonthVar') : document.getElementById('dayOfMonth');
    const day = parseInt(dayEl.value);
    if (!day || day < 1 || day > 31) { showFieldError(dayEl.id, 'Informe o dia (1–31).'); return; }
    const recId = Date.now();
    const cy = currentDate.getFullYear();
    const cm = currentDate.getMonth();
    // Variable: amount=0 always (monthly definition); Fixed: use amountRaw
    const recAmount = isVariable ? 0 : amountRaw;
    recurrents.push({ id: recId, desc, amount: recAmount, category, type: currentType, recurrence: 'fixed', day, active: true, valueType: currentValueType, createdYear: cy, createdMonth: cm, futura: isFutura });
    // If initial value provided, save it as a real transaction for the current month
    if (initialAmount !== null) {
      const dateStr = `${cy}-${String(cm+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      transactions.push({
        id: recId + 1,
        recId, desc, amount: initialAmount, category,
        type: currentType, recurrence: 'fixed', valueType: 'variable',
        futura: isFutura,
        year: cy, month: cm, date: dateStr,
        isVirtual: false
      });
    }

  } else if (recurrence === 'installment') {
    const totalParcels = parseInt(document.getElementById('installmentTotal').value);
    const startParcel  = parseInt(document.getElementById('installmentStart').value) || 1;
    const dateVal      = document.getElementById('date').value;

    if (!totalParcels || totalParcels < 2)  { showFieldError('installmentTotal', 'Informe o número de parcelas (mínimo 2).'); return; }
    if (!startParcel || startParcel < 1)    { showFieldError('installmentStart', 'Informe a parcela inicial.'); return; }
    if (startParcel > totalParcels)         { showFieldError('installmentStart', 'Parcela inicial não pode ser maior que o total.'); return; }
    if (!dateVal)                           { showFieldError('date', 'Informe a data da primeira parcela.'); return; }

    const startDate = new Date(dateVal + 'T12:00:00');
    const startY = startDate.getFullYear();
    const startM = startDate.getMonth();
    const startDay = startDate.getDate();
    const installId = Date.now();

    const remaining = totalParcels - startParcel + 1;
    for (let i = 0; i < remaining; i++) {
      const parcelNum = startParcel + i;
      let y = startY, m = startM + i;
      while (m > 11) { m -= 12; y++; }
      const dateStr = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(startDay).padStart(2, '0');
      transactions.push({
        id: installId + i + 1,
        desc: desc + ' (' + parcelNum + '/' + totalParcels + ')',
        amount, category,
        type: currentType,
        recurrence: 'installment',
        installId, parcel: parcelNum, totalParcels,
        year: y, month: m, date: dateStr,
        futura: isFutura
      });
    }

    // Parcelas anteriores à inicial — marcadas como pagas e ocultas
    for (let i = 1; i < startParcel; i++) {
      const txId = installId + 1000 + i;
      pagamentos[String(txId)] = true;
      transactions.push({
        id: txId,
        desc: desc + ' (' + i + '/' + totalParcels + ')',
        amount, category,
        type: currentType,
        recurrence: 'installment',
        installId, parcel: i, totalParcels,
        paid: true,
        year: -1, month: -1,
        date: '1970-01-01'
      });
    }

    document.getElementById('installmentTotal').value = '';
    document.getElementById('installmentStart').value = '1';
  }

  await save();
  document.getElementById('desc').value = '';
  document.getElementById('amount').value = '';
  document.getElementById('amountFixed').value = '';
  document.getElementById('amountVariable').value = '';
  document.getElementById('dayOfMonth').value = '';
  document.getElementById('dayOfMonthVar').value = '';
  await updateAll();
}

function showFieldError(fieldId, msg) {
  const el = document.getElementById(fieldId);
  if (!el) { avisar(msg); return; }
  el.style.borderColor = 'var(--expense)';
  el.style.boxShadow = '0 0 0 2px rgba(255,107,107,0.25)';
  // show tooltip
  const tip = document.createElement('div');
  tip.textContent = msg;
  tip.style.cssText = 'position:absolute;background:var(--expense);color:#fff;font-size:0.65rem;font-family:var(--ui);padding:4px 8px;border-radius:6px;z-index:9999;white-space:nowrap;letter-spacing:.02em;pointer-events:none;margin-top:2px';
  el.parentNode.style.position = 'relative';
  el.parentNode.appendChild(tip);
  setTimeout(() => {
    el.style.borderColor = '';
    el.style.boxShadow = '';
    tip.remove();
  }, 2500);
  el.focus();
}

let _pendingDeleteId = null;
let _pendingRecData = null;

function deleteTransaction(id) {
  const sid = String(id);
  _pendingDeleteId = sid;

  let desc = '', isRecurring = false, subText = '';

  if (sid.startsWith('v-')) {
    // Virtual fixed — from card
    const recId = parseInt(sid.split('-')[1]);
    const rec = recurrents.find(r => r.id === recId);
    desc = rec ? rec.desc : '';
    isRecurring = true;
    subText = 'Fixa — excluir remove de todos os meses.';
  } else {
    const t = transactions.find(t => String(t.id) === sid);
    desc = t ? t.desc : '';
    isRecurring = t && (t.recurrence === 'fixed' || t.recurrence === 'installment' || !!t.recId);
    if (isRecurring) {
      subText = t.recurrence === 'installment'
        ? 'Parcelado — excluir remove todas as parcelas.'
        : 'Fixa — excluir remove de todos os meses.';
    }
  }

  document.getElementById('confirmModalDesc').textContent = desc;
  document.getElementById('confirmModalSub').textContent = subText;
  document.getElementById('confirmModalSub').style.display = subText ? '' : 'none';
  document.getElementById('confirmBtnsOnce').style.display = isRecurring ? 'none' : 'flex';
  document.getElementById('confirmBtnsRecurring').style.display = isRecurring ? 'flex' : 'none';
  document.getElementById('confirmModal').style.display = 'flex';
}

async function confirmSkipMonth() {
  if (!_pendingDeleteId) return;
  const sid = _pendingDeleteId;
  const y = currentDate.getFullYear();
  const m = currentDate.getMonth();

  if (sid.startsWith('v-')) {
    // Virtual — just add skip marker, no real tx to remove
    const recId = parseInt(sid.split('-')[1]);
    transactions.push({ id: Date.now(), recId, desc: '__skip__', amount: 0, type: 'skip', recurrence: 'skip', year: y, month: m, date: `${y}-${String(m+1).padStart(2,'0')}-01` });
  } else {
    const t = transactions.find(t => String(t.id) === sid);
    if (t) {
      const ty = t.year ?? y, tm = t.month ?? m;
      if (t.installId) {
        // Parcelado: remove só esta parcela
        transactions = transactions.filter(tx => String(tx.id) !== sid);
        delete pagamentos[sid];
      } else if (t.recId) {
        // Fixa real: remove a transação e marca skip
        transactions = transactions.filter(tx => String(tx.id) !== sid);
        delete pagamentos[sid];
        delete futurasConf[sid];
        transactions.push({ id: Date.now(), recId: t.recId, desc: '__skip__', amount: 0, type: 'skip', recurrence: 'skip', year: ty, month: tm, date: `${ty}-${String(tm+1).padStart(2,'0')}-01` });
      } else {
        transactions = transactions.filter(tx => String(tx.id) !== sid);
      }
    }
  }

  _pendingDeleteId = null;
  document.getElementById('confirmModal').style.display = 'none';
  await storageSet(KEYS.pag, JSON.stringify(pagamentos));
  await storageSet(KEYS.fut, JSON.stringify(futurasConf));
  await save();
  await updateAll();
}

function closeConfirmModal(e) {
  if (e && e.target !== document.getElementById('confirmModal')) return;
  document.getElementById('confirmModal').style.display = 'none';
  _pendingDeleteId = null;
}

function closeConfirmRecModal(e) {
  if (e && e.target !== document.getElementById('confirmRecModal')) return;
  document.getElementById('confirmRecModal').style.display = 'none';
  _pendingRecData = null;
}

async function confirmDelete() {
  if (!_pendingDeleteId) return;
  const sid = _pendingDeleteId;

  if (sid.startsWith('v-')) {
    // Virtual: delete the entire recurrent permanently
    const recId = parseInt(sid.split('-')[1]);
    recurrents = recurrents.filter(r => r.id !== recId);
    const tied = transactions.filter(t => t.recId === recId).map(t => String(t.id));
    transactions = transactions.filter(t => t.recId !== recId);
    tied.forEach(id => { delete pagamentos[id]; delete futurasConf[id]; });
  } else {
    const t = transactions.find(t => String(t.id) === sid);
    if (t) {
      if (t.installId) {
        transactions = transactions.filter(tx => tx.installId !== t.installId);
      } else if (t.recId) {
        // Delete real tx + entire recurrent
        transactions = transactions.filter(tx => String(tx.id) !== sid);
        delete pagamentos[sid]; delete futurasConf[sid];
        recurrents = recurrents.filter(r => r.id !== t.recId);
        const tied = transactions.filter(tx => tx.recId === t.recId).map(tx => String(tx.id));
        transactions = transactions.filter(tx => tx.recId !== t.recId);
        tied.forEach(id => { delete pagamentos[id]; delete futurasConf[id]; });
      } else {
        transactions = transactions.filter(tx => String(tx.id) !== sid);
        delete pagamentos[sid]; delete futurasConf[sid];
      }
    }
  }

  _pendingDeleteId = null;
  document.getElementById('confirmModal').style.display = 'none';
  await storageSet(KEYS.pag, JSON.stringify(pagamentos));
  await storageSet(KEYS.fut, JSON.stringify(futurasConf));
  await save();
  await updateAll();
}

async function confirmRecSkip() {
  if (!_pendingRecData) return;
  const { recId, y, m } = _pendingRecData;
  transactions.push({ id: Date.now(), recId, desc: '__skip__', amount: 0, type: 'skip', recurrence: 'skip', year: y, month: m, date: `${y}-${String(m+1).padStart(2,'0')}-01` });
  _pendingRecData = null;
  document.getElementById('confirmRecModal').style.display = 'none';
  await save();
  await updateAll();
}

// Excluir uma fixa pela aba Fixas.
// manterHistorico = true: os meses até o atual (ou até quando ela foi desativada) viram lançamentos
// comuns, com o mesmo valor e a mesma marcação de pago/recebido; ela some só daqui para frente.
// manterHistorico = false: apaga a fixa e tudo o que ela lançou, em todos os meses.
async function confirmRecDelete(manterHistorico = true) {
  if (!_pendingRecData) return;
  const { recId } = _pendingRecData;
  const r = recurrents.find(x => x.id === recId);
  if (r && manterHistorico) guardarHistoricoDaFixa(r);
  recurrents = recurrents.filter(x => x.id !== recId);
  const toRemove = transactions.filter(t => t.recId === recId).map(t => String(t.id));
  transactions = transactions.filter(t => t.recId !== recId);
  toRemove.forEach(sid => { delete pagamentos[sid]; delete futurasConf[sid]; });
  _pendingRecData = null;
  document.getElementById('confirmRecModal').style.display = 'none';
  await storageSet(KEYS.pag, JSON.stringify(pagamentos));
  await storageSet(KEYS.fut, JSON.stringify(futurasConf));
  await save();
  await updateAll();
}

function guardarHistoricoDaFixa(r) {
  const hoje = new Date();
  let fimY = hoje.getFullYear(), fimM = hoje.getMonth();
  if (!r.active && r.ate && (r.ate.y < fimY || (r.ate.y === fimY && r.ate.m < fimM))) { fimY = r.ate.y; fimM = r.ate.m; }
  let y = r.createdYear ?? fimY, m = r.createdMonth ?? fimM;
  let n = 0;
  while (y < fimY || (y === fimY && m <= fimM)) {
    if (recNoMes(r, y, m) === 'ativa') {
      const real = transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type !== 'skip');
      const pulado = transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type === 'skip');
      if (real) {
        // Já era um lançamento de verdade: só deixa de ser ligado à fixa (mantém o id e o pago)
        delete real.recId; real.recurrence = 'once'; delete real.valueType; delete real.isVirtual;
      } else if (!pulado && r.amount > 0) {
        const vid = `v-${r.id}-${y}-${m}`;
        const id = Date.now() + (n++) + Math.random();
        transactions.push({
          id, desc: r.desc, amount: r.amount, category: r.category, type: r.type, recurrence: 'once',
          futura: r.futura || false, year: y, month: m,
          date: `${y}-${String(m + 1).padStart(2, '0')}-${String(r.day || 1).padStart(2, '0')}`,
        });
        if (pagamentos[vid]) pagamentos[String(id)] = true;
        if (futurasConf[vid]) futurasConf[String(id)] = true;
        delete pagamentos[vid]; delete futurasConf[vid];
      }
    }
    if (++m > 11) { m = 0; y++; }
  }
}
