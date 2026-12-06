// Escape de HTML, leitura e gravação dos dados
// ─── Segurança: escapa texto do usuário antes de inserir como HTML ─
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// ─── Storage Layer ────────────────────────────────────────────────
// Usa @capacitor/preferences no APK, localStorage como fallback no browser

async function storageGet(key) {
  try {
    if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
      const { Preferences } = window.Capacitor.Plugins;
      const { value } = await Preferences.get({ key });
      return value;
    }
  } catch(e) {}
  return localStorage.getItem(key);
}

async function storageSet(key, value) {
  try {
    if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
      const { Preferences } = window.Capacitor.Plugins;
      await Preferences.set({ key, value });
      return;
    }
  } catch(e) {}
  localStorage.setItem(key, value);
}

async function loadData() {
  const [txRaw, recRaw, disRaw, pagRaw, futRaw, catRaw] = await Promise.all([
    storageGet('financa_txs'),
    storageGet('financa_rec'),
    storageGet('financa_dismissed'),
    storageGet('financa_pag'),
    storageGet('financa_fut'),
    storageGet('financa_cats')
  ]);
  transactions      = JSON.parse(txRaw  || '[]');
  recurrents        = JSON.parse(recRaw || '[]');
  dismissedBanners  = JSON.parse(disRaw || '[]');
  pagamentos        = JSON.parse(pagRaw || '{}');
  futurasConf       = JSON.parse(futRaw || '{}');
  customCategories  = JSON.parse(catRaw || '{"income":[],"expense":[]}');

  // Migrate old fixed recurrents that don't have a createdYear
  const now = new Date();
  recurrents.forEach(r => {
    if (r.recurrence === 'fixed' && r.createdYear === undefined) {
      // Try to find earliest real transaction linked to this recurrent
      const linked = transactions
        .filter(t => t.recId === r.id && t.year !== undefined)
        .sort((a, b) => a.year !== b.year ? a.year - b.year : a.month - b.month);
      if (linked.length > 0) {
        r.createdYear  = linked[0].year;
        r.createdMonth = linked[0].month;
      } else {
        // Fallback: 12 months ago so overdue detection covers recent history
        const fallback = new Date(now.getFullYear(), now.getMonth() - 12, 1);
        r.createdYear  = fallback.getFullYear();
        r.createdMonth = fallback.getMonth();
      }
    }
    // Also ensure futura flag exists (older records may lack it)
    if (r.futura === undefined) r.futura = false;
  });

  // Migrate old transactions — ensure year/month are set from date string
  transactions.forEach(t => {
    if (t.year === undefined && t.date) {
      const d = new Date(t.date + 'T12:00:00');
      t.year  = d.getFullYear();
      t.month = d.getMonth();
    }
    if (t.futura === undefined) t.futura = false;
  });
}

async function save() {
  await Promise.all([
    storageSet('financa_txs',       JSON.stringify(transactions)),
    storageSet('financa_rec',       JSON.stringify(recurrents)),
    storageSet('financa_dismissed', JSON.stringify(dismissedBanners))
  ]);
}

async function saveCategories() {
  await storageSet('financa_cats', JSON.stringify(customCategories));
}
// ─────────────────────────────────────────────────────────────────
