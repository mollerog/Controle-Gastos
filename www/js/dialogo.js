// Janelas de confirmação e aviso no estilo do app (substituem confirm()/alert() do navegador).
//   await confirmar('Mensagem', { titulo, confirmar: 'Sair', perigo: true })  → true/false
//   await avisar('Mensagem', { titulo })                                     → true
let _dialogoResolver = null;

function dialogo({ titulo = '', mensagem = '', icone = '', confirmar = 'OK', cancelar = null, perigo = false } = {}) {
  // Se já houver um diálogo aberto, ele é cancelado antes de abrir o novo
  if (_dialogoResolver) _dialogoFechar(false);
  const el = document.getElementById('dialogoApp');
  document.getElementById('dialogoIcone').textContent = icone;
  document.getElementById('dialogoIcone').style.display = icone ? '' : 'none';
  document.getElementById('dialogoTitulo').textContent = titulo;
  document.getElementById('dialogoTitulo').style.display = titulo ? '' : 'none';
  document.getElementById('dialogoMensagem').textContent = mensagem;   // textContent: nunca interpreta HTML
  const ok = document.getElementById('dialogoOk');
  const cancel = document.getElementById('dialogoCancelar');
  ok.textContent = confirmar;
  ok.classList.toggle('perigo', !!perigo);
  cancel.textContent = cancelar || '';
  cancel.style.display = cancelar ? '' : 'none';
  el.classList.add('visivel');
  setTimeout(() => ok.focus(), 50);
  return new Promise(resolve => { _dialogoResolver = resolve; });
}

function _dialogoFechar(resultado) {
  document.getElementById('dialogoApp').classList.remove('visivel');
  const r = _dialogoResolver;
  _dialogoResolver = null;
  if (r) r(resultado);
}

function confirmar(mensagem, opcoes = {}) {
  return dialogo({ cancelar: 'Cancelar', ...opcoes, mensagem });
}

function avisar(mensagem, opcoes = {}) {
  return dialogo({ ...opcoes, mensagem, cancelar: null });
}

document.addEventListener('keydown', e => {
  if (!_dialogoResolver) return;
  if (e.key === 'Escape') { e.preventDefault(); _dialogoFechar(false); }
});
