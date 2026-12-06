// PIN e biometria
// ─── PIN / BIOMETRIA ──────────────────────────────────────────────────────────
let _pinBuffer = '';
let _pinMode = 'unlock'; // 'unlock' | 'set' | 'confirm'
let _pinTemp = '';

async function initPinLock() {
  const pinEnabled = localStorage.getItem('financa_pin_enabled') === '1';
  const biometricEnabled = localStorage.getItem('financa_bio_enabled') === '1';
  updatePinSettingsUI();
  if (pinEnabled) {
    showPinLock('unlock');
    if (biometricEnabled) {
      document.getElementById('biometricLockBtn').style.display = '';
      setTimeout(tryBiometric, 400);
    }
  }
}

function showPinLock(mode) {
  _pinMode = mode;
  _pinBuffer = '';
  _pinTemp = '';
  updatePinDots();
  const screen = document.getElementById('pinLockScreen');
  screen.classList.add('visible');
  const titles = { unlock: 'Digite seu PIN', set: 'Defina um PIN de 4 dígitos', confirm: 'Confirme seu PIN' };
  document.getElementById('pinLockTitle').textContent = titles[mode] || 'Digite seu PIN';
  document.getElementById('pinError').textContent = '';
}

function hidePinLock() {
  document.getElementById('pinLockScreen').classList.remove('visible');
}

function pinKeyPress(k) {
  if (k === '⌫') {
    _pinBuffer = _pinBuffer.slice(0, -1);
  } else if (k !== '' && _pinBuffer.length < 4) {
    _pinBuffer += k;
  }
  updatePinDots();
  if (_pinBuffer.length === 4) setTimeout(processPinInput, 150);
}

function updatePinDots() {
  document.querySelectorAll('.pin-dot').forEach((d, i) => {
    d.classList.toggle('filled', i < _pinBuffer.length);
  });
}

// PIN guardado como hash PBKDF2-SHA256 com salt aleatório (nunca em texto puro)
const PIN_ITERATIONS = 150000;

function _bufToHex(buf) {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
function _hexToBuf(hex) {
  return new Uint8Array(hex.match(/../g).map(h => parseInt(h, 16)));
}

async function hashPin(pin, saltHex) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: _hexToBuf(saltHex), iterations: PIN_ITERATIONS, hash: 'SHA-256' }, key, 256);
  return _bufToHex(bits);
}

async function storePin(pin) {
  const saltHex = _bufToHex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashPin(pin, saltHex);
  localStorage.setItem('financa_pin_salt', saltHex);
  localStorage.setItem('financa_pin_hash', hash);
  localStorage.removeItem('financa_pin'); // remove PIN antigo em texto puro, se existir
}

async function verifyPin(pin) {
  const saltHex = localStorage.getItem('financa_pin_salt');
  const hash = localStorage.getItem('financa_pin_hash');
  if (saltHex && hash) return (await hashPin(pin, saltHex)) === hash;
  // Migração: versões antigas guardavam o PIN em texto puro
  const legacy = localStorage.getItem('financa_pin');
  if (legacy !== null && pin === legacy) {
    await storePin(pin);
    return true;
  }
  return false;
}

function clearStoredPin() {
  localStorage.removeItem('financa_pin');
  localStorage.removeItem('financa_pin_hash');
  localStorage.removeItem('financa_pin_salt');
}

async function processPinInput() {
  if (_pinMode === 'unlock') {
    if (await verifyPin(_pinBuffer)) {
      hidePinLock();
    } else {
      document.getElementById('pinError').textContent = 'PIN incorreto';
      _pinBuffer = '';
      updatePinDots();
      const dots = document.getElementById('pinDots');
      dots.style.animation = 'none';
      setTimeout(() => { dots.style.animation = 'pinShake 0.3s ease'; }, 10);
    }
  } else if (_pinMode === 'set') {
    _pinTemp = _pinBuffer;
    _pinBuffer = '';
    updatePinDots();
    _pinMode = 'confirm';
    document.getElementById('pinLockTitle').textContent = 'Confirme seu PIN';
  } else if (_pinMode === 'confirm') {
    if (_pinBuffer === _pinTemp) {
      try {
        await storePin(_pinBuffer);
      } catch (e) {
        document.getElementById('pinError').textContent = 'Não foi possível salvar o PIN neste dispositivo';
        _pinBuffer = ''; _pinTemp = '';
        _pinMode = 'set';
        updatePinDots();
        return;
      }
      localStorage.setItem('financa_pin_enabled', '1');
      hidePinLock();
      updatePinSettingsUI();
      // Reabre configurações para o usuário ver o status atualizado
      openSettings();
    } else {
      document.getElementById('pinError').textContent = 'PINs diferentes, tente novamente';
      _pinBuffer = ''; _pinTemp = '';
      _pinMode = 'set';
      updatePinDots();
      document.getElementById('pinLockTitle').textContent = 'Defina um PIN de 4 dígitos';
    }
  }
}

function togglePinSetting() {
  const enabled = localStorage.getItem('financa_pin_enabled') === '1';
  if (enabled) {
    if (confirm('Desativar bloqueio por PIN?')) {
      localStorage.removeItem('financa_pin_enabled');
      clearStoredPin();
      localStorage.removeItem('financa_bio_enabled');
      updatePinSettingsUI();
    }
  } else {
    // Fecha settings e abre tela de definição de PIN
    document.getElementById('settingsModal').style.display = 'none';
    showPinLock('set');
  }
}

async function toggleBiometric() {
  const enabled = localStorage.getItem('financa_bio_enabled') === '1';
  const pinEnabled = localStorage.getItem('financa_pin_enabled') === '1';
  if (!pinEnabled) { alert('Ative o PIN primeiro.'); return; }
  if (enabled) {
    localStorage.removeItem('financa_bio_enabled');
    localStorage.removeItem('financa_bio_cred_id');
    updatePinSettingsUI();
    return;
  }
  const ok = await registerBiometric();
  if (ok) {
    localStorage.setItem('financa_bio_enabled', '1');
    updatePinSettingsUI();
    alert('Biometria ativada com sucesso!');
  } else {
    // Esconde o botão pois dispositivo não suporta
    const btn = document.getElementById('biometricBtn');
    if (btn) btn.style.display = 'none';
    alert('Biometria não disponível neste dispositivo. Use apenas o PIN.');
  }
}

async function tryBiometric() {
  const ok = await tryBiometricAuth();
  if (ok) hidePinLock();
}

async function tryBiometricAuth() {
  try {
    const Plugins = window.Capacitor?.Plugins;
    // capacitor-native-biometric expõe NativeBiometric
    const Bio = Plugins?.NativeBiometric;
    if (!Bio) return false;

    // Verifica se biometria está disponível
    const result = await Bio.isAvailable();
    if (!result.isAvailable) return false;

    // Solicita autenticação
    await Bio.verifyIdentity({
      reason: 'Confirme sua identidade para acessar o finança',
      title: 'Autenticação',
      subtitle: 'Use sua biometria',
      description: '',
      negativeButtonText: 'Cancelar',
      useFallback: false,
      maxAttempts: 3
    });
    return true;
  } catch { return false; }
}

async function registerBiometric() {
  // Com capacitor-native-biometric não há "registro" — apenas verifica disponibilidade
  return await tryBiometricAuth();
}

function updatePinSettingsUI() {
  const pinEnabled = localStorage.getItem('financa_pin_enabled') === '1';
  const bioEnabled = localStorage.getItem('financa_bio_enabled') === '1';
  const statusEl = document.getElementById('pinStatusText');
  const toggleEl = document.getElementById('pinToggleBtn');
  const bioEl    = document.getElementById('biometricBtnText');
  const bioBtn   = document.getElementById('biometricBtn');
  if (statusEl) statusEl.textContent = pinEnabled ? 'Ativo' : 'Desativado';
  if (toggleEl) { toggleEl.textContent = pinEnabled ? 'Desativar' : 'Ativar'; toggleEl.style.color = pinEnabled ? 'var(--expense)' : 'var(--muted)'; toggleEl.style.borderColor = pinEnabled ? 'rgba(255,107,107,0.4)' : 'var(--border)'; }
  if (bioEl) bioEl.textContent = bioEnabled ? 'Desativar biometria' : 'Ativar biometria';
  if (bioBtn) {
    bioBtn.style.opacity = pinEnabled ? '1' : '0.4';
    // Verifica suporte via plugin NativeBiometric
    const Bio = window.Capacitor?.Plugins?.NativeBiometric;
    if (Bio) {
      Bio.isAvailable()
        .then(r => { if (bioBtn) bioBtn.style.display = r.isAvailable ? '' : 'none'; })
        .catch(() => { if (bioBtn) bioBtn.style.display = 'none'; });
    } else if (window.Capacitor?.isNativePlatform?.()) {
      // Rodando no APK mas plugin não instalado — esconde
      bioBtn.style.display = 'none';
    }
    // No browser deixa visível para teste
  }
  const lockBtn = document.getElementById('biometricLockBtn');
  if (lockBtn) lockBtn.style.display = bioEnabled ? '' : 'none';
}
