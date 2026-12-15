/**
 * MED-QUIZ Zero-Knowledge E2EE Shared Engine & Navbar Controller (100% Free on Cloudflare D1)
 * - Mounts the Account / Profile button in the navbar of Hub & Quiz (routes to dedicated ./account.html).
 * - Exposes shared Web Crypto (SHA-256, PBKDF2-100k, AES-256-GCM), deviceHash, avatar compression, and auto-sync.
 */
(function () {
  const PROXY_BASE = 'https://med-quiz-ai-proxy.med-quiz-iuhw.workers.dev';
  const ZK_STATE_KEY = 'med_quiz_zk_session_v1';
  const ZK_REG_FLAG = 'med_quiz_zk_device_registered_v1';
  const IDB_NAME = 'med_quiz_zk_meta_db';
  const AVATAR_COLORS = ['#18181b', '#0d9488', '#2563eb', '#059669', '#d97706', '#e11d48'];
  const NAV_LABELS = { en: 'Account', vi: 'Tài khoản', ja: 'アカウント', ko: '계정', 'zh-CN': '账户', lo: 'ບັນຊີ' };

  const te = new TextEncoder();
  const td = new TextDecoder();

  function bufToHex(buf) {
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }
  function b64ToBuf(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }

  async function sha256Hex(str) {
    const hash = await crypto.subtle.digest('SHA-256', te.encode(str));
    return bufToHex(hash);
  }

  async function deriveZkKeys(userId, password) {
    const normUid = String(userId || '').trim().toLowerCase();
    const uidHash = await sha256Hex('medquiz:uid:v1:' + normUid);
    const saltBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('medquiz:kdf:v1:' + uidHash)));
    const baseKey = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      baseKey,
      512
    );
    const full = new Uint8Array(bits);
    const authKey = bufToHex(full.slice(0, 32));
    const encRaw = full.slice(32, 64);
    const encKey = await crypto.subtle.importKey('raw', encRaw, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const encJwk = await crypto.subtle.exportKey('jwk', encKey);
    return { uidHash, authKey, encKey, encJwk };
  }

  async function importEncKey(jwk) {
    return crypto.subtle.importKey('jwk', jwk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function encryptVault(obj, encKey) {
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const plain = te.encode(JSON.stringify(obj));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, encKey, plain);
    return { vaultIv: bufToB64(iv.buffer), vaultCt: bufToB64(ct) };
  }

  async function decryptVault(vaultIv, vaultCt, encKey) {
    if (!vaultIv || !vaultCt) return null;
    const iv = new Uint8Array(b64ToBuf(vaultIv));
    const ct = b64ToBuf(vaultCt);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, encKey, ct);
    return JSON.parse(td.decode(plain));
  }

  async function computeDeviceHash() {
    let canvasSig = '';
    try {
      const c = document.createElement('canvas');
      c.width = 180; c.height = 36;
      const ctx = c.getContext('2d');
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial, sans-serif';
      ctx.fillStyle = '#0d9488';
      ctx.fillRect(2, 2, 40, 20);
      ctx.fillStyle = '#18181b';
      ctx.fillText('MED-QUIZ-ZK-v1', 8, 8);
      canvasSig = c.toDataURL().slice(-64);
    } catch (_) {}
    const tz = (Intl && Intl.DateTimeFormat) ? (Intl.DateTimeFormat().resolvedOptions().timeZone || '') : '';
    const sig = [
      navigator.platform || '',
      (screen && screen.width) + 'x' + (screen && screen.height) + 'x' + (screen && screen.colorDepth),
      tz,
      String(navigator.hardwareConcurrency || ''),
      String(navigator.maxTouchPoints || 0),
      canvasSig
    ].join('|');
    return sha256Hex('medquiz:dev:v1:' + sig);
  }

  function idbOpen() {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('meta')) req.result.createObjectStore('meta'); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) { resolve(null); }
    });
  }
  async function markDeviceRegisteredLocal() {
    try { localStorage.setItem(ZK_REG_FLAG, '1'); } catch (_) {}
    const db = await idbOpen();
    if (!db) return;
    try {
      const tx = db.transaction('meta', 'readwrite');
      tx.objectStore('meta').put('1', 'registered');
    } catch (_) {}
  }
  async function isDeviceRegisteredLocal() {
    try { if (localStorage.getItem(ZK_REG_FLAG) === '1') return true; } catch (_) {}
    const db = await idbOpen();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction('meta', 'readonly');
        const r = tx.objectStore('meta').get('registered');
        r.onsuccess = () => resolve(r.result === '1');
        r.onerror = () => resolve(false);
      } catch (_) { resolve(false); }
    });
  }

  function loadZkSession() {
    try {
      const raw = localStorage.getItem(ZK_STATE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }
  function saveZkSession(sess) {
    try {
      if (!sess) localStorage.removeItem(ZK_STATE_KEY);
      else localStorage.setItem(ZK_STATE_KEY, JSON.stringify(sess));
    } catch (_) {}
  }

  function collectLocalVaultPayload(profile) {
    let progress = null, sessions = null, aiChats = null;
    try { progress = JSON.parse(localStorage.getItem('iuhw_id_quiz_progress_v3') || 'null'); } catch (_) {}
    try { sessions = JSON.parse(localStorage.getItem('iuhw_sessions_v1') || 'null'); } catch (_) {}
    try { aiChats = JSON.parse(localStorage.getItem('iuhw_ai_chats_v1') || 'null'); } catch (_) {}
    return {
      v: 1,
      profile: profile || { displayName: '', avatarDataUrl: '', avatarColor: AVATAR_COLORS[1] },
      progress,
      sessions,
      aiChats,
      theme: localStorage.getItem('med_quiz_theme_v1') || null,
      lang: localStorage.getItem('med_quiz_ui_lang_v1') || null,
      updatedAt: Date.now()
    };
  }

  function applyVaultToLocal(vault) {
    if (!vault || typeof vault !== 'object') return;
    try {
      if (vault.progress && typeof vault.progress === 'object') {
        localStorage.setItem('iuhw_id_quiz_progress_v3', JSON.stringify(vault.progress));
      }
      if (Array.isArray(vault.sessions)) {
        localStorage.setItem('iuhw_sessions_v1', JSON.stringify(vault.sessions));
      }
      if (Array.isArray(vault.aiChats)) {
        localStorage.setItem('iuhw_ai_chats_v1', JSON.stringify(vault.aiChats));
      }
      if (vault.theme) {
        localStorage.setItem('med_quiz_theme_v1', vault.theme);
        localStorage.setItem('iuhw_quiz_hub_theme', vault.theme);
        localStorage.setItem('iuhw_id_quiz_theme', vault.theme);
      }
      if (vault.lang) {
        localStorage.setItem('med_quiz_ui_lang_v1', vault.lang);
      }
    } catch (_) {}
  }

  function compressAvatarFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image file'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const size = 128;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  let syncTimer = null;
  let isSyncing = false;

  async function pushEncryptedVaultNow(explicitProfile) {
    const sess = loadZkSession();
    if (!sess || !sess.token || !sess.encJwk) return { ok: false, reason: 'not_signed_in' };
    if (isSyncing) return { ok: false, reason: 'busy' };
    isSyncing = true;
    try {
      const encKey = await importEncKey(sess.encJwk);
      const profile = explicitProfile || sess.profile || { displayName: '', avatarDataUrl: '', avatarColor: AVATAR_COLORS[1] };
      const payload = collectLocalVaultPayload(profile);
      const { vaultIv, vaultCt } = await encryptVault(payload, encKey);
      const res = await fetch(PROXY_BASE + '/sync', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + sess.token
        },
        body: JSON.stringify({ vaultIv, vaultCt })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          saveZkSession(null);
          renderNavAccountBtn();
        }
        throw new Error(data.error || ('HTTP ' + res.status));
      }
      sess.profile = profile;
      sess.lastSyncedAt = data.updatedAt || Date.now();
      saveZkSession(sess);
      renderNavAccountBtn();
      return { ok: true, updatedAt: sess.lastSyncedAt };
    } catch (e) {
      return { ok: false, error: e.message || String(e) };
    } finally {
      isSyncing = false;
    }
  }

  function scheduleAutoSync() {
    const sess = loadZkSession();
    if (!sess || !sess.token) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { pushEncryptedVaultNow(); }, 2500);
  }

  const WATCH_KEYS = new Set(['iuhw_id_quiz_progress_v3', 'iuhw_sessions_v1', 'iuhw_ai_chats_v1']);
  try {
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      origSetItem.apply(this, arguments);
      if (this === window.localStorage && WATCH_KEYS.has(k)) {
        scheduleAutoSync();
      }
    };
  } catch (_) {}

  function injectNavStyles() {
    if (document.getElementById('zkAuthNavStyles')) return;
    const st = document.createElement('style');
    st.id = 'zkAuthNavStyles';
    st.textContent = `
      .zk-nav-btn {
        display: inline-flex; align-items: center; gap: 7px; height: 32px; padding: 0 11px;
        border-radius: 999px; border: 1px solid var(--border, #d4d4d8);
        background: var(--surface, var(--content, #f4f4f5)); color: var(--fg, var(--foreground, #18181b));
        font-family: inherit; font-size: 0.76rem; font-weight: 600; cursor: pointer; text-decoration: none;
        transition: border-color 140ms ease, background-color 140ms ease; white-space: nowrap;
      }
      .zk-nav-btn:hover { border-color: var(--fg, var(--foreground, #18181b)); }
      .zk-av-sm {
        width: 22px; height: 22px; border-radius: 999px; overflow: hidden; flex-shrink: 0;
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 0.68rem; font-weight: 800; color: #fff; background: #0d9488;
      }
      .zk-av-sm img { width: 100%; height: 100%; object-fit: cover; display: block; }
    `;
    document.head.appendChild(st);
  }

  function renderAvatarHtml(profile, sizeClass) {
    const name = (profile && profile.displayName || '').trim();
    const initials = name ? name.slice(0, 2).toUpperCase() : 'ZK';
    const bg = (profile && profile.avatarColor) || AVATAR_COLORS[1];
    if (profile && profile.avatarDataUrl) {
      return `<span class="${sizeClass}" style="background:${bg};"><img src="${profile.avatarDataUrl}" alt="Avatar" /></span>`;
    }
    return `<span class="${sizeClass}" style="background:${bg};">${initials.replace(/[<>&"]/g, '')}</span>`;
  }

  function renderNavAccountBtn() {
    const btn = document.getElementById('zkAccountNavBtn');
    if (!btn) return;
    const sess = loadZkSession();
    const uiLang = localStorage.getItem('med_quiz_ui_lang_v1') || 'en';
    if (sess && sess.token) {
      const p = sess.profile || {};
      const label = (p.displayName || NAV_LABELS[uiLang] || 'Account').slice(0, 18);
      btn.innerHTML = `${renderAvatarHtml(p, 'zk-av-sm')}<span>${label.replace(/[<>&"]/g, '')}</span>`;
    } else {
      const lbl = NAV_LABELS[uiLang] || 'Account';
      btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg><span>${lbl}</span>`;
    }
  }

  function mountNavButton() {
    if (document.getElementById('zkAccountNavBtn')) return;
    if (window.location.pathname.endsWith('account.html')) return;
    const hubTarget = document.getElementById('aiKeyBtn') || document.getElementById('aiAccessBtn');
    const quizTarget = document.getElementById('resetBtn') || document.getElementById('saveLoadBtn');
    const target = hubTarget || quizTarget;
    if (!target || !target.parentNode) return;

    const a = document.createElement('a');
    a.id = 'zkAccountNavBtn';
    a.className = 'zk-nav-btn';
    a.href = './account.html?v=v46';
    target.parentNode.insertBefore(a, target.nextSibling);
    renderNavAccountBtn();

    // Update label live when global language changes
    window.addEventListener('storage', (e) => { if (e.key === 'med_quiz_ui_lang_v1') renderNavAccountBtn(); });
    document.querySelectorAll('#hubLangSel, #siteLangSel').forEach(sel => {
      sel.addEventListener('change', () => setTimeout(renderNavAccountBtn, 30));
    });
  }

  async function pullCloudIfNewerOnBoot() {
    const sess = loadZkSession();
    if (!sess || !sess.token || !sess.encJwk) return;
    try {
      const res = await fetch(PROXY_BASE + '/sync', { headers: { 'Authorization': 'Bearer ' + sess.token } });
      if (res.status === 401) { saveZkSession(null); renderNavAccountBtn(); return; }
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (data.updatedAt && data.updatedAt > (sess.lastSyncedAt || 0) && data.vaultIv && data.vaultCt) {
        const encKey = await importEncKey(sess.encJwk);
        const vault = await decryptVault(data.vaultIv, data.vaultCt, encKey);
        if (vault) {
          applyVaultToLocal(vault);
          if (vault.profile) sess.profile = vault.profile;
          sess.lastSyncedAt = data.updatedAt;
          saveZkSession(sess);
          renderNavAccountBtn();
        }
      }
    } catch (_) {}
  }

  function init() {
    injectNavStyles();
    mountNavButton();
    pullCloudIfNewerOnBoot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.MED_QUIZ_ZK = {
    PROXY_BASE,
    AVATAR_COLORS,
    deriveZkKeys,
    importEncKey,
    encryptVault,
    decryptVault,
    computeDeviceHash,
    markDeviceRegisteredLocal,
    isDeviceRegisteredLocal,
    loadZkSession,
    saveZkSession,
    collectLocalVaultPayload,
    applyVaultToLocal,
    compressAvatarFile,
    pushEncryptedVaultNow,
    scheduleAutoSync,
    renderAvatarHtml
  };
})();
