// Converte o que a Pluggy devolve (Open Finance) no formato guardado no Firestore do app.
// Funções puras (sem rede), testadas em tests/banco.test.js.
//
// Decisões:
// - Guardamos só o necessário para o app: nada de CPF, nome do titular, agência ou número da conta.
// - Conta corrente: valor negativo = saída (Pix, débito, boleto…), positivo = entrada.
//   Cartão: valor positivo = compra, negativo = pagamento/estorno.
// - pagFatura: pagamento de fatura de cartão (na conta corrente). O app não conta como gasto,
//   porque o gasto já é a fatura do cartão.
// - mesmoTitular: transferência entre contas da mesma pessoa (não é gasto nem receita).

// Código do banco (COMPE) → nome curto
const BANCOS = {
  '001': 'Banco do Brasil', '033': 'Santander', '077': 'Inter', '104': 'Caixa', '208': 'BTG',
  '212': 'Original', '237': 'Bradesco', '260': 'Nubank', '290': 'PagBank', '323': 'Mercado Pago',
  '336': 'C6 Bank', '341': 'Itaú', '380': 'PicPay', '403': 'Cora', '748': 'Sicredi', '756': 'Sicoob',
};

export const dia = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
export const mesDe = data => (data ? data.slice(0, 7) : null);
const num = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

export function bancoDaConta(conta) {
  const compe = String(conta?.bankData?.transferNumber || '').split('/')[0].padStart(3, '0');
  return BANCOS[compe] || null;
}

// Pagamento de fatura de cartão: pela categoria da Pluggy ou pela descrição
const RE_PAG_FATURA = /credit card payment|pagamento (de )?fatura|pagto\.? fatura|pag fatura|fatura (do )?cart[aã]o/i;
export function ehPagamentoDeFatura(t) {
  return RE_PAG_FATURA.test(t?.category || '') || RE_PAG_FATURA.test(t?.description || '') || RE_PAG_FATURA.test(t?.descriptionRaw || '');
}

export function ehMesmoTitular(t) {
  const a = t?.paymentData?.payer?.documentNumber?.value;
  const b = t?.paymentData?.receiver?.documentNumber?.value;
  if (a && b) return String(a).replace(/\D/g, '') === String(b).replace(/\D/g, '');
  return /same person|mesma titularidade/i.test(t?.category || '');
}

export function converterConta(conta, bancoDoItem) {
  const cartao = conta.type === 'CREDIT';
  const numero = String(conta.number || '').replace(/\D/g, '');
  const cd = conta.creditData || {};
  return {
    id: conta.id,
    item: conta.itemId,
    tipo: cartao ? 'cartao' : 'conta',
    nome: conta.marketingName || conta.name || (cartao ? 'Cartão' : 'Conta'),
    banco: bancoDaConta(conta) || bancoDoItem || null,
    final: cartao && numero.length >= 4 ? numero.slice(-4) : null,
    saldo: num(conta.balance),
    limite: cartao ? num(cd.creditLimit) : null,
    disponivel: cartao ? num(cd.availableCreditLimit) : null,
    fechamento: cartao ? dia(cd.balanceCloseDate) : null,
    vencimento: cartao ? dia(cd.balanceDueDate) : null,
    bandeira: cartao ? (cd.brand || null) : null,
    atualizadaEm: conta.updatedAt || null,
  };
}

export function converterFatura(f, contaId) {
  const pagamentos = Array.isArray(f.payments) ? f.payments : [];
  const pago = pagamentos.reduce((s, p) => s + (Number(p?.amount ?? p?.value) || 0), 0);
  return {
    id: f.id,
    conta: contaId,
    fechamento: dia(f.billClosingDate),
    vencimento: dia(f.dueDate),
    total: num(f.totalAmount),
    minimo: num(f.minimumPaymentAmount),
    pago: num(pago),
  };
}

export function converterMovimento(t, conta) {
  const cc = t.creditCardMetadata || {};
  return {
    id: t.id,
    conta: conta.id,
    tipoConta: conta.tipo,
    data: dia(t.date),
    desc: t.description || t.descriptionRaw || '',
    valor: num(t.amount),
    cat: t.category || null,
    catId: t.categoryId || null,
    metodo: t.paymentData?.paymentMethod || null,
    op: t.operationType || null,
    status: t.status || null,
    loja: t.merchant?.businessName || t.merchant?.name || null,
    fatura: cc.billId || null,
    parcela: Number.isInteger(cc.installmentNumber) ? cc.installmentNumber : null,
    parcelas: Number.isInteger(cc.totalInstallments) ? cc.totalInstallments : null,
    compra: dia(cc.purchaseDate),
    pagFatura: ehPagamentoDeFatura(t),
    mesmoTitular: conta.tipo === 'conta' && ehMesmoTitular(t),
  };
}

// Agrupa movimentos por mês ('AAAA-MM'), ordenados por data
export function porMes(movs) {
  const meses = {};
  for (const m of movs) {
    const k = mesDe(m.data);
    if (!k) continue;
    (meses[k] ||= []).push(m);
  }
  for (const k of Object.keys(meses)) meses[k].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  return meses;
}

// Lista de meses 'AAAA-MM' de `de` até `ate` (inclusive)
export function mesesEntre(de, ate) {
  const r = [];
  let [y, m] = de.slice(0, 7).split('-').map(Number);
  const [y2, m2] = ate.slice(0, 7).split('-').map(Number);
  while (y < y2 || (y === y2 && m <= m2)) {
    r.push(`${y}-${String(m).padStart(2, '0')}`);
    if (++m > 12) { m = 1; y++; }
  }
  return r;
}
