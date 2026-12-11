// Tema, configurações, exportação (CSV/PDF) e backup
// ─── Theme ────────────────────────────────────────────────────────
let currentTheme = localStorage.getItem(KEYS.theme) || 'dark';

function applyTheme(theme) {
  currentTheme = theme;
  document.body.classList.toggle('light', theme === 'light');
  // theme toggle button removed — theme controlled via settings
  localStorage.setItem(KEYS.theme, theme);
}

function toggleTheme() {
  applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
}

function openSettings() {
  refreshUndoRestoreUI();
  document.getElementById('settingsModal').style.display = 'flex';
  document.getElementById('settingsBtnDark').classList.toggle('active-setting', currentTheme === 'dark');
  document.getElementById('settingsBtnLight').classList.toggle('active-setting', currentTheme === 'light');
  exportPeriod = 'current';
  setExportPeriod('current', document.querySelector('.export-period-btn'));
  // Build month dropdown
  const monthNames = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const mDrop = document.getElementById('exportMonthDropdown');
  const curM = currentDate.getMonth();
  mDrop.innerHTML = monthNames.map((name, i) =>
    `<div class="custom-select-option${i === curM ? ' selected' : ''}" onclick="selectExportMonth(${i+1},'${name}',this)">${name}</div>`
  ).join('');
  document.getElementById('exportMonthBtnText').textContent = monthNames[curM];
  window._exportMonth = curM + 1;
  // Build year dropdown
  const yDrop = document.getElementById('exportYearDropdown');
  const curY = currentDate.getFullYear();
  const nowY = new Date().getFullYear();
  let yHtml = '';
  for (let y = 2026; y <= nowY + 1; y++) {
    yHtml += `<div class="custom-select-option${y === curY ? ' selected' : ''}" onclick="selectExportYear(${y},this)">${y}</div>`;
  }
  yDrop.innerHTML = yHtml;
  document.getElementById('exportYearBtnText').textContent = curY;
  window._exportYear = curY;
}

let _exportSelectOpen = null;

function toggleExportSelect(type, e) {
  if (e) e.stopPropagation();
  const btnId = type === 'month' ? 'exportMonthBtn' : 'exportYearBtn';
  const dropId = type === 'month' ? 'exportMonthDropdown' : 'exportYearDropdown';
  const btn = document.getElementById(btnId);
  const drop = document.getElementById(dropId);
  const isOpen = drop.classList.contains('open');
  // close all export dropdowns
  ['exportMonthBtn','exportYearBtn'].forEach(id => document.getElementById(id).classList.remove('open'));
  ['exportMonthDropdown','exportYearDropdown'].forEach(id => document.getElementById(id).classList.remove('open'));
  if (!isOpen) { btn.classList.add('open'); drop.classList.add('open'); }
}

function selectExportMonth(m, name, el) {
  window._exportMonth = m;
  document.getElementById('exportMonthBtnText').textContent = name;
  document.querySelectorAll('#exportMonthDropdown .custom-select-option').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  document.getElementById('exportMonthBtn').classList.remove('open');
  document.getElementById('exportMonthDropdown').classList.remove('open');
}

function selectExportYear(y, el) {
  window._exportYear = y;
  document.getElementById('exportYearBtnText').textContent = y;
  document.querySelectorAll('#exportYearDropdown .custom-select-option').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  document.getElementById('exportYearBtn').classList.remove('open');
  document.getElementById('exportYearDropdown').classList.remove('open');
}

function closeSettings(e) {
  if (e && e.target !== document.getElementById('settingsModal')) return;
  document.getElementById('settingsModal').style.display = 'none';
}

function setThemeFromSettings(theme) {
  applyTheme(theme);
  document.getElementById('settingsBtnDark').classList.toggle('active-setting', theme === 'dark');
  document.getElementById('settingsBtnLight').classList.toggle('active-setting', theme === 'light');
}

async function resetAllData() {
  if (!(await confirmar('Isso vai apagar TODAS as transações, recorrências e categorias.\n\nUma cópia de segurança fica guardada em Configurações → Backup, caso precise desfazer.',
    { titulo: 'Apagar todos os dados?', icone: '🗑️', confirmar: 'Apagar tudo', perigo: true }))) return;
  try {
    await createSafetyBackup('reset');
  } catch (e) {
    avisar('Não foi possível guardar a cópia de segurança. Nada foi apagado.', { titulo: 'Nada foi apagado', icone: '⚠️' });
    return;
  }
  transactions     = [];
  recurrents       = [];
  dismissedBanners = [];
  pagamentos       = {};
  futurasConf      = {};
  customCategories = { income: [], expense: [] };
  orcamentos       = {};
  await Promise.all([
    storageSet(KEYS.txs,       '[]'),
    storageSet(KEYS.rec,       '[]'),
    storageSet(KEYS.dismissed, '[]'),
    storageSet(KEYS.pag,       '{}'),
    storageSet(KEYS.fut,       '{}'),
    storageSet(KEYS.cats,      '{"income":[],"expense":[]}'),
    storageSet(KEYS.orc,       '{}'),
  ]);
  document.getElementById('settingsModal').style.display = 'none';
  await updateAll();
}

let exportPeriod = 'current';

function setExportPeriod(period, btn) {
  exportPeriod = period;
  document.querySelectorAll('.export-period-btn').forEach(b => {
    b.style.border = '1px solid var(--border)';
    b.style.background = 'transparent';
    b.style.color = 'var(--muted)';
  });
  btn.style.border = '1px solid var(--accent)';
  btn.style.background = 'rgba(200,241,53,0.08)';
  btn.style.color = 'var(--accent)';
  document.getElementById('specificMonthRow').style.display = period === 'specific' ? '' : 'none';
}

function getExportTransactions() {
  const cy = currentDate.getFullYear();
  const cm = currentDate.getMonth();

  if (exportPeriod === 'current') {
    return { txs: getMonthTransactions(), label: MONTH_NAMES[cm] + ' ' + cy };
  }

  if (exportPeriod === 'specific') {
    const sm = window._exportMonth || (currentDate.getMonth() + 1);
    const sy = window._exportYear  || currentDate.getFullYear();
    const saved = new Date(currentDate);
    currentDate = new Date(sy, sm - 1, 1);
    const txs = getMonthTransactions();
    currentDate = saved;
    return { txs, label: MONTH_NAMES[sm - 1] + ' ' + sy };
  }

  const months = parseInt(exportPeriod);
  const all = [];
  const saved = new Date(currentDate);
  for (let i = months - 1; i >= 0; i--) {
    let y = cy, m = cm - i;
    while (m < 0) { m += 12; y--; }
    currentDate = new Date(y, m, 1);
    all.push(...getMonthTransactions());
  }
  currentDate = saved;
  let fromM = cm - (months - 1), fromY = cy;
  while (fromM < 0) { fromM += 12; fromY--; }
  return { txs: all, label: MONTH_NAMES[fromM] + '/' + fromY + ' a ' + MONTH_NAMES[cm] + '/' + cy };
}

// ─── HELPER: salva e compartilha arquivo no Capacitor, ou faz download no browser ──
async function exportFile(filename, content, mimeType) {
  const isCapacitor = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

  if (isCapacitor) {
    const Plugins = window.Capacitor?.Plugins;
    const Filesystem = Plugins?.Filesystem;
    const Share = Plugins?.Share;

    // Se os plugins estão disponíveis, usa Filesystem + Share
    if (Filesystem && Share) {
      try {
        const base64 = btoa(unescape(encodeURIComponent(content)));
        const result = await Filesystem.writeFile({
          path: filename,
          data: base64,
          directory: 'CACHE'
        });
        await Share.share({
          title: filename,
          url: result.uri,
          dialogTitle: 'Exportar ' + filename
        });
        return;
      } catch (err) {
        console.warn('Filesystem/Share falhou:', err);
      }
    }

    // Fallback: tenta data URI que funciona em alguns WebViews Android
    try {
      const blob = new Blob([content], { type: mimeType });
      const reader = new FileReader();
      reader.onload = () => {
        const a = document.createElement('a');
        a.href = reader.result;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      };
      reader.readAsDataURL(blob);
    } catch(e) {
      avisar('Exportação não suportada neste dispositivo.', { icone: '⚠️' });
    }
  } else {
    _exportFileWeb(filename, content, mimeType);
  }
}

function _exportFileWeb(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportCSV() {
  const result = getExportTransactions();
  if (!result) return;
  const { txs, label } = result;
  if (!txs.length) { avisar('Nenhuma transação no período selecionado.', { icone: '📭' }); return; }
  const rows = [['Data','Descricao','Tipo','Categoria','Valor','Nota']];
  txs.forEach(t => {
    const date = t.date || (t.year + '-' + String(t.month+1).padStart(2,'0') + '-01');
    rows.push([date, t.desc, t.type === 'income' ? 'Receita' : 'Despesa', t.category, t.amount.toFixed(2).replace('.', ','), t.note || '']);
  });
  const csv = rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(';')).join('\n');
  const filename = 'financas_' + label.replace(/\//g, '-').replace(/ /g, '_') + '.csv';
  exportFile(filename, '\ufeff' + csv, 'text/csv;charset=utf-8;');
}

function exportPDF() {
  const result = getExportTransactions();
  if (!result) return;
  const { txs, label: periodLabel } = result;
  if (!txs.length) { avisar('Nenhuma transação no período selecionado.', { icone: '📭' }); return; }
  const income  = txs.filter(t => t.type === 'income').reduce((s,t) => s+t.amount, 0);
  const expense = txs.filter(t => t.type === 'expense').reduce((s,t) => s+t.amount, 0);
  const balance = income - expense;
  const fmtR = v => 'R$ ' + v.toFixed(2).replace('.',',');

  const rows = txs.map(t => {
    const date = t.date || (t.year + '-' + String(t.month+1).padStart(2,'0') + '-01');
    const note = t.note ? '<br><small style="color:#888">' + esc(t.note) + '</small>' : '';
    const color = t.type === 'income' ? '#2e7d32' : '#c62828';
    const sign  = t.type === 'income' ? '+' : '-';
    return '<tr><td>' + date + '</td><td>' + esc(t.desc) + note + '</td><td>' + esc(t.category) + '</td>'
         + '<td style="color:' + color + ';font-weight:600">' + sign + ' ' + fmtR(t.amount) + '</td></tr>';
  }).join('');

  const balColor = balance >= 0 ? '#2e7d32' : '#c62828';
  const exportDate = new Date().toLocaleDateString('pt-BR');

  const html = '<!DOCTYPE html><html><head><meta charset="utf-8">'
    + '<title>Financas ' + periodLabel + '</title>'
    + '<style>'
    + 'body{font-family:Arial,sans-serif;padding:2rem;color:#222}'
    + 'h1{font-size:1.4rem;margin-bottom:0.25rem}'
    + '.summary{display:flex;gap:2rem;margin:1rem 0 1.5rem;flex-wrap:wrap}'
    + '.summary div{padding:0.75rem 1.25rem;border-radius:8px}'
    + '.inc{background:#e8f5e9}.exp{background:#ffebee}.bal{background:#f5f5f5}'
    + '.label{font-size:0.7rem;color:#888;text-transform:uppercase;letter-spacing:1px}'
    + '.val{font-size:1.2rem;font-weight:700;margin-top:2px}'
    + 'table{width:100%;border-collapse:collapse;font-size:0.85rem}'
    + 'th{background:#f5f5f5;padding:0.6rem 0.75rem;text-align:left;font-size:0.7rem;text-transform:uppercase;letter-spacing:1px;color:#888}'
    + 'td{padding:0.6rem 0.75rem;border-bottom:1px solid #eee}'
    + 'tr:last-child td{border-bottom:none}'
    + '@media print{body{padding:1rem}}'
    + '</style></head><body>'
    + '<h1>Financas — ' + periodLabel + '</h1>'
    + '<p style="color:#888;font-size:0.8rem">Exportado em ' + exportDate + '</p>'
    + '<div class="summary">'
    + '<div class="inc"><div class="label">Receitas</div><div class="val" style="color:#2e7d32">' + fmtR(income) + '</div></div>'
    + '<div class="exp"><div class="label">Despesas</div><div class="val" style="color:#c62828">' + fmtR(expense) + '</div></div>'
    + '<div class="bal"><div class="label">Saldo</div><div class="val" style="color:' + balColor + '">' + fmtR(balance) + '</div></div>'
    + '</div>'
    + '<table><tr><th>Data</th><th>Descricao</th><th>Categoria</th><th>Valor</th></tr>'
    + rows
    + '</table></body></html>';

  const filename = 'financas_' + periodLabel.replace(/\//g, '-').replace(/ /g, '_') + '.html';
  exportFile(filename, html, 'text/html;charset=utf-8;');
}

// ─── BACKUP COMPLETO ─────────────────────────────────────────────────────────
function buildBackupObject() {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    transactions,
    recurrents,
    customCategories,
    pagamentos,
    futurasConf,
    dismissedBanners,
    orcamentos,
    theme: document.body.classList.contains('light') ? 'light' : 'dark'
  };
}

async function applyBackupData(data) {
  transactions       = data.transactions       || [];
  recurrents         = data.recurrents         || [];
  customCategories   = data.customCategories   || { income: [], expense: [] };
  pagamentos         = data.pagamentos         || {};
  futurasConf        = data.futurasConf        || {};
  dismissedBanners   = data.dismissedBanners   || [];
  orcamentos         = data.orcamentos         || {};
  await Promise.all([
    storageSet(KEYS.txs,       JSON.stringify(transactions)),
    storageSet(KEYS.rec,       JSON.stringify(recurrents)),
    storageSet(KEYS.cats,      JSON.stringify(customCategories)),
    storageSet(KEYS.pag,       JSON.stringify(pagamentos)),
    storageSet(KEYS.fut,       JSON.stringify(futurasConf)),
    storageSet(KEYS.dismissed, JSON.stringify(dismissedBanners)),
    storageSet(KEYS.orc,       JSON.stringify(orcamentos)),
  ]);
  if (data.theme) applyTheme(data.theme);
  _orcReferencia = { mes: null, niveis: {} };   // restaurar backup não dispara aviso de orçamento
}

// Cópia de segurança automática antes de ações que substituem/apagam tudo

async function createSafetyBackup(reason) {
  const snap = buildBackupObject();
  snap.safetyReason = reason;
  await storageSet(KEYS.safety, JSON.stringify(snap)); // se falhar, lança erro e a ação é cancelada
}

async function getSafetyBackup() {
  try { return JSON.parse(await storageGet(KEYS.safety) || 'null'); } catch { return null; }
}

async function refreshUndoRestoreUI() {
  const btn = document.getElementById('undoRestoreBtn');
  if (!btn) return;
  const snap = await getSafetyBackup();
  if (!snap) { btn.style.display = 'none'; return; }
  const when = new Date(snap.exportedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const motivo = snap.safetyReason === 'reset' ? 'antes de apagar tudo' : 'antes da última restauração';
  document.getElementById('undoRestoreLabel').textContent = `Desfazer: voltar aos dados de ${when} (${motivo})`;
  btn.style.display = 'flex';
}

async function undoLastRestore() {
  const snap = await getSafetyBackup();
  if (!snap) return;
  const n = (snap.transactions || []).length;
  const when = new Date(snap.exportedAt).toLocaleString('pt-BR');
  if (!(await confirmar(`Voltar aos dados de ${when}?\n\n• ${n} transações\n\nOs dados atuais serão substituídos.`,
    { titulo: 'Desfazer?', icone: '↩️', confirmar: 'Voltar' }))) return;
  await applyBackupData(snap);
  await storageSet(KEYS.safety, 'null');
  await updateAll();
  await refreshUndoRestoreUI();
  showBackupStatus(`✓ Dados anteriores recuperados (${n} transações).`, true);
}

function exportBackup() {
  const backup = buildBackupObject();
  const json = JSON.stringify(backup, null, 2);
  const date = new Date().toISOString().slice(0, 10);
  const filename = `financa_backup_${date}.json`;
  exportFile(filename, json, 'application/json;charset=utf-8;');
  showBackupStatus('✓ Backup exportado com sucesso!', true);
}

async function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = ''; // reset input

  const reader = new FileReader();
  reader.onload = async e => {
    try {
      const data = JSON.parse(e.target.result);

      // Validate minimum structure
      if (!data.version || !Array.isArray(data.transactions)) {
        showBackupStatus('✗ Arquivo inválido ou corrompido.', false);
        return;
      }

      // Confirm before overwriting
      const count = data.transactions.length;
      const recCount = (data.recurrents || []).length;
      const date = data.exportedAt ? new Date(data.exportedAt).toLocaleDateString('pt-BR') : 'desconhecida';
      const ok = await confirmar(
        `Restaurar backup de ${date}?\n\n` +
        `• ${count} transações\n` +
        `• ${recCount} recorrências\n\n` +
        `Isso substituirá todos os dados atuais.`,
        { titulo: 'Restaurar backup?', icone: '📂', confirmar: 'Restaurar', perigo: true }
      );
      if (!ok) return;

      // Guarda os dados atuais antes de substituir (permite desfazer)
      try {
        await createSafetyBackup('restore');
      } catch (e) {
        showBackupStatus('✗ Sem espaço para guardar cópia de segurança. Restauração cancelada.', false);
        return;
      }

      await applyBackupData(data);
      await updateAll();
      await refreshUndoRestoreUI();
      showBackupStatus(`✓ ${count} transações e ${recCount} recorrências restauradas! Dá para desfazer abaixo.`, true);

    } catch (err) {
      showBackupStatus('✗ Erro ao ler o arquivo. Verifique se é um backup válido.', false);
    }
  };
  reader.readAsText(file);
}

function showBackupStatus(msg, success) {
  const el = document.getElementById('backupStatus');
  el.textContent = msg;
  el.style.display = 'block';
  el.style.background = success ? 'rgba(200,241,53,0.1)' : 'rgba(255,107,107,0.1)';
  el.style.color = success ? 'var(--income)' : 'var(--expense)';
  el.style.border = `1px solid ${success ? 'rgba(200,241,53,0.2)' : 'rgba(255,107,107,0.2)'}`;
  clearTimeout(el._timeout);
  el._timeout = setTimeout(() => { el.style.display = 'none'; }, 4000);
}
