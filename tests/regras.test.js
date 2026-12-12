// Testa as regras de segurança do Firestore (firestore.rules) no emulador.
const { test, before, after, beforeEach } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, deleteDoc, getDocs, collection } = require('firebase/firestore');

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-controle-gastos',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const ana = () => env.authenticatedContext('ana').firestore();
const beto = () => env.authenticatedContext('beto').firestore();
const anonimo = () => env.unauthenticatedContext().firestore();
const mes = { txs: '[]' };
const dado = { valor: '{}' };

test('dono lê e grava os próprios dados', async () => {
  await assertSucceeds(setDoc(doc(ana(), 'usuarios/ana/meses/2026-12'), mes));
  await assertSucceeds(setDoc(doc(ana(), 'usuarios/ana/meses/sem-data'), mes));
  await assertSucceeds(setDoc(doc(ana(), 'usuarios/ana/dados/financa_rec'), dado));
  await assertSucceeds(getDocs(collection(ana(), 'usuarios/ana/meses')));
  await assertSucceeds(getDoc(doc(ana(), 'usuarios/ana/dados/financa_rec')));
  await assertSucceeds(deleteDoc(doc(ana(), 'usuarios/ana/meses/2026-12')));
});

test('outro usuário NÃO lê nem grava dados alheios', async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'usuarios/ana/meses/2026-12'), mes));
  await assertFails(getDoc(doc(beto(), 'usuarios/ana/meses/2026-12')));
  await assertFails(getDocs(collection(beto(), 'usuarios/ana/meses')));
  await assertFails(setDoc(doc(beto(), 'usuarios/ana/meses/2026-12'), mes));
  await assertFails(deleteDoc(doc(beto(), 'usuarios/ana/meses/2026-12')));
  await assertFails(setDoc(doc(beto(), 'usuarios/ana/dados/financa_rec'), dado));
});

test('sem login, nada é permitido', async () => {
  await assertFails(getDoc(doc(anonimo(), 'usuarios/ana/meses/2026-12')));
  await assertFails(setDoc(doc(anonimo(), 'usuarios/ana/meses/2026-12'), mes));
  await assertFails(getDocs(collection(anonimo(), 'usuarios')));
});

test('não dá para listar todos os usuários nem gravar fora da própria pasta', async () => {
  await assertFails(getDocs(collection(ana(), 'usuarios')));
  await assertFails(setDoc(doc(ana(), 'usuarios/ana'), { x: 1 }));
  await assertFails(setDoc(doc(ana(), 'outra-colecao/x'), { x: 1 }));
  await assertFails(setDoc(doc(ana(), 'usuarios/ana/outra/x'), { x: 1 }));
});

test('formato inválido é recusado', async () => {
  await assertFails(setDoc(doc(ana(), 'usuarios/ana/meses/dezembro'), mes));              // nome de mês inválido
  await assertFails(setDoc(doc(ana(), 'usuarios/ana/meses/2026-12'), { txs: [] }));        // não é texto
  await assertFails(setDoc(doc(ana(), 'usuarios/ana/meses/2026-12'), { txs: '[]', admin: true })); // campo extra
  await assertFails(setDoc(doc(ana(), 'usuarios/ana/dados/qualquer'), dado));              // chave desconhecida
  await assertFails(setDoc(doc(ana(), 'usuarios/ana/dados/financa_rec'), { valor: 'x'.repeat(900001) })); // grande demais
});

test('dados do banco: o dono só lê (e apaga); ninguém grava pelo app; outro usuário não lê', async () => {
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'usuarios/ana/banco/resumo'), { json: '{}' });
    await setDoc(doc(c.firestore(), 'usuarios/ana/banco_mov/2026-12'), { json: '[]' });
  });
  await assertSucceeds(getDoc(doc(ana(), 'usuarios/ana/banco/resumo')));
  await assertSucceeds(getDocs(collection(ana(), 'usuarios/ana/banco_mov')));
  await assertFails(setDoc(doc(ana(), 'usuarios/ana/banco/resumo'), { json: '{"x":1}' }));
  await assertFails(setDoc(doc(ana(), 'usuarios/ana/banco_mov/2026-11'), { json: '[]' }));
  await assertFails(getDoc(doc(beto(), 'usuarios/ana/banco/resumo')));
  await assertFails(getDocs(collection(beto(), 'usuarios/ana/banco_mov')));
  await assertFails(getDoc(doc(anonimo(), 'usuarios/ana/banco/resumo')));
  await assertSucceeds(deleteDoc(doc(ana(), 'usuarios/ana/banco_mov/2026-12')));
});
