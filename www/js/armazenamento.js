// Escape de HTML, leitura e gravação dos dados
// ─── Segurança: escapa texto do usuário antes de inserir como HTML ─
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// ─── Storage Layer ────────────────────────────────────────────────
// Dados financeiros (KEYS.txs, rec, cats…) → nuvem (Firestore, via js/nuvem.mjs),
// já carregados na memória após o login. Preferências do aparelho (tema, PIN,
// cópia de segurança) → localStorage.

function naNuvem(key) {
  return !!(window.Nuvem && window.Nuvem.chavesNaNuvem.includes(key));
}

async function storageGet(key) {
  if (naNuvem(key)) return window.Nuvem.ler(key);
  return localStorage.getItem(key);
}

async function storageSet(key, value) {
  if (naNuvem(key)) return window.Nuvem.salvar(key, value);
  localStorage.setItem(key, value);
}

async function loadData() {
  const [txRaw, recRaw, disRaw, pagRaw, futRaw, catRaw, orcRaw] = await Promise.all([
    storageGet(KEYS.txs),
    storageGet(KEYS.rec),
    storageGet(KEYS.dismissed),
    storageGet(KEYS.pag),
    storageGet(KEYS.fut),
    storageGet(KEYS.cats),
    storageGet(KEYS.orc)
  ]);
  transactions      = JSON.parse(txRaw  || '[]');
  recurrents        = JSON.parse(recRaw || '[]');
  dismissedBanners  = JSON.parse(disRaw || '[]');
  pagamentos        = JSON.parse(pagRaw || '{}');
  futurasConf       = JSON.parse(futRaw || '{}');
  customCategories  = JSON.parse(catRaw || '{"income":[],"expense":[]}');
  orcamentos        = JSON.parse(orcRaw || '{}');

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
    storageSet(KEYS.txs,       JSON.stringify(transactions)),
    storageSet(KEYS.rec,       JSON.stringify(recurrents)),
    storageSet(KEYS.dismissed, JSON.stringify(dismissedBanners))
  ]);
}

async function saveCategories() {
  await storageSet(KEYS.cats, JSON.stringify(customCategories));
}
// ─────────────────────────────────────────────────────────────────
