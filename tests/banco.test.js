// Testa a conversão dos dados da Pluggy (scripts/banco-transformar.mjs) — sem rede.
const { test } = require('node:test');
const assert = require('node:assert/strict');
let T;
const carregar = async () => (T ||= await import('../scripts/banco-transformar.mjs'));

const contaCorrente = { id: 'acc1', itemId: 'it1', type: 'BANK', subtype: 'CHECKING_ACCOUNT', name: 'Conta', balance: 1234.567,
  number: '12345-6', owner: 'FULANO', taxNumber: '123.456.789-00', bankData: { transferNumber: '260/0001/12345-6' } };
const cartao = { id: 'acc2', itemId: 'it1', type: 'CREDIT', subtype: 'CREDIT_CARD', marketingName: 'Nubank Ultravioleta', balance: 500,
  number: '5162********9876', owner: 'FULANO', taxNumber: '12345678900', bankData: null,
  creditData: { creditLimit: 10000, availableCreditLimit: 9500, balanceCloseDate: '2026-12-20T00:00:00.000Z', balanceDueDate: '2026-12-27T00:00:00.000Z', brand: 'MASTERCARD' } };

test('conta e cartão: só os dados necessários, sem CPF/titular/número completo', async () => {
  const { converterConta, bancoDaConta } = await carregar();
  const c = converterConta(contaCorrente, null);
  assert.equal(c.tipo, 'conta'); assert.equal(c.banco, 'Nubank'); assert.equal(c.saldo, 1234.57); assert.equal(c.final, null);
  const k = converterConta(cartao, bancoDaConta(contaCorrente));
  assert.equal(k.tipo, 'cartao'); assert.equal(k.banco, 'Nubank'); assert.equal(k.final, '9876');
  assert.equal(k.limite, 10000); assert.equal(k.disponivel, 9500); assert.equal(k.fechamento, '2026-12-20'); assert.equal(k.vencimento, '2026-12-27');
  const texto = JSON.stringify([c, k]);
  for (const proibido of ['FULANO', '123.456', '12345678900', '12345-6', '5162']) assert.ok(!texto.includes(proibido), proibido);
});

test('movimentos: pagamento de fatura e transferência para mim mesmo são marcados', async () => {
  const { converterConta, converterMovimento } = await carregar();
  const c = converterConta(contaCorrente);
  const pix = converterMovimento({ id: 't1', date: '2026-12-05T00:00:00.000Z', description: 'Pix enviado', amount: -50, category: 'Transfer - PIX',
    paymentData: { paymentMethod: 'PIX', payer: { documentNumber: { value: '111' } }, receiver: { documentNumber: { value: '222' } } } }, c);
  assert.equal(pix.data, '2026-12-05'); assert.equal(pix.valor, -50); assert.equal(pix.metodo, 'PIX'); assert.equal(pix.pagFatura, false); assert.equal(pix.mesmoTitular, false);
  const fatura = converterMovimento({ id: 't2', date: '2026-12-10T00:00:00.000Z', description: 'Pagamento de fatura', amount: -800, category: 'Credit card payment' }, c);
  assert.equal(fatura.pagFatura, true);
  const mesmo = converterMovimento({ id: 't3', date: '2026-12-11T00:00:00.000Z', description: 'Transferência', amount: -100,
    paymentData: { payer: { documentNumber: { value: '123.456.789-00' } }, receiver: { documentNumber: { value: '12345678900' } } } }, c);
  assert.equal(mesmo.mesmoTitular, true);
  assert.ok(!JSON.stringify(mesmo).includes('12345678900'), 'não guarda CPF');
});

test('compra parcelada no cartão e fatura', async () => {
  const { converterConta, converterMovimento, converterFatura } = await carregar();
  const k = converterConta(cartao);
  const compra = converterMovimento({ id: 't4', date: '2026-12-03T00:00:00.000Z', description: 'Loja X', amount: 150, category: 'Shopping',
    creditCardMetadata: { billId: 'b1', installmentNumber: 2, totalInstallments: 5, purchaseDate: '2026-11-03T00:00:00.000Z' }, merchant: { name: 'LOJA X LTDA' } }, k);
  assert.deepEqual([compra.tipoConta, compra.fatura, compra.parcela, compra.parcelas, compra.compra, compra.loja], ['cartao', 'b1', 2, 5, '2026-11-03', 'LOJA X LTDA']);
  const f = converterFatura({ id: 'b1', billClosingDate: '2026-11-20T00:00:00Z', dueDate: '2026-11-27T00:00:00Z', totalAmount: 812.345, payments: [{ amount: 800 }, { amount: 12.35 }] }, k.id);
  assert.deepEqual([f.fechamento, f.vencimento, f.total, f.pago], ['2026-11-20', '2026-11-27', 812.35, 812.35]);
});

test('agrupa por mês e lista os meses do período', async () => {
  const { porMes, mesesEntre } = await carregar();
  const m = porMes([{ data: '2026-12-09' }, { data: '2026-11-30' }, { data: '2026-12-01' }, { data: null }]);
  assert.deepEqual(Object.keys(m).sort(), ['2026-11', '2026-12']);
  assert.deepEqual(m['2026-12'].map(x => x.data), ['2026-12-01', '2026-12-09']);
  assert.deepEqual(mesesEntre('2026-10-01', '2027-01-15'), ['2026-10', '2026-11', '2026-12', '2027-01']);
});
