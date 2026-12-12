// Formatação, abas, categorias, formulário de lançamento e duplicação
function fmt(val) {
  return 'R$ ' + val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function switchTab(tab, btn) {
  const botoes = [...document.querySelectorAll('.tabs button')];
  const de = botoes.findIndex(b => b.classList.contains('active'));
  const para = botoes.indexOf(btn);
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active', 'vem-da-direita', 'vem-da-esquerda'));
  botoes.forEach(b => b.classList.remove('active'));
  const painel = document.getElementById('tab-' + tab);
  // Animação: a tela nova entra do lado para onde o usuário "andou" na barra de abas
  if (de !== -1 && de !== para) painel.classList.add(para > de ? 'vem-da-direita' : 'vem-da-esquerda');
  painel.classList.add('active');
  btn.classList.add('active');
  if (btn.id !== 'abaMais') document.querySelector('#abaMais span').textContent = 'Mais';
  document.querySelector('.tabs').style.setProperty('--aba', para);
  if (de !== para) window.scrollTo({ top: 0, behavior: 'instant' });
  if (tab === 'recorrentes') renderRecurrents();
  if (tab === 'contas') renderContas();
  if (tab === 'futuras') renderFuturas();
  if (tab === 'carteira') renderCarteira();
}

function setType(type) {
  currentType = type;
  document.getElementById('btnIncome').className = type === 'income' ? 'active-income' : '';
  document.getElementById('btnExpense').className = type === 'expense' ? 'active-expense' : '';
  populateCategorySelect();
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#categoryBtn') && !e.target.closest('#categoryDropdown')) {
      closeCustomSelect();
    }
  });

  const isExpense = type === 'expense';
  document.getElementById('futuraToggleWrapper').style.display = isExpense ? 'none' : '';
  if (isExpense) document.getElementById('isFutura').checked = false;
  // Keep current recurrence and valueType — just refresh UI state
  onRecurrenceChange(false);
}

function getAllCats(type) {
  return [...CATEGORIES[type], ...customCategories[type]];
}

function populateCategorySelect() {
  const sel = document.getElementById('category');
  sel.innerHTML = '';
  const dropdown = document.getElementById('categoryDropdown');
  dropdown.innerHTML = '';
  const cats = getAllCats(currentType);

  cats.forEach((c, i) => {
    const opt = document.createElement('option');
    opt.value = c.name;
    opt.textContent = c.icon + ' ' + c.name;
    sel.appendChild(opt);

    const div = document.createElement('div');
    div.className = 'custom-select-option' + (i === 0 ? ' selected' : '');
    const isCustom = customCategories[currentType].some(cc => cc.name === c.name);
    div.innerHTML = '<span>' + esc(c.icon) + '</span><span style="flex:1">' + esc(c.name) + '</span>'
      + (isCustom
        ? '<span class="cat-delete-btn cat-edit-act" style="margin-right:2px;opacity:0.5;font-size:0.8rem">✎</span>'
        + '<span class="cat-delete-btn cat-del-act">✕</span>'
        : '');
    if (isCustom) {
      div.querySelector('.cat-edit-act').onclick = (e) => editCustomCategory(e, c.name);
      div.querySelector('.cat-del-act').onclick  = (e) => deleteCustomCategory(e, c.name);
    }
    div.onclick = (e) => { if (!e.target.classList.contains('cat-delete-btn')) selectCategory(c.name, c.icon, div); };
    dropdown.appendChild(div);
  });

  // Separador + botão nova categoria
  const sep = document.createElement('div');
  sep.style.cssText = 'border-top:1px solid var(--border);margin:4px 0';
  dropdown.appendChild(sep);

  const addRow = document.createElement('div');
  addRow.className = 'custom-select-option';
  addRow.id = 'addCatRow';
  addRow.innerHTML = '<span>➕</span><span>Nova categoria...</span>';
  addRow.onclick = (e) => { e.stopPropagation(); showNewCatInput(); };
  dropdown.appendChild(addRow);

  const inputRow = document.createElement('div');
  inputRow.id = 'newCatInputRow';
  inputRow.style.cssText = 'display:none;padding:0.5rem 0.75rem;gap:0.5rem;flex-direction:column';
  inputRow.innerHTML = `
    <div id="catInputLabel" style="font-family:var(--ui);font-size:0.6rem;color:var(--muted);letter-spacing:.03em;margin-bottom:2px">Nova categoria</div>
    <div id="iconPicker" style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:4px">
      ${(currentType === 'income'
        ? ['💰','💼','🧑‍💼','🛠️','🧾','💳','🔄','📊','🏦','🏠','💻','📌','➕','📈','🎁','💵','🏷️','🛒','🔧']
        : ['🍔','🏠','🚗','❤️','🎬','📚','👗','💳','🤝','📄','📦','🛒','💊','🔧','🎮','✈️','🐾','🎨','⚽','🎵']
      ).map(e =>
        `<button type="button" onclick="pickIcon('${e}')" style="background:var(--surface2);border:1px solid var(--border);border-radius:6px;padding:4px 6px;font-size:1rem;cursor:pointer;transition:border-color 0.15s" class="icon-pick-btn">${e}</button>`
      ).join('')}
    </div>
    <div style="display:flex;gap:0.4rem;align-items:center">
      <div id="selectedIconPreview" style="width:36px;height:36px;background:var(--surface2);border:1px solid var(--border);border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:1.2rem;flex-shrink:0">🏷️</div>
      <input id="newCatName" type="text" placeholder="Nome da categoria"
        style="flex:1;background:var(--surface2);border:1px solid var(--border);border-radius:6px;padding:0.4rem 0.6rem;color:var(--text);font-family:var(--ui);font-size:0.78rem;outline:none">
      <button onclick="confirmNewCategory()" style="background:var(--accent);border:none;border-radius:6px;padding:0.4rem 0.7rem;color:#000;font-weight:700;cursor:pointer;font-size:0.8rem">✓</button>
    </div>`;
  dropdown.appendChild(inputRow);

  if (cats.length) {
    document.getElementById('categoryBtnText').textContent = cats[0].icon + '  ' + cats[0].name;
    sel.value = cats[0].name;
  }
}

let _editingCatName = null; // null = new, string = editing

function showNewCatInput() {
  _editingCatName = null;
  const row = document.getElementById('newCatInputRow');
  row.style.display = 'flex';
  document.getElementById('addCatRow').style.display = 'none';
  document.getElementById('catInputLabel').textContent = 'Nova categoria';
  document.getElementById('selectedIconPreview').textContent = '🏷️';
  document.getElementById('newCatName').value = '';
  document.getElementById('newCatName').focus();
}

function editCustomCategory(e, name) {
  e.stopPropagation();
  const cat = customCategories[currentType].find(c => c.name === name);
  if (!cat) return;
  _editingCatName = name;
  const row = document.getElementById('newCatInputRow');
  row.style.display = 'flex';
  document.getElementById('addCatRow').style.display = 'none';
  document.getElementById('catInputLabel').textContent = 'Editar categoria';
  document.getElementById('selectedIconPreview').textContent = cat.icon;
  document.getElementById('newCatName').value = cat.name;
  // Highlight current icon
  document.querySelectorAll('.icon-pick-btn').forEach(b => {
    b.style.borderColor = b.textContent === cat.icon ? 'var(--accent)' : 'var(--border)';
  });
  document.getElementById('newCatName').focus();
}

function pickIcon(emoji) {
  document.getElementById('selectedIconPreview').textContent = emoji;
  document.querySelectorAll('.icon-pick-btn').forEach(b => {
    b.style.borderColor = b.textContent === emoji ? 'var(--accent)' : 'var(--border)';
  });
}

async function confirmNewCategory() {
  const icon = document.getElementById('selectedIconPreview').textContent.trim() || '🏷️';
  const name = document.getElementById('newCatName').value.trim();
  if (!name) return;

  if (_editingCatName) {
    // Edit mode — update existing category
    const idx = customCategories[currentType].findIndex(c => c.name === _editingCatName);
    if (idx === -1) return;
    const oldName = _editingCatName;
    customCategories[currentType][idx] = { name, icon };
    transactions.forEach(t => { if (t.category === oldName) t.category = name; });
    recurrents.forEach(r => { if (r.category === oldName) r.category = name; });
    await save();
    await saveCategories();
    _editingCatName = null;
    populateCategorySelect();
    const allCatsE = getAllCats(currentType);
    const edited = allCatsE.find(c => c.name === name);
    const optsE = document.querySelectorAll('.custom-select-option');
    if (optsE[allCatsE.indexOf(edited)]) selectCategory(name, icon, optsE[allCatsE.indexOf(edited)]);
    closeCustomSelect();
    await updateAll();
  } else {
    // Create mode
    const exists = getAllCats(currentType).some(c => c.name.toLowerCase() === name.toLowerCase());
    if (exists) { document.getElementById('newCatName').style.borderColor = '#ff6b6b'; return; }
    customCategories[currentType].push({ name, icon });
    await saveCategories();
    populateCategorySelect();
    const allCats = getAllCats(currentType);
    const newCat = allCats.find(c => c.name === name);
    const opts = document.querySelectorAll('.custom-select-option');
    if (opts[allCats.indexOf(newCat)]) selectCategory(name, icon, opts[allCats.indexOf(newCat)]);
    closeCustomSelect();
  }
}

async function deleteCustomCategory(e, name) {
  e.stopPropagation();
  customCategories[currentType] = customCategories[currentType].filter(c => c.name !== name);
  await saveCategories();
  populateCategorySelect();
}

function toggleCustomSelect(e) {
  if (e) e.stopPropagation();
  const btn = document.getElementById('categoryBtn');
  const dropdown = document.getElementById('categoryDropdown');
  const isOpen = dropdown.classList.contains('open');
  closeCustomSelect();
  if (!isOpen) {
    dropdown.classList.add('open');
    btn.classList.add('open');
  }
}

function closeCustomSelect() {
  document.getElementById('categoryDropdown').classList.remove('open');
  document.getElementById('categoryBtn').classList.remove('open');
  _editingCatName = null;
}

function selectCategory(name, icon, el) {
  document.getElementById('category').value = name;
  document.getElementById('categoryBtnText').textContent = icon + '  ' + name;
  document.querySelectorAll('.custom-select-option').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  closeCustomSelect();
}

function showFormRows(isOnce, isFixed, isInstallment, isVariable) {
  document.getElementById('rowOnce').style.display        = (isOnce || isInstallment) ? '' : 'none';
  document.getElementById('rowFixedValue').style.display  = (isFixed && !isVariable)  ? '' : 'none';
  document.getElementById('rowVariableValue').style.display = (isFixed && isVariable) ? '' : 'none';
  // Data sempre visível para única e parcelado
  const dateField = document.getElementById('dateField');
  const amountField = document.getElementById('amountField');
  if (dateField) dateField.style.display = (isOnce || isInstallment) ? '' : 'none';
  if (amountField) amountField.style.display = (isOnce || isInstallment) ? '' : 'none';
}

function onRecurrenceChange(resetValueType = true) {
  const val = document.querySelector('input[name="recurrence"]:checked').value;
  const isInstallment = val === 'installment';
  const isFixed = val === 'fixed';
  const isOnce = val === 'once';

  const instConfig = document.getElementById('installmentConfig');
  if (instConfig) instConfig.style.display = isInstallment ? '' : 'none';

  document.getElementById('valueTypeWrapper').style.display = isFixed ? '' : 'none';

  const futWrapper = document.getElementById('futuraToggleWrapper');
  if (futWrapper) futWrapper.style.display = (currentType === 'income') ? '' : 'none';

  if (!isFixed || resetValueType) {
    if (!isFixed) currentValueType = 'fixed';
    else if (resetValueType) currentValueType = 'fixed';
  }

  document.getElementById('btnFixedVal').className = currentValueType === 'fixed' ? 'active-fixed-val' : '';
  document.getElementById('btnVariableVal').className = currentValueType === 'variable' ? 'active-variable-val' : '';

  showFormRows(isOnce, isFixed, isInstallment, currentValueType === 'variable');

  if (isInstallment) {
    const now = new Date();
    const ym = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0');
    const mEl = document.getElementById('installmentMonth');
    if (mEl && !mEl.value) mEl.value = ym;
  }
}

function setValueType(type) {
  currentValueType = type;
  document.getElementById('btnFixedVal').className = type === 'fixed' ? 'active-fixed-val' : '';
  document.getElementById('btnVariableVal').className = type === 'variable' ? 'active-variable-val' : '';
  if (type === 'variable') document.getElementById('amount').value = '';
  else document.getElementById('amountVariable').value = '';
  showFormRows(false, true, false, type === 'variable');
}

function setSearch(val) {
  currentSearch = val.toLowerCase();
  renderTransactions();
}

function setSort(val) {
  currentSort = val;
  renderTransactions();
}

let _dupSourceId = null;
let _dupType = 'expense';
let _dupRecurrence = 'once';
let _dupValueType = 'fixed';

function _refreshDupRecButtons(rec) {
  ['once','fixed','installment'].forEach(r => {
    const btn = document.getElementById('dupRec' + r.charAt(0).toUpperCase() + r.slice(1));
    if (!btn) return;
    const active = r === rec;
    btn.style.background  = active ? 'var(--accent)'  : 'var(--surface2)';
    btn.style.color       = active ? '#000'            : 'var(--muted)';
    btn.style.borderColor = active ? 'var(--accent)'  : 'var(--border)';
    btn.style.fontWeight  = active ? '700'             : '400';
  });
}

function _refreshDupVtButtons(vt) {
  const btnFixed    = document.getElementById('dupVtFixed');
  const btnVariable = document.getElementById('dupVtVariable');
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

function setDupType(type) {
  _dupType = type;
  const isIncome = type === 'income';
  const bi = document.getElementById('dupBtnIncome');
  const be = document.getElementById('dupBtnExpense');
  bi.style.background  = isIncome  ? 'var(--income)'  : 'var(--surface2)';
  bi.style.color       = isIncome  ? '#000'            : 'var(--muted)';
  bi.style.borderColor = isIncome  ? 'var(--income)'  : 'var(--border)';
  bi.style.fontWeight  = isIncome  ? '700'             : '400';
  be.style.background  = !isIncome ? 'var(--expense)' : 'var(--surface2)';
  be.style.color       = !isIncome ? '#fff'            : 'var(--muted)';
  be.style.borderColor = !isIncome ? 'var(--expense)' : 'var(--border)';
  be.style.fontWeight  = !isIncome ? '700'             : '400';
  const cats = type === 'income'
    ? [...(customCategories.income || []), ...CATEGORIES.income]
    : [...(customCategories.expense || []), ...CATEGORIES.expense];
  const sel = document.getElementById('dupCategory');
  const prev = sel.value;
  sel.innerHTML = cats.map(c => `<option value="${esc(c.name)}">${esc(c.icon)} ${esc(c.name)}</option>`).join('');
  if (cats.find(c => c.name === prev)) sel.value = prev;
}

function setDupRecurrence(rec) {
  _dupRecurrence = rec;
  _refreshDupRecButtons(rec);
  const isFixed = rec === 'fixed';
  document.getElementById('dupValueTypeGroup').style.display   = isFixed ? '' : 'none';
  document.getElementById('dupDateGroup').style.display        = isFixed ? 'none' : '';
  document.getElementById('dupDayGroup').style.display         = isFixed ? '' : 'none';
  if (!isFixed) {
    _dupValueType = 'fixed';
    _refreshDupVtButtons('fixed');
    document.getElementById('dupAmountGroup').style.display         = '';
    document.getElementById('dupVariableAmountGroup').style.display = 'none';
  } else {
    setDupValueType(_dupValueType);
  }
}

function setDupValueType(vt) {
  _dupValueType = vt;
  _refreshDupVtButtons(vt);
  const isVar = vt === 'variable';
  document.getElementById('dupAmountGroup').style.display         = isVar ? 'none' : '';
  document.getElementById('dupVariableAmountGroup').style.display = isVar ? '' : 'none';
}

function duplicateTransaction(id) {
  // Try real transactions first, then current month virtuals
  let t = transactions.find(t => String(t.id) === String(id));
  if (!t) {
    const allTxs = getMonthTransactionsIncludingFutura();
    t = allTxs.find(t => String(t.id) === String(id));
  }
  if (!t) return;
  _dupSourceId  = id;
  _dupType      = t.type || 'expense';
  _dupRecurrence = t.recurrence || 'once';
  _dupValueType  = t.valueType  || 'fixed';

  document.getElementById('dupDesc').value   = t.desc || '';
  document.getElementById('dupAmount').value = t.amount || '';
  document.getElementById('dupNote').value   = t.note || '';
  document.getElementById('dupDay').value    = t.day  || '';
  document.getElementById('dupVariableAmount').value = '';

  const today = new Date();
  const dateStr = today.getFullYear() + '-' + String(today.getMonth()+1).padStart(2,'0') + '-' + String(today.getDate()).padStart(2,'0');
  document.getElementById('dupDate').value = t.date || dateStr;

  setDupType(_dupType);
  const sel = document.getElementById('dupCategory');
  if (t.category && [...sel.options].find(o => o.value === t.category)) sel.value = t.category;

  setDupRecurrence(_dupRecurrence);
  if (_dupRecurrence === 'fixed') setDupValueType(_dupValueType);

  document.getElementById('dupModal').style.display = 'flex';
}

function closeDupModal(e) {
  if (e && e.target !== document.getElementById('dupModal')) return;
  document.getElementById('dupModal').style.display = 'none';
  _dupSourceId = null;
}

async function confirmDuplicate() {
  const desc    = document.getElementById('dupDesc').value.trim();
  const amount  = parseFloat(document.getElementById('dupAmount').value);
  const varAmt  = parseFloat(document.getElementById('dupVariableAmount').value);
  const date    = document.getElementById('dupDate').value;
  const day     = parseInt(document.getElementById('dupDay').value);
  const cat     = document.getElementById('dupCategory').value;
  const note    = document.getElementById('dupNote').value.trim();
  const isFixed = _dupRecurrence === 'fixed';
  const isVar   = _dupValueType === 'variable';

  if (!desc) { document.getElementById('dupDesc').focus(); return; }
  if (!isVar && (!amount || amount <= 0)) { document.getElementById('dupAmount').focus(); return; }
  if (isFixed && (!day || day < 1 || day > 31)) { document.getElementById('dupDay').focus(); return; }
  if (!isFixed && !date) { document.getElementById('dupDate').focus(); return; }

  if (isFixed) {
    const now = new Date();
    const newRec = {
      id: Date.now(),
      desc, amount: isVar ? 0 : amount,
      category: cat, type: _dupType,
      recurrence: 'fixed', valueType: _dupValueType,
      day: day || 1, note, active: true,
      createdYear: now.getFullYear(), createdMonth: now.getMonth()
    };
    recurrents.push(newRec);
    // Save variable month amount if provided
    if (isVar && !isNaN(varAmt) && varAmt > 0) {
      transactions.push({
        id: Date.now() + 1,
        recId: newRec.id, desc, amount: varAmt,
        category: cat, type: _dupType,
        recurrence: 'fixed', valueType: 'variable',
        year: now.getFullYear(), month: now.getMonth(),
        date: `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(day||1).padStart(2,'0')}`,
        isVirtual: false
      });
    }
  } else {
    const d = new Date(date + 'T12:00:00');
    transactions.push({
      id: Date.now(),
      desc, amount, category: cat,
      type: _dupType, recurrence: _dupRecurrence,
      note, date, year: d.getFullYear(), month: d.getMonth()
    });
  }

  await save();
  document.getElementById('dupModal').style.display = 'none';
  _dupSourceId = null;
  await updateAll();
}

function setFilter(filter, btn) {
  currentFilter = filter;
  document.querySelectorAll('.filter-tabs button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderTransactions();
}

async function changeMonth(delta) {
  currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + delta, 1);
  await updateAll();
}

function currentMonthKey() {
  return `${currentDate.getFullYear()}-${String(currentDate.getMonth()+1).padStart(2,'0')}`;
}

// Helper: checks if a real transaction already exists for a recurrent in a given year/month
function alreadyExists(recId, y, m) {
  return transactions.some(t => {
    if (t.recId !== recId) return false;
    if (t.year !== undefined) return t.year === y && t.month === m;
    const d = new Date(t.date + 'T12:00:00');
    return d.getFullYear() === y && d.getMonth() === m;
  });
}
