// Listas de transações e recorrentes, banners e edição
function renderTransactions() {
  const list = document.getElementById('transactionList');
  // Usa IncludingFutura para mostrar receitas futuras desde a criação
  let txs = getMonthTransactionsIncludingFutura();

  if (currentFilter === 'fixed') txs = txs.filter(t => t.recurrence === 'fixed');
  else if (currentFilter === 'installment') txs = txs.filter(t => t.recurrence === 'installment');
  else if (currentFilter !== 'all') txs = txs.filter(t => t.type === currentFilter);

  if (currentSearch) txs = txs.filter(t =>
    t.desc.toLowerCase().includes(currentSearch) ||
    (t.category || '').toLowerCase().includes(currentSearch)
  );

  if (currentSort === 'date-desc') txs.sort((a, b) => new Date(b.date) - new Date(a.date));
  else if (currentSort === 'date-asc') txs.sort((a, b) => new Date(a.date) - new Date(b.date));
  else if (currentSort === 'amount-desc') txs.sort((a, b) => b.amount - a.amount);
  else if (currentSort === 'amount-asc') txs.sort((a, b) => a.amount - b.amount);
  else if (currentSort === 'name-asc') txs.sort((a, b) => a.desc.localeCompare(b.desc));

  if (!txs.length) { list.innerHTML = '<div class="empty-state">Nenhuma transação encontrada</div>'; return; }

  const allCats = [...getAllCats("income"), ...getAllCats("expense")];
  list.innerHTML = txs.map(t => {
    const cat = allCats.find(c => c.name === t.category) || { icon: '📦' };
    const dateStr = new Date(t.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
    const futBadge     = t.futura ? '<span class="rec-badge" style="background:rgba(200,241,53,0.12);color:var(--accent);border:1px solid rgba(200,241,53,0.3);vertical-align:middle">📅 Futura</span>' : '';
    const pagoBadge    = (!t.futura && t.type === 'expense' && estaPaga(t)) ? '<span class="rec-badge" style="background:rgba(100,220,120,0.12);color:#4caf50;border:1px solid rgba(100,220,120,0.3);vertical-align:middle">✅ Pago</span>' : '';
    const recebidoBadge = (t.type === 'income' && t.futura && futurasConf[String(t.id)]) ? '<span class="rec-badge" style="background:rgba(100,181,246,0.12);color:var(--fixed);border:1px solid rgba(100,181,246,0.3);vertical-align:middle">💰 Recebido</span>' : '';
    const amtDisplay = t.inactive
      ? '<span style="font-size:0.75rem;color:var(--muted);text-decoration:line-through">' + (t.type === 'income' ? '+' : '−') + fmt(t.amount) + '</span>'
      : (t.valueType === 'variable' && t.amount === 0)
        ? '<span style="font-size:0.75rem;color:var(--muted)">A definir</span>'
        : (t.type === 'income' ? '+' : '−') + fmt(t.amount);

    // — Tags de recorrência e valor —
    const rec = t.recurrence || 'once';
    let recTag = '';
    if (t.bancoFatura)         recTag = `<span class="rec-badge fatura-${t.faturaAberta ? 'aberta' : 'fechada'}">💳 Fatura ${t.faturaAberta ? 'em aberto' : 'fechada'}</span>`;
    else if (rec === 'once')   recTag = '<span class="rec-badge once">1× Única</span>';
    else if (rec === 'fixed')  recTag = '<span class="rec-badge fixed">🔁 Fixa</span>';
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

    const inactiveTag = t.inactive ? '<span class="rec-badge" style="background:rgba(136,136,136,0.1);color:var(--muted);border:1px solid rgba(136,136,136,0.2)">⏸ Pausada</span>' : '';

    return `
      <div class="transaction-item" style="${t.inactive ? 'opacity:0.5;' : ''}">
        <div class="cat-icon">${esc(cat.icon)}</div>
        <div class="transaction-info">
          <div class="transaction-desc">
            <span class="transaction-desc-name" style="${t.inactive ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(t.desc)}</span>${(futBadge || pagoBadge || recebidoBadge) ? `<div class="transaction-desc-badges">${futBadge}${pagoBadge}${recebidoBadge}</div>` : ''}
          </div>
          <div class="transaction-meta">${esc(t.category)}</div>
          <div class="transaction-meta">${dateStr}</div>
          <div style="display:flex;gap:4px;flex-wrap:nowrap;margin-top:4px;overflow:visible;position:relative;z-index:1">${recTag}${valTag}${inactiveTag}</div>
          ${t.note ? `<div class="transaction-note">📝 ${esc(t.note)}</div>` : ''}
        </div>
        <div class="transaction-right">
          <div class="transaction-amount ${t.inactive ? '' : t.type}">${amtDisplay}</div>
          ${t.isBanco ? '<div class="transaction-actions"><span class="rec-badge banco" title="Vem do banco (Open Finance); veja em Carteira">🏦 Banco</span></div>' : `<div class="transaction-actions">
            <button class="btn-edit" onclick="event.stopPropagation();openEditModal('${t.id}')" title="Editar">✎</button>
            <button class="btn-duplicate" onclick="event.stopPropagation();duplicateTransaction('${t.id}')" title="Duplicar">⧉</button>
            <button class="btn-delete" onclick="event.stopPropagation();deleteTransaction('${t.id}')">✕</button>
          </div>`}
        </div>
      </div>
    `;
  }).join('');

  // Adjust badge layout after render
  requestAnimationFrame(adjustDescBadges);
}

function adjustDescBadges() {
  document.querySelectorAll('.transaction-desc').forEach(desc => {
    const nameEl = desc.querySelector('.transaction-desc-name');
    const badgesEl = desc.querySelector('.transaction-desc-badges');
    if (!nameEl || !badgesEl) return;

    const badgeCount = badgesEl.querySelectorAll('.rec-badge').length;

    // Reset first
    desc.classList.remove('badges-newline');

    // Force newline if: 2+ badges OR name is wider than its container (overflowing)
    const nameOverflows = nameEl.scrollWidth > nameEl.clientWidth + 2;
    if (badgeCount >= 2 || nameOverflows) {
      desc.classList.add('badges-newline');
    }
  });
}

async function renderRecurringBanners() {
  const el = document.getElementById('recurringBanners');
  const m = currentDate.getMonth();
  const y = currentDate.getFullYear();
  const mk = currentMonthKey();

  const pendingVariable = recurrents.filter(r => {
    if ((r.valueType || 'fixed') !== 'variable') return false;
    if (r.recurrence !== 'fixed') return false;
    if (recNoMes(r, y, m) !== 'ativa') return false;
    const already = transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type !== 'skip');
    if (already) return false;
    const banKey = `${r.id}-${mk}`;
    return !dismissedBanners.includes(banKey);
  });

  let html = '';
  el.innerHTML = html;
}

async function confirmAllFixed() {
  const m = currentDate.getMonth();
  const y = currentDate.getFullYear();
  recurrents.forEach(r => {
    if ((r.valueType || 'fixed') !== 'fixed') return;
    const applies = r.recurrence === 'fixed' && recNoMes(r, y, m) === 'ativa';
    if (!applies) return;
    const already = transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type !== 'skip');
    if (already) return;
    const day = r.day || 1;
    transactions.push({
      id: Date.now() + Math.random(),
      recId: r.id, desc: r.desc, amount: r.amount, category: r.category,
      type: r.type, recurrence: r.recurrence,
      year: y, month: m,
      date: `${y}-${String(m+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`,
      isVirtual: false
    });
  });
  await save();
  await updateAll();
}

async function confirmVariable(recId) {
  const r = recurrents.find(r => r.id === recId);
  if (!r) return;
  const input = document.getElementById(`var-amt-${recId}`);
  const amount = parseFloat(input ? input.value : '');
  if (!amount || amount <= 0) {
    if (input) { input.style.borderColor = '#ff6b6b'; setTimeout(() => input.style.borderColor = '', 1000); }
    return;
  }
  const m = currentDate.getMonth();
  const y = currentDate.getFullYear();
  const day = r.day || 1;
  transactions.push({
    id: Date.now() + Math.random(),
    recId: r.id, desc: r.desc, amount, category: r.category,
    type: r.type, recurrence: r.recurrence, valueType: 'variable',
    futura: r.futura || false,
    year: y, month: m,
    date: `${y}-${String(m+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`,
    isVirtual: false
  });
  await save();
  await updateAll();
}

async function skipVariable(recId) {
  const m = currentDate.getMonth();
  const y = currentDate.getFullYear();
  transactions.push({ id: Date.now(), recId, desc: '__skip__', amount: 0, type: 'skip', recurrence: 'skip', year: y, month: m, date: `${y}-${String(m+1).padStart(2,'0')}-01` });
  await save();
  await updateAll();
}

async function dismissBanners(kind) {
  const mk = currentMonthKey();
  recurrents.filter(r => !kind || (r.valueType || 'fixed') === kind).forEach(r => {
    const k = `${r.id}-${mk}`;
    if (!dismissedBanners.includes(k)) dismissedBanners.push(k);
  });
  await save();
  renderRecurringBanners();
}

function renderRecurrents() {
  const allCats = [...getAllCats("income"), ...getAllCats("expense")];
  const fixed = recurrents.filter(r => r.recurrence === 'fixed');
  document.getElementById('recurrentesMonthLabel').textContent = MONTH_NAMES[currentDate.getMonth()] + ' ' + currentDate.getFullYear();

  function item(r) {
    const cat = allCats.find(c => c.name === r.category) || { icon: '📦' };
    const vt = r.valueType || 'fixed';
    const amtColor = r.type === 'income' ? 'var(--income)' : 'var(--expense)';

    // Tags — igual às outras abas
    const recTag = '<span class="rec-badge fixed">🔁 Fixa</span>';
    const valTag = vt === 'variable'
      ? '<span class="rec-badge variable">✏️ Variável</span>'
      : '<span class="rec-badge val-fixed">💰 Fixo</span>';

    // Valor do mês
    const m = currentDate.getMonth(), y = currentDate.getFullYear();
    const cy = r.createdYear ?? 0, cm = r.createdMonth ?? 0;
    const inPeriod = !(y < cy || (y === cy && m < cm));
    const applies = recNoMes(r, y, m) === 'ativa' && vt === 'variable' && inPeriod;
    // Look for defined tx regardless of active state
    const definedTx = (vt === 'variable' && inPeriod)
      ? transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type !== 'skip')
      : null;
    const isPending = applies && !definedTx;

    let amtStr;
    if (vt === 'fixed') {
      amtStr = (r.type === 'income' ? '+' : '−') + fmt(r.amount);
    } else if (definedTx) {
      amtStr = (r.type === 'income' ? '+' : '−') + fmt(definedTx.amount);
    } else if (recNoMes(r, y, m) !== 'ativa') {
      amtStr = '<span style="color:var(--muted);font-size:0.72rem;font-family:var(--ui);letter-spacing:.02em">—</span>';
    } else {
      amtStr = '<span style="color:#e040fb;font-size:0.72rem;font-family:var(--ui);letter-spacing:.02em">A definir</span>';
    }

    // Card de input — estilizado com cor variável quando pendente
    const variableInput = isPending ? `
      <div style="margin-top:0.65rem;padding-top:0.65rem;border-top:1px solid rgba(224,64,251,0.25);background:rgba(224,64,251,0.04);border-radius:0 0 10px 10px;margin:-0rem;padding:0.65rem 0 0">
        <div style="font-size:0.58rem;letter-spacing:1.5px;color:#e040fb;margin-bottom:0.5rem;font-family:var(--ui);opacity:0.85">✏️ Definir valor — ${MONTH_NAMES[m]}</div>
        <div style="display:flex;gap:0.5rem;align-items:center">
          <input id="var-amt-${r.id}" type="number" placeholder="0,00" min="0" step="0.01"
            style="flex:1;background:rgba(224,64,251,0.08);border:1px solid rgba(224,64,251,0.35);border-radius:8px;padding:0.6rem 0.75rem;color:var(--text);font-family:var(--ui);font-size:0.85rem;outline:none;box-sizing:border-box;-webkit-appearance:none;-moz-appearance:textfield;appearance:none;">
          <button onclick="confirmVariable(${r.id})"
            style="padding:0.6rem 1rem;background:#e040fb;border:none;border-radius:8px;color:#fff;font-family:var(--ui);font-size:0.7rem;font-weight:700;cursor:pointer;letter-spacing:.03em;white-space:nowrap;flex-shrink:0">
            Definir
          </button>
        </div>
      </div>` : '';

    // Borda esquerda colorida quando pendente
    const pendingStyle = isPending
      ? 'border-left:3px solid #e040fb;padding-left:0.6rem;'
      : '';

    return `
      <div class="conta-item" style="flex-direction:column;align-items:stretch;${pendingStyle}">
        <div style="display:flex;align-items:center;gap:0.75rem">
          <div class="cat-icon" style="width:36px;height:36px;font-size:1.1rem;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:var(--surface2);border-radius:8px;border:1px solid var(--border)">${esc(cat.icon)}</div>
          <div class="conta-info">
            <div class="conta-desc">${esc(r.desc)}</div>
            <div class="conta-meta">${esc(r.category)} · Dia ${r.day || 1}${!r.active && r.ate ? ` · <span class="fixa-encerrada">desativada a partir de ${MONTH_NAMES[(r.ate.m + 1) % 12].toLowerCase()}/${String(r.ate.m === 11 ? r.ate.y + 1 : r.ate.y).slice(2)}</span>` : ''}</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">${recTag}${valTag}</div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:0.4rem;flex-shrink:0">
            <label class="toggle-switch">
              <input type="checkbox" ${r.active ? 'checked' : ''} onchange="toggleRecurrent(${r.id}, this.checked)">
              <span class="toggle-slider"></span>
            </label>
            <div class="conta-amount" style="color:${isPending ? '#e040fb' : amtColor};white-space:nowrap">${amtStr}</div>
          </div>
        </div>
        ${variableInput}
      </div>
    `;
  }

  const fixedExp = fixed.filter(r => r.type === 'expense');
  const fixedInc = fixed.filter(r => r.type === 'income');
  const allFixed = [...fixedExp, ...fixedInc];

  const emptyExp = '<div class="empty-state" style="padding:1rem 0">Nenhuma cadastrada</div>';
  document.getElementById('fixedList').innerHTML = allFixed.length ? allFixed.map(item).join('') : emptyExp;

  // ── Parcelamentos ──
  const installGroups = {};
  transactions.filter(t => t.recurrence === 'installment' && t.installId).forEach(t => {
    if (!installGroups[t.installId]) installGroups[t.installId] = [];
    installGroups[t.installId].push(t);
  });
  const installIds = Object.keys(installGroups);
  const instList = document.getElementById('installmentList');
  if (!installIds.length) {
    instList.innerHTML = '<div class="empty-state" style="padding:1rem 0">Nenhum parcelamento cadastrado</div>';
  } else {
    instList.innerHTML = installIds.map(iid => {
      const allParcels = installGroups[iid].sort((a,b) => a.parcel - b.parcel);
      // Parcelas visíveis (year !== -1) são as que o usuário criou a partir da parcela inicial
      const parcels = allParcels.filter(p => p.year !== -1);
      if (!parcels.length) return '';
      const first = parcels[0]; // menor parcela visível = parcela inicial informada
      const total = first.totalParcels;
      const now = new Date();
      const nowY = now.getFullYear(), nowM = now.getMonth();

      // Parcelas anteriores à inicial já foram pagas implicitamente
      const implicitlyPaid = first.parcel - 1;

      // Parcelas visíveis: meses passados contam automaticamente, atual/futuro só se marcado
      const explicitlyPaid = parcels.filter(p => {
        if (p.paid) return false; // ocultas não contam
        const py = p.year !== undefined ? p.year : new Date(p.date+'T12:00:00').getFullYear();
        const pm = p.month !== undefined ? p.month : new Date(p.date+'T12:00:00').getMonth();
        const isPast = py < nowY || (py === nowY && pm < nowM);
        if (isPast) return true;
        const sid = String(p.id);
        return first.type === 'income' ? !!futurasConf[sid] : !!pagamentos[sid];
      }).length;

      const paid = implicitlyPaid + explicitlyPaid;
      const remaining = total - paid;

      // Calcula valores reais somando cada parcela (respeita edições individuais)
      const totalAmt = parcels.reduce((s,p) => s + p.amount, 0)
        + (implicitlyPaid * first.amount); // parcelas implícitas usam valor da primeira
      const paidParcels = parcels.filter(p => {
        const py = p.year !== undefined ? p.year : new Date(p.date+'T12:00:00').getFullYear();
        const pm = p.month !== undefined ? p.month : new Date(p.date+'T12:00:00').getMonth();
        const isPast = py < nowY || (py === nowY && pm < nowM);
        if (isPast) return true;
        const sid = String(p.id);
        return first.type === 'income' ? !!futurasConf[sid] : !!pagamentos[sid];
      });
      const paidAmt = paidParcels.reduce((s,p) => s + p.amount, 0)
        + (implicitlyPaid * first.amount);
      const remainingAmt = totalAmt - paidAmt;

      // Valor da parcela do mês atual (pode ter sido editado)
      const currentParcel = parcels.find(p => {
        const py = p.year !== undefined ? p.year : new Date(p.date+'T12:00:00').getFullYear();
        const pm = p.month !== undefined ? p.month : new Date(p.date+'T12:00:00').getMonth();
        return py === currentDate.getFullYear() && pm === currentDate.getMonth();
      });
      const currentParcelAmt = currentParcel ? currentParcel.amount : first.amount;

      const cat = allCats.find(c => c.name === first.category) || { icon: '📦' };
      const color = first.type === 'income' ? 'var(--income)' : 'var(--expense)';
      const pct = Math.round((paid / total) * 100);
      const descBase = first.desc.replace(/ \(\d+\/\d+\)$/, '');
      return `
        <div class="recurring-item" style="flex-direction:column;align-items:stretch;gap:0.5rem">
          <div style="display:flex;align-items:center;gap:0.75rem">
            <div class="cat-icon">${esc(cat.icon)}</div>
            <div style="flex:1">
              <div class="ri-desc">${esc(descBase)}</div>
              <div class="ri-meta">${esc(first.category)} · ${fmt(currentParcelAmt)}/parcela · ${fmt(totalAmt)} total</div>
            </div>
            <div style="text-align:right">
              <div style="font-family:var(--num);font-size:1rem;font-weight:600;color:${color}">${paid}/${total}</div>
              <div style="font-size:0.62rem;color:var(--muted);letter-spacing:.02em">${remaining} restante(s)</div>
            </div>
          </div>
          <div style="background:var(--surface2);border-radius:4px;height:4px;overflow:hidden">
            <div style="height:100%;width:${pct}%;background:${color};border-radius:4px;transition:width 0.4s"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:0.65rem;color:var(--muted);font-family:var(--ui)">
            <span>Pago: ${fmt(paidAmt)}</span>
            <span>Restante: ${fmt(remainingAmt)}</span>
          </div>
        </div>`;
    }).join('');
  }

  const m = currentDate.getMonth();
  const y = currentDate.getFullYear();

  // Helper: get effective amount for a recurrent this month (variable uses defined tx if exists)
  function effectiveAmount(r) {
    if ((r.valueType || 'fixed') === 'fixed') return r.amount;
    const tx = transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type !== 'skip');
    return tx ? tx.amount : 0;
  }

  // Installment amounts for current month
  const instExpMonth = transactions.filter(t => t.recurrence === 'installment' && t.type === 'expense' && t.year === y && t.month === m).reduce((s,t) => s+t.amount, 0);
  const instIncMonth = transactions.filter(t => t.recurrence === 'installment' && t.type === 'income'  && t.year === y && t.month === m).reduce((s,t) => s+t.amount, 0);
  const instExpCount = transactions.filter(t => t.recurrence === 'installment' && t.type === 'expense' && t.year === y && t.month === m).length;
  const instIncCount = transactions.filter(t => t.recurrence === 'installment' && t.type === 'income'  && t.year === y && t.month === m).length;

  const totalFixed    = recurrents.filter(r => recNoMes(r, y, m) === 'ativa' && r.recurrence === 'fixed' && r.type === 'expense').reduce((s, r) => s + effectiveAmount(r), 0);
  const pendingVarExp = recurrents.filter(r => recNoMes(r, y, m) === 'ativa' && r.recurrence === 'fixed' && r.type === 'expense' && r.valueType === 'variable' && !transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type !== 'skip')).length;
  document.getElementById('fixedSummary').innerHTML = `
    <div style="font-family:var(--num);font-size:1.8rem;font-weight:600;color:var(--expense)">${fmt(totalFixed + instExpMonth)}</div>
    <div style="font-size:0.65rem;color:var(--muted);margin-top:4px;letter-spacing:.03em">em despesas fixas + parcelas este mês</div>
    ${pendingVarExp > 0 ? `<div style="font-size:0.65rem;color:#e040fb;margin-top:6px;letter-spacing:.03em">+ ${pendingVarExp} conta(s) variável a definir</div>` : ''}
    ${instExpCount > 0 ? `<div style="font-size:0.65rem;color:var(--muted);margin-top:4px;letter-spacing:.03em">${instExpCount} parcela(s): ${fmt(instExpMonth)}</div>` : ''}
  `;

  const totalFixedIncome    = recurrents.filter(r => recNoMes(r, y, m) === 'ativa' && r.recurrence === 'fixed' && r.type === 'income').reduce((s, r) => s + effectiveAmount(r), 0);
  const pendingVarInc = recurrents.filter(r => recNoMes(r, y, m) === 'ativa' && r.recurrence === 'fixed' && r.type === 'income' && r.valueType === 'variable' && !transactions.find(t => t.recId === r.id && t.year === y && t.month === m && t.type !== 'skip')).length;
  document.getElementById('fixedIncomeSummary').innerHTML = `
    <div style="font-family:var(--num);font-size:1.8rem;font-weight:600;color:var(--income)">${fmt(totalFixedIncome + instIncMonth)}</div>
    <div style="font-size:0.65rem;color:var(--muted);margin-top:4px;letter-spacing:.03em">em receitas fixas + parcelas este mês</div>
    ${pendingVarInc > 0 ? `<div style="font-size:0.65rem;color:#e040fb;margin-top:6px;letter-spacing:.03em">+ ${pendingVarInc} entrada(s) variável a definir</div>` : ''}
    ${instIncCount > 0 ? `<div style="font-size:0.65rem;color:var(--muted);margin-top:4px;letter-spacing:.03em">${instIncCount} parcela(s): ${fmt(instIncMonth)}</div>` : ''}
  `;

  const ie = recurrents.filter(r => recNoMes(r, y, m) === 'ativa' && r.type === 'expense' && r.recurrence === 'fixed').reduce((s,r) => s+r.amount, 0) + instExpMonth;
  const ii = recurrents.filter(r => recNoMes(r, y, m) === 'ativa' && r.type === 'income'  && r.recurrence === 'fixed').reduce((s,r) => s+r.amount, 0) + instIncMonth;
  document.getElementById('currentMonthImpact').innerHTML = `
    <div style="font-size:0.65rem;color:var(--muted);letter-spacing:.07em;margin-bottom:0.5rem">${MONTH_NAMES[m]}</div>
    <div style="display:flex;justify-content:space-between;margin-bottom:0.35rem">
      <span style="font-size:0.75rem;color:var(--muted)">Despesas fixas + parcelas</span>
      <span style="font-family:var(--num);color:var(--expense)">${fmt(ie)}</span>
    </div>
    <div style="display:flex;justify-content:space-between">
      <span style="font-size:0.75rem;color:var(--muted)">Receitas fixas + parcelas</span>
      <span style="font-family:var(--num);color:var(--income)">${fmt(ii)}</span>
    </div>
  `;
}

// Desativar uma fixa: ela continua valendo até o mês atual (o que já passou fica como está)
// e deixa de aparecer a partir do mês seguinte. Reativar: volta a valer em todos os meses.
async function toggleRecurrent(id, active) {
  const r = recurrents.find(r => r.id === id);
  if (!r) return;
  r.active = active;
  if (active) {
    delete r.ate;
    // Lançamentos riscados pela versão antiga (que pausava todos os meses) voltam a contar
    transactions.forEach(t => { if (t.recId === id) delete t.inactive; });
  } else {
    const hoje = new Date();
    r.ate = { y: hoje.getFullYear(), m: hoje.getMonth() };
  }
  await save();
  renderRecurrents();
  updateAll();
}

async function deleteRecurrent(id) {
  const rec = recurrents.find(r => r.id === id);
  _pendingRecData = { recId: id, fromRecurrentTab: true };
  document.getElementById('confirmRecDesc').textContent = rec ? rec.desc : '';
  // For recurrents tab, only show "Remover" option — hide skip
  document.getElementById('confirmRecModal').style.display = 'flex';
}

let editingId = null;
let editType = 'expense';

function openEditModal(id) {
  const sid = String(id);
  let t, isVirtualEdit = false;

  if (sid.startsWith('v-')) {
    const parts = sid.split('-');
    const recId = parseInt(parts[1]);
    const rec = recurrents.find(r => r.id === recId);
    if (!rec) return;
    t = {
      id: sid,
      desc: rec.desc,
      amount: rec.amount,
      date: `${currentDate.getFullYear()}-${String(currentDate.getMonth()+1).padStart(2,'0')}-${String(rec.day||1).padStart(2,'0')}`,
      category: rec.category,
      type: rec.type,
      recurrence: rec.recurrence,
      valueType: rec.valueType || 'fixed',
      day: rec.day || 1,
      note: rec.note || ''
    };
    isVirtualEdit = true;
  } else {
    t = transactions.find(t => String(t.id) === sid);
    if (!t) return;
  }

  editingId = sid;
  editType = t.type;
  window._editIsVirtual = isVirtualEdit;
  window._editRecurrence = t.recurrence || 'once';
  window._editValueType = t.valueType || 'fixed';

  populateEditCategorySelect(t.type);
  document.getElementById('editDesc').value = t.desc;
  document.getElementById('editNote').value = t.note || '';

  // Lock type buttons
  const btnIncome  = document.getElementById('editBtnIncome');
  const btnExpense = document.getElementById('editBtnExpense');
  btnIncome.className  = t.type === 'income'  ? 'active-income'  : '';
  btnExpense.className = t.type === 'expense' ? 'active-expense' : '';
  btnIncome.disabled = btnExpense.disabled = true;
  btnIncome.style.opacity  = t.type === 'income'  ? '1' : '0.3';
  btnExpense.style.opacity = t.type === 'expense' ? '1' : '0.3';
  btnIncome.style.cursor = btnExpense.style.cursor = 'default';

  // Recurrence & value type — show for all transactions
  const isFixed = t.recurrence === 'fixed';
  document.getElementById('editRecurrenceGroup').style.display = '';
  document.getElementById('editValueTypeGroup').style.display = isFixed ? '' : 'none';
  _refreshEditRecurrenceButtons(t.recurrence || 'once');
  _refreshEditValueTypeButtons(t.valueType || 'fixed');

  // Date vs day field
  const isVariable = (t.valueType || 'fixed') === 'variable';
  document.getElementById('editDateGroup').style.display = isFixed ? 'none' : '';
  document.getElementById('editDayGroup').style.display = isFixed ? '' : 'none';
  document.getElementById('editAmountGroup').style.display = (isFixed && isVariable) ? 'none' : '';
  document.getElementById('editVariableAmountGroup').style.display = (isFixed && isVariable) ? '' : 'none';

  // Populate variable amount with current month's defined value if exists
  if (isFixed && isVariable) {
    const m = currentDate.getMonth(), y = currentDate.getFullYear();
    const recId = t.recId || (sid.startsWith('v-') ? parseInt(sid.split('-')[1]) : null);
    const definedTx = recId ? transactions.find(tx => tx.recId === recId && tx.year === y && tx.month === m && tx.type !== 'skip') : null;
    document.getElementById('editVariableAmount').value = definedTx ? definedTx.amount : '';
  }

  if (isFixed) {
    document.getElementById('editDay').value = t.day || new Date(t.date + 'T12:00:00').getDate();
  } else {
    document.getElementById('editDate').value = t.date;
  }
  document.getElementById('editAmount').value = t.amount || '';

  setTimeout(() => { document.getElementById('editCategory').value = t.category; }, 0);
  document.getElementById('editModal').style.display = 'flex';
}

function _refreshEditRecurrenceButtons(rec) {
  ['once','fixed','installment'].forEach(r => {
    const btn = document.getElementById('editRec' + r.charAt(0).toUpperCase() + r.slice(1));
    if (!btn) return;
    const isActive = r === rec;
    btn.style.background = isActive ? 'var(--accent)' : 'var(--surface2)';
    btn.style.color = isActive ? '#000' : 'var(--muted)';
    btn.style.borderColor = isActive ? 'var(--accent)' : 'var(--border)';
    btn.style.fontWeight = isActive ? '700' : '400';
  });
}

function _refreshEditValueTypeButtons(vt) {
  const btnFixed    = document.getElementById('editVtFixed');
  const btnVariable = document.getElementById('editVtVariable');
  if (!btnFixed || !btnVariable) return;
  const fixedActive = vt === 'fixed';
  const varActive   = vt === 'variable';
  btnFixed.style.background  = fixedActive ? 'var(--fixed)' : 'var(--surface2)';
  btnFixed.style.color       = fixedActive ? '#000'         : 'var(--muted)';
  btnFixed.style.borderColor = fixedActive ? 'var(--fixed)' : 'var(--border)';
  btnFixed.style.fontWeight  = fixedActive ? '700'          : '400';
  btnVariable.style.background  = varActive ? '#e040fb'     : 'var(--surface2)';
  btnVariable.style.color       = varActive ? '#fff'        : 'var(--muted)';
  btnVariable.style.borderColor = varActive ? '#e040fb'     : 'var(--border)';
  btnVariable.style.fontWeight  = varActive ? '700'         : '400';
}

function setEditRecurrence(rec) {
  window._editRecurrence = rec;
  _refreshEditRecurrenceButtons(rec);
  const isFixed = rec === 'fixed';
  document.getElementById('editValueTypeGroup').style.display = isFixed ? '' : 'none';
  document.getElementById('editDateGroup').style.display = isFixed ? 'none' : '';
  document.getElementById('editDayGroup').style.display = isFixed ? '' : 'none';
  document.getElementById('editAmount').style.display = (isFixed && window._editValueType === 'variable') ? 'none' : '';
}

function setEditValueType(vt) {
  window._editValueType = vt;
  _refreshEditValueTypeButtons(vt);
  const isVariable = vt === 'variable';
  document.getElementById('editAmountGroup').style.display = isVariable ? 'none' : '';
  document.getElementById('editVariableAmountGroup').style.display = isVariable ? '' : 'none';
}

function closeEditModal(e) {
  if (e && e.target !== document.getElementById('editModal')) return;
  document.getElementById('editModal').style.display = 'none';
  editingId = null;
  window._editIsVirtual = false;
  // Re-enable type buttons
  ['editBtnIncome','editBtnExpense'].forEach(id => {
    const b = document.getElementById(id);
    b.disabled = false; b.style.opacity = '1'; b.style.cursor = 'pointer';
  });
}

function setEditType(type) {
  if (document.getElementById('editBtnIncome').disabled) return; // locked during edit
  editType = type;
  document.getElementById('editBtnIncome').className  = type === 'income'  ? 'active-income'  : '';
  document.getElementById('editBtnExpense').className = type === 'expense' ? 'active-expense' : '';
  populateEditCategorySelect(type);
}

function populateEditCategorySelect(type) {
  const sel = document.getElementById('editCategory');
  const prev = sel.value;
  sel.innerHTML = '';
  [...getAllCats("income"), ...getAllCats("expense")].forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.name;
    opt.textContent = c.icon + ' ' + c.name;
    sel.appendChild(opt);
  });
  sel.value = prev;
}

async function saveEdit() {
  const desc     = document.getElementById('editDesc').value.trim();
  const amount   = parseFloat(document.getElementById('editAmount').value);
  const date     = document.getElementById('editDate').value;
  const category = document.getElementById('editCategory').value;
  const note     = document.getElementById('editNote').value.trim() || undefined;
  const newRec   = window._editRecurrence || 'once';
  const newVt    = window._editValueType || 'fixed';
  const variableMonthAmt = parseFloat(document.getElementById('editVariableAmount').value);

  if (!desc) return;

  // Se é parcela e o valor mudou, pergunta o escopo
  if (!window._editIsVirtual) {
    const t = transactions.find(t => String(t.id) === String(editingId));
    if (t && t.recurrence === 'installment' && !isNaN(amount) && amount > 0 && amount !== t.amount) {
      // Guarda dados pendentes e abre modal de escopo
      window._pendingEditData = { desc, amount, date, category, note, newRec, newVt };
      const parcelInfo = t.parcel && t.totalParcels ? `Parcela ${t.parcel}/${t.totalParcels}` : 'Parcela';
      document.getElementById('installmentScopeDesc').textContent =
        `"${esc(t.desc)}" — ${parcelInfo}. Aplicar novo valor de ${fmt(amount)} em:`;
      document.getElementById('installmentScopeModal').style.display = 'flex';
      return;
    }
  }

  await _doSaveEdit({ desc, amount, date, category, note, newRec, newVt, variableMonthAmt });
}

async function confirmInstallmentScope(scope) {
  document.getElementById('installmentScopeModal').style.display = 'none';
  const d = window._pendingEditData;
  if (!d) return;
  const variableMonthAmt = parseFloat(document.getElementById('editVariableAmount').value);

  if (scope === 'single') {
    // Edita só esta parcela
    await _doSaveEdit({ ...d, variableMonthAmt });
  } else if (scope === 'forward') {
    // Edita esta e as próximas (mesma installId)
    const t = transactions.find(tx => String(tx.id) === String(editingId));
    if (t && t.installId) {
      const currentParcel = t.parcel || 0;
      transactions.forEach(tx => {
        if (tx.installId === t.installId && (tx.parcel || 0) >= currentParcel) {
          tx.amount = d.amount;
          if (d.desc !== t.desc) tx.desc = d.desc.replace(/\(\d+\/\d+\)$/, '').trim() + (tx.desc.match(/\(\d+\/\d+\)$/) ? ' ' + tx.desc.match(/\(\d+\/\d+\)$/)[0] : '');
          tx.category = d.category;
          if (d.note !== undefined) tx.note = d.note;
        }
      });
    }
    await _doSaveEdit({ ...d, variableMonthAmt });
  }
  window._pendingEditData = null;
}

async function _doSaveEdit({ desc, amount, date, category, note, newRec, newVt, variableMonthAmt }) {
  if (window._editIsVirtual) {
    const sid   = String(editingId);
    const parts = sid.split('-');
    const recId = parseInt(parts[1]);
    const rec   = recurrents.find(r => r.id === recId);
    if (rec) {
      rec.desc      = desc;
      rec.amount    = (newVt === 'variable') ? 0 : (isNaN(amount) ? 0 : amount);
      rec.category  = category;
      rec.note      = note;
      rec.recurrence = newRec;
      rec.valueType  = newVt;
      const dayVal = parseInt(document.getElementById('editDay').value);
      if (dayVal && dayVal >= 1 && dayVal <= 31) rec.day = dayVal;

      if (newVt === 'variable' && !isNaN(variableMonthAmt) && variableMonthAmt > 0) {
        const m = currentDate.getMonth(), y = currentDate.getFullYear();
        const existingTx = transactions.find(tx => tx.recId === rec.id && tx.year === y && tx.month === m && tx.type !== 'skip');
        if (existingTx) {
          existingTx.amount = variableMonthAmt;
        } else {
          transactions.push({
            id: Date.now() + Math.random(),
            recId: rec.id, desc: rec.desc, amount: variableMonthAmt,
            category: rec.category, type: rec.type, recurrence: rec.recurrence,
            valueType: 'variable', futura: rec.futura || false,
            year: y, month: m,
            date: `${y}-${String(m+1).padStart(2,'0')}-${String(rec.day||1).padStart(2,'0')}`,
            isVirtual: false
          });
        }
      }
    }
  } else {
    const t = transactions.find(t => String(t.id) === String(editingId));
    if (!t) return;
    const isFixedEdit = newRec === 'fixed';
    const dayVal = parseInt(document.getElementById('editDay').value);

    if (t.recId) {
      const rec = recurrents.find(r => r.id === t.recId);
      if (rec) {
        rec.desc      = desc;
        rec.amount    = (newVt === 'variable') ? 0 : (isNaN(amount) ? 0 : amount);
        rec.category  = category;
        rec.note      = note;
        rec.recurrence = newRec;
        rec.valueType  = newVt;
        if (dayVal && dayVal >= 1 && dayVal <= 31) rec.day = dayVal;
      }
    }

    t.desc      = desc;
    t.recurrence = newRec;
    t.valueType  = newVt;
    t.category  = category;
    t.note      = note;

    if (isFixedEdit && newVt === 'variable') {
      if (!isNaN(variableMonthAmt) && variableMonthAmt > 0) t.amount = variableMonthAmt;
      if (dayVal && dayVal >= 1 && dayVal <= 31) {
        t.day = dayVal;
        t.date = `${t.year || currentDate.getFullYear()}-${String((t.month ?? currentDate.getMonth())+1).padStart(2,'0')}-${String(dayVal).padStart(2,'0')}`;
      }
    } else if (isFixedEdit) {
      if (!isNaN(amount) && amount > 0) t.amount = amount;
      if (dayVal && dayVal >= 1 && dayVal <= 31) {
        t.day = dayVal;
        t.date = `${t.year || currentDate.getFullYear()}-${String((t.month ?? currentDate.getMonth())+1).padStart(2,'0')}-${String(dayVal).padStart(2,'0')}`;
      }
    } else {
      if (!amount || amount <= 0) return;
      const d = new Date(date + 'T12:00:00');
      t.amount = amount;
      t.date   = date;
      t.year   = d.getFullYear();
      t.month  = d.getMonth();
    }
  }

  ['editBtnIncome','editBtnExpense'].forEach(id => {
    const b = document.getElementById(id);
    b.disabled = false; b.style.opacity = '1'; b.style.cursor = 'pointer';
  });

  await save();
  document.getElementById('editModal').style.display = 'none';
  editingId = null;
  window._editIsVirtual = false;
  await updateAll();
}

function amountFontSize(val) {
  const len = fmt(val).length;
  if (len <= 10) return '2rem';
  if (len <= 13) return '1.6rem';
  if (len <= 16) return '1.3rem';
  return '1rem';
}
