// Teste de conexão com a Pluggy (Open Finance pessoal, conector Meu Pluggy).
// Roda no GitHub Actions com os segredos PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET e PLUGGY_ITEM_IDS.
// ATENÇÃO: este repositório é público e o log do Actions também. Por isso este script
// só imprime contagens e status — nunca nomes, IDs, valores, descrições ou dados do titular.
const BASE = 'https://api.pluggy.ai';
const { PLUGGY_CLIENT_ID: clientId, PLUGGY_CLIENT_SECRET: clientSecret, PLUGGY_ITEM_IDS: idsTexto } = process.env;

function falhar(msg) { console.log('::error::' + msg); process.exit(1); }
if (!clientId || !clientSecret) falhar('Faltam os segredos PLUGGY_CLIENT_ID e/ou PLUGGY_CLIENT_SECRET.');
const itens = String(idsTexto || '').split(/[\s,;]+/).filter(Boolean);
itens.forEach(id => console.log('::add-mask::' + id));   // garante que o ID nunca apareça no log

const r = await fetch(BASE + '/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId, clientSecret }) });
const auth = await r.json().catch(() => ({}));
if (!auth.apiKey) falhar(`Autenticação na Pluggy falhou (HTTP ${r.status}). Confira Client ID e Client Secret.`);
console.log('::add-mask::' + auth.apiKey);
console.log('Autenticação na Pluggy: OK');
if (!itens.length) falhar('Falta o segredo PLUGGY_ITEM_IDS (Item IDs separados por vírgula). A API do plano pessoal não lista os bancos sozinha.');

const headers = { 'X-API-KEY': auth.apiKey };
async function get(caminho) {
  const res = await fetch(BASE + caminho, { headers });
  const corpo = await res.json().catch(() => null);
  if (res.status !== 200) throw new Error(`HTTP ${res.status}${corpo?.code ? ' ' + corpo.code : ''}`);
  return corpo;
}
const hoje = new Date();
const dataISO = d => d.toISOString().slice(0, 10);
const dateFrom = dataISO(new Date(hoje.getTime() - 60 * 864e5)), dateTo = dataISO(hoje);

let ok = true;
for (const [i, id] of itens.entries()) {
  const nome = `Banco ${i + 1}`;
  try {
    const item = await get('/items/' + encodeURIComponent(id));
    const contas = (await get('/accounts?itemId=' + encodeURIComponent(id))).results ?? [];
    console.log(`${nome}: status ${item.status}${item.executionStatus ? ' / ' + item.executionStatus : ''}, ${contas.length} conta(s)`);
    for (const [j, c] of contas.entries()) {
      let total = 0, pagina = 0, next = null;
      do {
        const url = next ? `/v2/transactions${next}&dateFrom=${dateFrom}&dateTo=${dateTo}` : `/v2/transactions?accountId=${encodeURIComponent(c.id)}&dateFrom=${dateFrom}&dateTo=${dateTo}`;
        const p = await get(url);
        total += (p.results ?? []).length; next = p.next ?? null;
      } while (next && ++pagina < 50);
      console.log(`  conta ${j + 1} (${c.type}/${c.subtype}): ${total} transação(ões) nos últimos 60 dias`);
      if (process.env.ESTRUTURA === 'sim') {
        // Só NOMES de campos (nunca valores) — para planejar a importação sem expor dados no log público
        const chaves = (o, pre = '') => Object.entries(o || {}).flatMap(([k, v]) =>
          v && typeof v === 'object' && !Array.isArray(v) ? chaves(v, pre + k + '.') : [pre + k + (Array.isArray(v) ? '[]' : '')]);
        console.log(`    campos da conta: ${chaves(c).sort().join(', ')}`);
        const amostra = (await get(`/v2/transactions?accountId=${encodeURIComponent(c.id)}&dateFrom=${dateFrom}&dateTo=${dateTo}`)).results ?? [];
        const todas = new Set(); amostra.forEach(t => chaves(t).forEach(k => todas.add(k)));
        console.log(`    campos das transações: ${[...todas].sort().join(', ')}`);
        const metodos = {}; amostra.forEach(t => { const m = t.paymentData?.paymentMethod || t.type || '?'; metodos[m] = (metodos[m] || 0) + 1; });
        console.log(`    formas de pagamento (contagem): ${JSON.stringify(metodos)}`);
        if (c.type === 'CREDIT') {
          const faturas = (await get('/bills?accountId=' + encodeURIComponent(c.id))).results ?? [];
          const cf = new Set(); faturas.forEach(b => chaves(b).forEach(k => cf.add(k)));
          console.log(`    faturas fechadas: ${faturas.length}; campos: ${[...cf].sort().join(', ')}`);
          const comFatura = amostra.filter(t => t.creditCardMetadata?.billId).length;
          console.log(`    compras com fatura definida: ${comFatura} de ${amostra.length}`);
        }
      }
    }
  } catch (e) {
    ok = false;
    console.log(`${nome}: ERRO ${e.message}`);
  }
}
if (!ok) falhar('Algum banco falhou. "HTTP 404" = Item ID errado; resposta vazia em contas = ative o conector MeuPluggy na aplicação.');
console.log('Teste concluído: a importação automática é viável.');
