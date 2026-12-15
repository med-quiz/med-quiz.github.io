/**
 * MED-QUIZ Zero-Knowledge End-to-End Encrypted Account & Cross-Device Sync (100% Free on Cloudflare D1)
 * - User ID is SHA-256 hashed client-side before leaving the browser (server never sees plaintext User ID).
 * - Password (min 8 chars) is stretched via PBKDF2-SHA256 (100,000 iterations) into two independent 256-bit keys:
 *     1) authKey -> sent to server for verification (server hashes again with random salt).
 *     2) encKey  -> NEVER leaves the browser; encrypts/decrypts the vault via AES-256-GCM.
 * - Display Name, Avatar (compressed 128x128 JPEG), Quiz Progress, Sessions, AI Chats, Theme & Language
 *   are all encrypted inside the client-side vault before uploading to Cloudflare D1.
 * - 1-registration-per-device guard: local marker (localStorage + IndexedDB) + server-side UNIQUE deviceHash.
 */
(function () {
  const PROXY_BASE = 'https://med-quiz-ai-proxy.med-quiz-iuhw.workers.dev';
  const ZK_STATE_KEY = 'med_quiz_zk_session_v1';
  const ZK_REG_FLAG = 'med_quiz_zk_device_registered_v1';
  const IDB_NAME = 'med_quiz_zk_meta_db';
  const AVATAR_COLORS = ['#18181b', '#0d9488', '#2563eb', '#059669', '#d97706', '#e11d48'];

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

  // IndexedDB persistent device-registered marker (Layer 1 alongside localStorage)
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
    updateSyncBadge('Syncing...');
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
          updateSyncBadge('Session expired');
        }
        throw new Error(data.error || ('HTTP ' + res.status));
      }
      sess.profile = profile;
      sess.lastSyncedAt = data.updatedAt || Date.now();
      saveZkSession(sess);
      renderNavAccountBtn();
      updateSyncBadge('Synced');
      return { ok: true, updatedAt: sess.lastSyncedAt };
    } catch (e) {
      updateSyncBadge('Sync failed');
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

  // Watch localStorage writes for progress / sessions / aiChats so cross-device sync is automatic!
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

  // ==================== INJECT CSS + MODAL + NAVBAR BUTTON ====================
  function injectStyles() {
    if (document.getElementById('zkAuthStyles')) return;
    const st = document.createElement('style');
    st.id = 'zkAuthStyles';
    st.textContent = `
      .zk-nav-btn {
        display: inline-flex; align-items: center; gap: 7px; height: 32px; padding: 0 11px;
        border-radius: 999px; border: 1px solid var(--border, #d4d4d8);
        background: var(--surface, var(--content, #f4f4f5)); color: var(--fg, var(--foreground, #18181b));
        font-family: inherit; font-size: 0.76rem; font-weight: 600; cursor: pointer;
        transition: border-color 140ms ease, background-color 140ms ease; white-space: nowrap;
      }
      .zk-nav-btn:hover { border-color: var(--fg, var(--foreground, #18181b)); }
      .zk-av-sm {
        width: 22px; height: 22px; border-radius: 999px; overflow: hidden; flex-shrink: 0;
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 0.68rem; font-weight: 800; color: #fff; background: #0d9488;
      }
      .zk-av-sm img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .zk-modal-bg {
        position: fixed; inset: 0; z-index: 9998; background: rgba(0,0,0,0.52);
        backdrop-filter: blur(4px); display: none; align-items: center; justify-content: center; padding: 16px;
      }
      .zk-modal-bg.open { display: flex; }
      .zk-modal-card {
        width: 100%; max-width: 420px; border-radius: 16px;
        background: var(--card, #ffffff); color: var(--fg, var(--foreground, #18181b));
        border: 1px solid var(--border, #e4e4e7); padding: 20px;
        box-shadow: 0 20px 50px rgba(0,0,0,0.22); font-family: inherit;
      }
      .zk-tabs { display: flex; gap: 4px; padding: 3px; border-radius: 10px; background: var(--surface, var(--content, #f4f4f5)); margin-bottom: 14px; }
      .zk-tab {
        flex: 1; padding: 7px 10px; border: none; border-radius: 8px; background: transparent;
        color: var(--muted, var(--muted-foreground, #71717a)); font-size: 0.78rem; font-weight: 700; cursor: pointer;
      }
      .zk-tab.on { background: var(--card, #fff); color: var(--fg, var(--foreground, #18181b)); box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
      .zk-label { display: block; font-size: 0.73rem; font-weight: 700; color: var(--muted, var(--muted-foreground, #71717a)); margin-bottom: 4px; }
      .zk-input {
        width: 100%; box-sizing: border-box; padding: 9px 11px; border-radius: 9px;
        border: 1px solid var(--border, #d4d4d8); background: var(--surface, var(--content, #f4f4f5));
        color: var(--fg, var(--foreground, #18181b)); font-family: inherit; font-size: 0.82rem; outline: none;
      }
      .zk-input:focus { border-color: #0d9488; }
      .zk-field { margin-bottom: 11px; }
      .zk-note {
        font-size: 0.71rem; line-height: 1.45; padding: 8px 10px; border-radius: 9px;
        background: color-mix(in srgb, #0d9488 10%, transparent); border: 1px solid color-mix(in srgb, #0d9488 30%, transparent);
        color: var(--fg, var(--foreground, #18181b)); margin-bottom: 12px;
      }
      .zk-err { font-size: 0.75rem; color: #dc2626; min-height: 18px; margin-bottom: 8px; font-weight: 600; }
      .zk-ok { font-size: 0.75rem; color: #0d9488; min-height: 18px; margin-bottom: 8px; font-weight: 600; }
      .zk-btn-pri {
        width: 100%; padding: 10px 14px; border-radius: 10px; border: none; cursor: pointer;
        background: var(--primary, var(--fg, #18181b)); color: var(--primary-fg, var(--primary-foreground, #fff));
        font-family: inherit; font-size: 0.82rem; font-weight: 700;
      }
      .zk-btn-pri:disabled { opacity: 0.5; cursor: not-allowed; }
      .zk-btn-sec {
        padding: 8px 12px; border-radius: 9px; border: 1px solid var(--border, #d4d4d8);
        background: var(--surface, var(--content, #f4f4f5)); color: var(--fg, var(--foreground, #18181b));
        font-family: inherit; font-size: 0.77rem; font-weight: 600; cursor: pointer;
      }
      .zk-av-lg {
        width: 58px; height: 58px; border-radius: 999px; overflow: hidden; flex-shrink: 0;
        display: flex; align-items: center; justify-content: center;
        font-size: 1.25rem; font-weight: 800; color: #fff; background: #0d9488;
        border: 2px solid var(--border, #d4d4d8);
      }
      .zk-av-lg img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .zk-swatches { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
      .zk-swatch {
        width: 22px; height: 22px; border-radius: 999px; border: 2px solid transparent; cursor: pointer; padding: 0;
      }
      .zk-swatch.on { border-color: var(--fg, var(--foreground, #18181b)); transform: scale(1.1); }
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

  function updateSyncBadge(txt) {
    const el = document.getElementById('zkSyncStatusTxt');
    if (el) el.textContent = txt;
  }

  function renderNavAccountBtn() {
    const btn = document.getElementById('zkAccountNavBtn');
    if (!btn) return;
    const sess = loadZkSession();
    if (sess && sess.token) {
      const p = sess.profile || {};
      const label = (p.displayName || 'Synced Account').slice(0, 18);
      btn.innerHTML = `${renderAvatarHtml(p, 'zk-av-sm')}<span>${label.replace(/[<>&"]/g, '')}</span>`;
      btn.title = 'Zero-Knowledge Encrypted Sync active — click to manage profile & avatar';
    } else {
      btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg><span>Account</span>`;
      btn.title = 'Sign in or create an anonymous Zero-Knowledge account to sync progress across devices';
    }
  }

  function buildModalDom() {
    if (document.getElementById('zkAuthModal')) return;
    const div = document.createElement('div');
    div.id = 'zkAuthModal';
    div.className = 'zk-modal-bg';
    div.setAttribute('role', 'dialog');
    div.setAttribute('aria-modal', 'true');
    div.innerHTML = `
      <div class="zk-modal-card" onclick="event.stopPropagation()">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <strong id="zkModalHeading" style="font-size:0.98rem;">Zero-Knowledge Account</strong>
            <span style="font-size:0.65rem; font-weight:700; padding:2px 6px; border-radius:999px; background:color-mix(in srgb,#0d9488 15%,transparent); color:#0d9488;">E2EE</span>
          </div>
          <button id="zkModalCloseBtn" type="button" class="zk-btn-sec" style="padding:4px 9px;">✕</button>
        </div>

        <!-- SIGNED OUT VIEW -->
        <div id="zkSignedOutView">
          <div class="zk-tabs">
            <button id="zkTabLogin" type="button" class="zk-tab on">Sign In</button>
            <button id="zkTabRegister" type="button" class="zk-tab">Create Account</button>
          </div>

          <div class="zk-note" id="zkPrivacyNote">
            <strong>100% Anonymous &amp; End-to-End Encrypted:</strong> Your User ID is hashed and all progress, display name &amp; avatar are AES-256 encrypted on your device before sync. Even the server owner cannot see who you are or read your data. <em>Save your password — it cannot be recovered if lost.</em>
          </div>

          <form id="zkAuthForm" autocomplete="off">
            <div class="zk-field">
              <label class="zk-label" for="zkUserIdInput">User ID (free choice, min 3 chars)</label>
              <input id="zkUserIdInput" class="zk-input" type="text" placeholder="e.g. medstudent_2026" minlength="3" maxlength="48" required autocomplete="username" />
            </div>
            <div class="zk-field">
              <label class="zk-label" for="zkPassInput">Password (min 8 characters)</label>
              <input id="zkPassInput" class="zk-input" type="password" placeholder="At least 8 characters" minlength="8" maxlength="128" required autocomplete="current-password" />
            </div>
            <div id="zkRegExtraFields" style="display:none;">
              <div class="zk-field">
                <label class="zk-label" for="zkDisplayNameInput">Display Name (optional · encrypted)</label>
                <input id="zkDisplayNameInput" class="zk-input" type="text" placeholder="Optional nickname" maxlength="32" />
              </div>
              <div class="zk-field">
                <label class="zk-label">Avatar (optional · encrypted)</label>
                <div style="display:flex; align-items:center; gap:12px;">
                  <div id="zkRegAvatarPreview"></div>
                  <div style="flex:1; display:flex; flex-direction:column; gap:7px;">
                    <div id="zkRegSwatches" class="zk-swatches"></div>
                    <div style="display:flex; gap:6px; align-items:center;">
                      <label class="zk-btn-sec" style="display:inline-block; font-size:0.72rem; padding:5px 9px;">
                        Upload Photo
                        <input id="zkRegAvatarFile" type="file" accept="image/*" style="display:none;" />
                      </label>
                      <button id="zkRegAvatarClear" type="button" class="zk-btn-sec" style="font-size:0.72rem; padding:5px 9px; display:none;">Remove</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div id="zkAuthErr" class="zk-err"></div>
            <button id="zkAuthSubmitBtn" type="submit" class="zk-btn-pri">Sign In &amp; Sync</button>
          </form>
        </div>

        <!-- SIGNED IN PROFILE VIEW -->
        <div id="zkSignedInView" style="display:none;">
          <div style="display:flex; align-items:center; gap:14px; margin-bottom:14px;">
            <div id="zkProfAvatarPreview"></div>
            <div style="flex:1; min-width:0;">
              <div id="zkProfNameDisplay" style="font-size:0.95rem; font-weight:800; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"></div>
              <div style="font-size:0.72rem; color:var(--muted,var(--muted-foreground,#71717a)); margin-top:2px;">
                Cloud Sync: <strong id="zkSyncStatusTxt" style="color:#0d9488;">Synced</strong>
              </div>
            </div>
          </div>

          <div class="zk-field">
            <label class="zk-label" for="zkProfNameInput">Display Name (optional)</label>
            <input id="zkProfNameInput" class="zk-input" type="text" placeholder="Anonymous" maxlength="32" />
          </div>
          <div class="zk-field">
            <label class="zk-label">Avatar Color or Photo</label>
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
              <div id="zkProfSwatches" class="zk-swatches"></div>
              <div style="display:flex; gap:6px;">
                <label class="zk-btn-sec" style="display:inline-block; font-size:0.72rem; padding:5px 9px;">
                  Change Photo
                  <input id="zkProfAvatarFile" type="file" accept="image/*" style="display:none;" />
                </label>
                <button id="zkProfAvatarClear" type="button" class="zk-btn-sec" style="font-size:0.72rem; padding:5px 9px;">Reset</button>
              </div>
            </div>
          </div>

          <div id="zkProfMsg" class="zk-ok"></div>
          <div style="display:flex; gap:8px; margin-top:6px;">
            <button id="zkProfSaveBtn" type="button" class="zk-btn-pri" style="flex:1;">Save &amp; Sync Now</button>
            <button id="zkSignOutBtn" type="button" class="zk-btn-sec" style="color:#dc2626;">Sign Out</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(div);

    let authMode = 'login';
    let regAvatarColor = AVATAR_COLORS[1];
    let regAvatarDataUrl = '';
    let profAvatarColor = AVATAR_COLORS[1];
    let profAvatarDataUrl = '';

    function renderSwatches(containerId, activeColor, onPick) {
      const el = document.getElementById(containerId);
      if (!el) return;
      el.innerHTML = AVATAR_COLORS.map(c => `<button type="button" class="zk-swatch ${c === activeColor ? 'on' : ''}" data-c="${c}" style="background:${c};" aria-label="Color ${c}"></button>`).join('');
      el.querySelectorAll('.zk-swatch').forEach(b => b.addEventListener('click', () => onPick(b.dataset.c)));
    }

    function refreshRegAvatar() {
      const p = { displayName: document.getElementById('zkDisplayNameInput').value, avatarColor: regAvatarColor, avatarDataUrl: regAvatarDataUrl };
      document.getElementById('zkRegAvatarPreview').innerHTML = renderAvatarHtml(p, 'zk-av-lg');
      document.getElementById('zkRegAvatarClear').style.display = regAvatarDataUrl ? 'inline-block' : 'none';
      renderSwatches('zkRegSwatches', regAvatarColor, c => { regAvatarColor = c; regAvatarDataUrl = ''; refreshRegAvatar(); });
    }

    function refreshProfAvatar() {
      const p = { displayName: document.getElementById('zkProfNameInput').value, avatarColor: profAvatarColor, avatarDataUrl: profAvatarDataUrl };
      document.getElementById('zkProfAvatarPreview').innerHTML = renderAvatarHtml(p, 'zk-av-lg');
      document.getElementById('zkProfNameDisplay').textContent = (p.displayName || '').trim() || 'Anonymous';
      renderSwatches('zkProfSwatches', profAvatarColor, c => { profAvatarColor = c; profAvatarDataUrl = ''; refreshProfAvatar(); });
    }

    function setAuthMode(m) {
      authMode = m;
      document.getElementById('zkTabLogin').classList.toggle('on', m === 'login');
      document.getElementById('zkTabRegister').classList.toggle('on', m === 'register');
      document.getElementById('zkRegExtraFields').style.display = m === 'register' ? 'block' : 'none';
      document.getElementById('zkAuthSubmitBtn').textContent = m === 'register' ? 'Create Anonymous Account' : 'Sign In & Sync';
      document.getElementById('zkPassInput').setAttribute('autocomplete', m === 'register' ? 'new-password' : 'current-password');
      document.getElementById('zkAuthErr').textContent = '';
      if (m === 'register') refreshRegAvatar();
    }

    document.getElementById('zkTabLogin').addEventListener('click', () => setAuthMode('login'));
    document.getElementById('zkTabRegister').addEventListener('click', async () => {
      setAuthMode('register');
      if (await isDeviceRegisteredLocal()) {
        document.getElementById('zkAuthErr').textContent = 'This device has already registered an account. Please switch to Sign In.';
      }
    });
    document.getElementById('zkDisplayNameInput').addEventListener('input', refreshRegAvatar);
    document.getElementById('zkProfNameInput').addEventListener('input', refreshProfAvatar);

    document.getElementById('zkRegAvatarFile').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try { regAvatarDataUrl = await compressAvatarFile(f); refreshRegAvatar(); } catch (err) { document.getElementById('zkAuthErr').textContent = err.message; }
    });
    document.getElementById('zkRegAvatarClear').addEventListener('click', () => { regAvatarDataUrl = ''; refreshRegAvatar(); });

    document.getElementById('zkProfAvatarFile').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try { profAvatarDataUrl = await compressAvatarFile(f); refreshProfAvatar(); } catch (err) { document.getElementById('zkProfMsg').textContent = err.message; }
    });
    document.getElementById('zkProfAvatarClear').addEventListener('click', () => { profAvatarDataUrl = ''; refreshProfAvatar(); });

    function closeModal() { div.classList.remove('open'); }
    div.addEventListener('click', closeModal);
    document.getElementById('zkModalCloseBtn').addEventListener('click', closeModal);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && div.classList.contains('open')) closeModal(); });

    document.getElementById('zkAuthForm').addEventListener('submit', async e => {
      e.preventDefault();
      const errEl = document.getElementById('zkAuthErr');
      const submitBtn = document.getElementById('zkAuthSubmitBtn');
      errEl.textContent = '';

      const uid = document.getElementById('zkUserIdInput').value.trim();
      const pw = document.getElementById('zkPassInput').value;
      if (uid.length < 3) { errEl.textContent = 'User ID must be at least 3 characters.'; return; }
      if (pw.length < 8) { errEl.textContent = 'Password must be at least 8 characters.'; return; }

      if (authMode === 'register' && (await isDeviceRegisteredLocal())) {
        errEl.textContent = 'This device has already registered an account. Please sign in with your existing account.';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = authMode === 'register' ? 'Encrypting & Creating...' : 'Unlocking Vault...';
      try {
        const { uidHash, authKey, encKey, encJwk } = await deriveZkKeys(uid, pw);
        if (authMode === 'register') {
          const deviceHash = await computeDeviceHash();
          const profile = {
            displayName: document.getElementById('zkDisplayNameInput').value.trim(),
            avatarColor: regAvatarColor,
            avatarDataUrl: regAvatarDataUrl
          };
          const vaultObj = collectLocalVaultPayload(profile);
          const { vaultIv, vaultCt } = await encryptVault(vaultObj, encKey);
          const res = await fetch(PROXY_BASE + '/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uidHash, authKey, deviceHash, vaultIv, vaultCt })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
          await markDeviceRegisteredLocal();
          saveZkSession({ token: data.token, encJwk, profile, lastSyncedAt: data.updatedAt || Date.now() });
          renderNavAccountBtn();
          closeModal();
        } else {
          const res = await fetch(PROXY_BASE + '/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uidHash, authKey })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
          let profile = { displayName: '', avatarColor: AVATAR_COLORS[1], avatarDataUrl: '' };
          if (data.vaultIv && data.vaultCt) {
            const vault = await decryptVault(data.vaultIv, data.vaultCt, encKey);
            if (vault && vault.profile) profile = vault.profile;
            applyVaultToLocal(vault);
          }
          saveZkSession({ token: data.token, encJwk, profile, lastSyncedAt: data.updatedAt || Date.now() });
          renderNavAccountBtn();
          closeModal();
          window.location.reload();
        }
      } catch (err) {
        errEl.textContent = err.message || String(err);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = authMode === 'register' ? 'Create Anonymous Account' : 'Sign In & Sync';
      }
    });

    document.getElementById('zkProfSaveBtn').addEventListener('click', async () => {
      const btn = document.getElementById('zkProfSaveBtn');
      const msg = document.getElementById('zkProfMsg');
      btn.disabled = true;
      msg.textContent = 'Encrypting & syncing...';
      const profile = {
        displayName: document.getElementById('zkProfNameInput').value.trim(),
        avatarColor: profAvatarColor,
        avatarDataUrl: profAvatarDataUrl
      };
      const r = await pushEncryptedVaultNow(profile);
      btn.disabled = false;
      msg.textContent = r.ok ? 'Profile & progress encrypted and synced!' : ('Sync failed: ' + (r.error || 'unknown'));
    });

    document.getElementById('zkSignOutBtn').addEventListener('click', () => {
      saveZkSession(null);
      renderNavAccountBtn();
      closeModal();
    });

    window.openZkAccountModal = function () {
      const sess = loadZkSession();
      const outV = document.getElementById('zkSignedOutView');
      const inV = document.getElementById('zkSignedInView');
      if (sess && sess.token) {
        outV.style.display = 'none';
        inV.style.display = 'block';
        const p = sess.profile || {};
        document.getElementById('zkProfNameInput').value = p.displayName || '';
        profAvatarColor = p.avatarColor || AVATAR_COLORS[1];
        profAvatarDataUrl = p.avatarDataUrl || '';
        document.getElementById('zkProfMsg').textContent = '';
        updateSyncBadge(sess.lastSyncedAt ? ('Synced · ' + new Date(sess.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) : 'Synced');
        refreshProfAvatar();
      } else {
        outV.style.display = 'block';
        inV.style.display = 'none';
        document.getElementById('zkUserIdInput').value = '';
        document.getElementById('zkPassInput').value = '';
        setAuthMode('login');
      }
      div.classList.add('open');
    };
  }

  function mountNavButton() {
    if (document.getElementById('zkAccountNavBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'zkAccountNavBtn';
    btn.type = 'button';
    btn.className = 'zk-nav-btn';
    btn.addEventListener('click', () => { if (window.openZkAccountModal) window.openZkAccountModal(); });

    // Hub navbar: right beside #aiKeyBtn; Quiz header: right beside #resetBtn or in top-right toolbar
    const hubTarget = document.getElementById('aiKeyBtn') || document.getElementById('aiAccessBtn');
    const quizTarget = document.getElementById('resetBtn') || document.getElementById('saveLoadBtn');
    if (hubTarget && hubTarget.parentNode) {
      hubTarget.parentNode.insertBefore(btn, hubTarget.nextSibling);
    } else if (quizTarget && quizTarget.parentNode) {
      quizTarget.parentNode.insertBefore(btn, quizTarget.nextSibling);
    } else {
      return;
    }
    renderNavAccountBtn();
  }

  // Pull latest cloud vault silently on startup if signed in and cloud is newer
  async function pullCloudIfNewerOnBoot() {
    const sess = loadZkSession();
    if (!sess || !sess.token || !sess.encJwk) return;
    try {
      const res = await fetch(PROXY_BASE + '/sync', {
        headers: { 'Authorization': 'Bearer ' + sess.token }
      });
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
    injectStyles();
    buildModalDom();
    mountNavButton();
    pullCloudIfNewerOnBoot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.MED_QUIZ_ZK = { pushEncryptedVaultNow, scheduleAutoSync, loadZkSession };
})();
