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
      analysis: JSON.parse(localStorage.getItem('iuhw_analysis_log_v1') || '[]'),
      theme: localStorage.getItem('med_quiz_theme_v1') || null,
      lang: localStorage.getItem('med_quiz_ui_lang_v1') || null,
      updatedAt: Date.now()
    };
  }

  function applyVaultToLocal(vault) {
    if (!vault || typeof vault !== 'object') return;
    applying=true;
    try {
      for (const [field,key] of Object.entries({progress:'iuhw_id_quiz_progress_v3',sessions:'iuhw_sessions_v1',aiChats:'iuhw_ai_chats_v1',analysis:'iuhw_analysis_log_v1'})) {
        if(field==='progress' && vault.progress==null) {
          // Explicit empty state prevents recovery of a previous user's IndexedDB backup.
          localStorage.setItem(key,JSON.stringify({v:3,answers:{},flags:{}}));
        } else if(vault[field]==null) localStorage.removeItem(key);
        else localStorage.setItem(key,JSON.stringify(vault[field]));
      }
      if (vault.theme) {
        localStorage.setItem('med_quiz_theme_v1', vault.theme);
        localStorage.setItem('iuhw_quiz_hub_theme', vault.theme);
        localStorage.setItem('iuhw_id_quiz_theme', vault.theme);
      }
      if (vault.lang) {
        localStorage.setItem('med_quiz_ui_lang_v1', vault.lang);
      }
    } finally { applying=false; }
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

  const BASE = 'mq_sync_base_v2';
  const WATCH_KEYS = new Set(['iuhw_id_quiz_progress_v3','iuhw_sessions_v1','iuhw_ai_chats_v1','iuhw_analysis_log_v1']);
  let applying = false, queue = Promise.resolve(), syncTimer;
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const current = token => token && loadZkSession()?.token === token;
  function baseline(uid) {
    try {
      const b = JSON.parse(localStorage.getItem(BASE));
      if (b?.uid === uid) return b.payload;
    } catch {}
  }
  function remember(uid, payload) {
    localStorage.setItem(BASE, JSON.stringify({uid, payload}));
  }
  // Replay only local changes since the last shared snapshot, including deletions.
  function merge(base, local, remote, field='') {
    // A submitted batch cannot be reopened by a late draft from another device.
    if (remote?.batchSubmitted && !local?.batchSubmitted && local) return remote;
    if (local?.batchSubmitted && !remote?.batchSubmitted && remote) return local;
    if (same(local, base)) return remote;
    if (same(remote, base) || same(local,remote)) return local;
    if (local === undefined || local === null) return base == null ? remote : local;
    if (remote === undefined || remote === null) return local;
    if (field === 'analysis' && Array.isArray(local) && Array.isArray(remote)) {
      const byAttempt = new Map([...remote,...local].map(a=>[a.qid+'@'+a.ts,a]));
      return [...byAttempt.values()].sort((a,b)=>a.ts-b.ts).slice(-2000);
    }
    if (['sessions','aiChats'].includes(field) && Array.isArray(local) && Array.isArray(remote)) {
      const keyed = list => Object.fromEntries((list || []).map(x=>[x.id,x]));
      return Object.values(merge(keyed(base),keyed(local),keyed(remote)))
        .sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
    }
    if (typeof local === 'object' && typeof remote === 'object' && !Array.isArray(local) && !Array.isArray(remote)) {
      if ('selected' in local && 'selected' in remote) {
        if (!!remote.checked !== !!local.checked) return remote.checked ? remote : local;
        return (remote.ts || 0) > (local.ts || 0) ? remote : local;
      }
      const entries=[];
      for (const k of new Set([...Object.keys(remote),...Object.keys(local)])) {
        const val = merge(base?.[k],local[k],remote[k],k);
        if (val !== undefined) entries.push([k,val]);
      }
      return Object.fromEntries(entries);
    }
    return local;
  }
  function acceptLogin(uid, remote) {
    const base=baseline(uid);
    const payload=base ? merge(base,collectLocalVaultPayload(base.profile),remote) : remote;
    payload.profile=remote.profile;
    remember(uid,remote);
    applyVaultToLocal(payload);
    return payload;
  }
  function expire(token) {
    if (!current(token)) return;
    const uid=token.split('.')[0];
    // Old clients did not keep a merge base. Preserve edits for the same user only.
    if (!baseline(uid)) {
      try { remember(uid,{}); } catch {}
    }
    saveZkSession(null);
    renderNavAccountBtn();
    const link=document.getElementById('zkAccountNavBtn');
    if (link) link.textContent='Sign in again';
    window.dispatchEvent(new Event('mq:expired'));
  }
  // Older servers did not check the vault revision on write. Do not mark
  // a local change as synced if the remote snapshot has already changed.
  async function writeVault(token, snapshot, cipher) {
    const headers={Authorization:'Bearer '+token};
    const readBack=async()=>{
      const r=await fetch(PROXY_BASE+'/sync',{headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(r.status===401) expire(token);
      if(!r.ok) throw Error('Sync failed ('+r.status+')');
      return r.json();
    };
    if(snapshot.syncProtocol!==2) {
      const latest=await readBack();
      if(latest.updatedAt!==snapshot.updatedAt || latest.vaultCt!==snapshot.vaultCt || latest.vaultIv!==snapshot.vaultIv) return null;
    }
    const put=await fetch(PROXY_BASE+'/sync',{method:'PUT',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({...cipher,baseVersion:snapshot.updatedAt}),signal:AbortSignal.timeout(15000)});
    if(put.status===409) return null;
    if(put.status===401) expire(token);
    const result=await put.json();
    if(!put.ok) throw Error(result.error || 'Sync failed');
    if(snapshot.syncProtocol!==2) {
      const stored=await readBack();
      if(stored.vaultCt!==cipher.vaultCt || stored.vaultIv!==cipher.vaultIv) return null;
    }
    return result.updatedAt;
  }

  async function recoverVault(login, uid, previousPassword, encKey) {
    const old=await deriveZkKeys(uid,previousPassword);
    let vault;
    try {
      vault=await decryptVault(login.vaultIv,login.vaultCt,old.encKey);
    } catch {
      throw Error('Previous password did not unlock the data. Nothing was changed.');
    }
    if(!vault || typeof vault!=='object' || Array.isArray(vault)) throw Error('Invalid saved data.');
    const cipher=await encryptVault(vault,encKey);
    const updatedAt=await writeVault(login.token,login,cipher);
    if(updatedAt===null) throw Error('Progress changed during recovery. Please sign in again.');
    return {vault,updatedAt};
  }

  async function sync(token, explicitProfile, createLibrary) {
    try {
      const sess = loadZkSession();
      if (!token || sess?.token !== token) return {ok:false,error:'Please sign in again.'};
      const uid=token.split('.')[0];
      const encKey=await importEncKey(sess.encJwk);
      const headers={Authorization:'Bearer '+token};
      for(let retry=0;retry<3;retry++) {
        const res=await fetch(PROXY_BASE+'/sync',{headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
        if(res.status===401) expire(token);
        if(!res.ok) throw Error('Sync failed ('+res.status+')');
        const data=await res.json();
        let remote;
        try {
          remote=await decryptVault(data.vaultIv,data.vaultCt,encKey);
        } catch {
          expire(token);
          throw Error('Sign in again with the current password.');
        }
        if(!current(token)) throw Error('Session changed');
        if(!remote && (data.vaultIv || data.vaultCt)) throw Error('Incomplete cloud data');
        const base=baseline(uid);
        const local=collectLocalVaultPayload(sess.profile);
        const merged=merge(base,local,remote || {});
        merged.profile=explicitProfile || remote?.profile || local.profile;
        // Keep a stable random file key inside the encrypted vault across password changes.
        // On a conflicting first upload the winning revision supplies the key.
        if(remote?.libraryKey) merged.libraryKey=remote.libraryKey;
        else if(createLibrary) merged.libraryKey=bufToB64(crypto.getRandomValues(new Uint8Array(32)).buffer);
        merged.updatedAt=remote?.updatedAt;
        let version=data.updatedAt;
        if(!same(merged,remote)) {
          merged.updatedAt=Date.now();
          const cipher=await encryptVault(merged,encKey);
          if(!current(token)) throw Error('Session changed');
          version=await writeVault(token,data,cipher);
          if(version===null) continue;
        }
        if(!current(token)) throw Error('Session changed');
        const latest=collectLocalVaultPayload(sess.profile);
        const effective=merge(local,latest,merged);
        remember(uid,merged);
        if(!same(effective.progress,latest.progress) || !same(effective.sessions,latest.sessions) ||
           !same(effective.aiChats,latest.aiChats) || !same(effective.analysis,latest.analysis)) {
          applyVaultToLocal(effective);
          window.dispatchEvent(new CustomEvent('mq:synced',{detail:effective}));
        }
        saveZkSession({...sess,profile:merged.profile,lastSyncedAt:version});
        renderNavAccountBtn();
        return {ok:true,updatedAt:version};
      }
      throw Error('Sync conflict. Retry shortly.');
    } catch(e) {
      return {ok:false,error:e.message};
    }
  }
  function pushEncryptedVaultNow(profile, createLibrary = false) {
    const token=loadZkSession()?.token;
    const run=async()=>{
      if (!current(token)) return {ok:false,error:'Please sign in again.'};
      window.dispatchEvent(new CustomEvent('mq:status',{detail:{pending:true}}));
      const result=await sync(token,profile,createLibrary);
      if(current(token)) window.dispatchEvent(new CustomEvent('mq:status',{detail:result}));
      return result;
    };
    queue=queue.catch(()=>{}).then(()=>navigator.locks ? navigator.locks.request('mq-sync',run) : run());
    return queue;
  }
  function scheduleAutoSync() {
    if(applying || !loadZkSession()?.token) return;
    clearTimeout(syncTimer);
    syncTimer=setTimeout(()=>pushEncryptedVaultNow(),850);
  }
  for(const method of ['setItem','removeItem']) {
    const original=Storage.prototype[method];
    Storage.prototype[method]=function(key,...args) {
      original.call(this,key,...args);
      if(this===localStorage && WATCH_KEYS.has(key)) scheduleAutoSync();
    };
  }
  window.addEventListener('online', scheduleAutoSync);
  window.addEventListener('storage',e=>{
    if(e.key===ZK_STATE_KEY && JSON.parse(e.oldValue || 'null')?.token !== loadZkSession()?.token) {
      // Do not let an open quiz tab save another user's progress after switching accounts.
      location.reload();
    }
  });
  document.addEventListener('visibilitychange',()=> {
    if(document.hidden) {clearTimeout(syncTimer);pushEncryptedVaultNow();}
    else scheduleAutoSync();
  });
  setInterval(()=>{if(!document.hidden && loadZkSession()?.token) pushEncryptedVaultNow();},45000);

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
    a.href = './account.html?v=v88';
    target.parentNode.insertBefore(a, target.nextSibling);
    renderNavAccountBtn();

    // Update label live when global language changes
    window.addEventListener('storage', (e) => { if (e.key === 'med_quiz_ui_lang_v1') renderNavAccountBtn(); });
    document.querySelectorAll('#hubLangSel, #siteLangSel').forEach(sel => {
      sel.addEventListener('change', () => setTimeout(renderNavAccountBtn, 30));
    });
  }

  function init() {
    injectNavStyles();
    mountNavButton();
    if(loadZkSession()?.token) pushEncryptedVaultNow();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // Public Google OAuth Web client identifier. Never use a client secret here.
  const DRIVE_CLIENT_ID = '23647921161-mpfktjbu0t56q7sicv16km405gatmn47.apps.googleusercontent.com';
  const driveScope = 'https://www.googleapis.com/auth/drive.appdata';
  const folderScope = 'https://www.googleapis.com/auth/drive.file';
  const pickerBrowserKey = 'AIzaSyCArlsc3q683SbXYH2jt34Wi293dMwYDbY'; // Public web key restricted to Google Picker and the two approved referrers.
  const folderType = 'application/vnd.google-apps.folder';
  const googleApi = 'https://www.googleapis.com';
  let gisReady;
  function prepareDrive() {
    if (!DRIVE_CLIENT_ID) throw Error('Drive sync is not configured yet. You can still link a folder.');
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    return gisReady ||= new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://accounts.google.com/gsi/client';
      script.onload=()=>resolve();
      script.onerror=()=>{
        gisReady=null;
        script.remove();
        reject(Error('Google sign-in unavailable. Reopen My Library to retry.'));
      };
      document.head.append(script);
    });
  }
  function libraryClient() {
    const token=loadZkSession()?.token;
    if(!token) return null;
    const uid=token.split('.')[0];
    const files=new Map();
    let bearer, timer, prefix, folder='appDataFolder', folderAccess=false;
    const names=new Map();
    const validId=id=>/^(?:L\d{2}|P[a-f0-9]{64})$/.test(id);
    function disconnect(){
      clearTimeout(timer);
      bearer=null;
      folderAccess=false;
      folder="appDataFolder";
      names.clear();
      files.clear();
    }
    function expire(){
      disconnect();
      window.dispatchEvent(new Event('mq:drive-expired'));
    }
    function check(){
      if(!current(token)) throw Error('Account changed. Reopen My Library.');
      if(!bearer) throw Error('Reconnect Google Drive.');
    }
    async function connect(withFolders=false){
      const result=await new Promise((resolve,reject)=>{
        const fail=()=>reject(Error('Google sign-in cancelled or blocked. Try again.'));
        google.accounts.oauth2.initTokenClient({
          client_id:DRIVE_CLIENT_ID,scope:withFolders ? folderScope : driveScope,include_granted_scopes:false,
          callback:r=>r.access_token && r.scope?.split(' ').includes(withFolders ? folderScope : driveScope) ? resolve(r) : fail(),
          error_callback:fail
        }).requestAccessToken({prompt:'select_account'});
      });
      prefix='medquiz-v1-'+await sha256Hex('drive:'+uid)+'-';
      if(!current(token)) throw Error('Sign in again.');
      disconnect();
      folderAccess=withFolders;
      folder=withFolders ? null : 'appDataFolder';
      bearer=result.access_token;
      timer=setTimeout(expire,Math.max(1,Number(result.expires_in)-30)*1000);
    }
    async function request(url,options={}) {
      check();
      if(new URL(url).origin!==googleApi) throw Error('Invalid Drive endpoint.');
      const res=await fetch(url,{...options,redirect:'error',cache:'no-store',
        headers:{...options.headers,Authorization:'Bearer '+bearer},signal:AbortSignal.timeout(180000)});
      check();
      if(res.status===401) expire();
      if(!res.ok) throw Error(res.status===401?'Reconnect Google Drive.':'Drive request failed ('+res.status+').');
      return res;
    }
    async function key(create,guard=check) {
      if(!baseline(uid)?.libraryKey) {
        guard();
        const result=await pushEncryptedVaultNow(undefined,create);
        if(!result.ok) throw Error(result.error);
      }
      guard();
      const secret=baseline(uid)?.libraryKey;
      if(!secret) throw Error('Library key missing. Sign in again.');
      return crypto.subtle.importKey('raw',b64ToBuf(secret),'AES-GCM',false,['encrypt','decrypt']);
    }
    async function query(spaces,q){
      const search=new URLSearchParams({spaces,q,fields:'nextPageToken,files(id,name)',pageSize:'100'});
      const rows=[];
      do {
        const page=await (await request(googleApi+'/drive/v3/files?'+search)).json();
        check();
        rows.push(...(page.files || []));
        if(!page.nextPageToken) return rows;
        search.set('pageToken',page.nextPageToken);
      } while(true);
    }
    const params=(id,iv)=>({name:'AES-GCM',iv,additionalData:te.encode(uid+'/'+id)});
    return {
      accountStorage(){
        const index=new Map();
        const guard=()=>{if(!current(token)) throw Error('Account changed');};
        async function requestKV(query='',body){
          guard();
          const res=await fetch(PROXY_BASE+'/library'+query,{method:body?'PUT':'GET',body,
            headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(120000)});
          guard();
          if(!res.ok) throw Error('Account storage unavailable');
          return res;
        }
        async function seal(secret,path,data){
          const nonce=crypto.getRandomValues(new Uint8Array(12));
          const ct=await crypto.subtle.encrypt(params('kv/'+path,nonce),secret,data);
          return new Blob([nonce,ct]);
        }
        function open(secret,path,buf){
          return crypto.subtle.decrypt(params('kv/'+path,new Uint8Array(buf,0,12)),secret,buf.slice(12));
        }
        return {
          account:true,disconnect:()=>index.clear(),name:id=>index.get(id)?.name,
          async list(){
            const found=new Map();
            let cursor,secret;
            do{
              const page=await (await requestKV(cursor?'?cursor='+encodeURIComponent(cursor):'')).json();
              for(const [ref,encoded] of page.entries){
                secret ||= await key(false,guard);
                const info=JSON.parse(td.decode(await open(secret,ref,b64ToBuf(encoded))));
                if(!validId(info.id)||!Number.isInteger(info.parts)||info.parts<1||info.parts>12) throw Error('Invalid PDF');
                found.set(info.id,{...info,ref});
              }
              cursor=page.cursor;
            }while(cursor);
            guard();
            for(const [id,entry] of found) index.set(id,entry);
            return [...index.keys()];
          },
          async put(id,bytes,name){
            if(index.has(id)) return;
            if(!validId(id)) throw Error('Invalid PDF');
            const secret=await key(true,guard);
            const ref=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
            const raw=new Blob([bytes]);
            const compressed=typeof CompressionStream==='function' && typeof DecompressionStream==='function'
              ? await new Response(raw.stream().pipeThrough(new CompressionStream('gzip'))).blob() : raw;
            const gzip=compressed.size<raw.size;
            const data=gzip?compressed:raw;
            const step=8388608-28, parts=Math.ceil(data.size/step);
            const entry={id,name,gzip,parts};
            const metadata=bufToB64(await (await seal(secret,ref,te.encode(JSON.stringify(entry)))).arrayBuffer());
            if(parts>12 || metadata.length>960) throw Error('PDF too large');
            for(let i=0;i<parts;i++){
              const piece=await data.slice(i*step,(i+1)*step).arrayBuffer();
              await requestKV('?id='+ref+'&part='+i,await seal(secret,ref+'/'+i,piece));
            }
            await requestKV('?id='+ref,metadata);
            index.set(id,{...entry,ref});
          },
          async get(id){
            const {ref,parts,gzip}=index.get(id);
            const secret=await key(false,guard), pieces=[];
            for(let i=0;i<parts;i++){
              const res=await requestKV('?id='+ref+'&part='+i);
              pieces.push(await open(secret,ref+'/'+i,await res.arrayBuffer()));
            }
            const data=new Blob(pieces);
            const bytes=gzip ? await new Response(data.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : await data.arrayBuffer();
            guard();
            return bytes;
          }
        };
      },
      prepare:prepareDrive,connect,disconnect,
      canPick:!!pickerBrowserKey,
      name:id=>names.get(id),
      async folders(){
        if(!folderAccess) throw Error('Folder access required');
        return query('drive',"trashed = false and mimeType = '"+folderType+"'");
      },
      async createFolder(name){
        if(!folderAccess || !name.trim()) throw Error('Invalid folder');
        const response=await request(googleApi+'/drive/v3/files?fields=id,name',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({name:name.trim(),mimeType:folderType})
        });
        return response.json();
      },
      async readPickedPdf(id){
        if(!folderAccess || !/^[\w-]+$/.test(id)) throw Error('Invalid file');
        return (await request(googleApi+'/drive/v3/files/'+id+'?alt=media')).blob();
      },
      async pickFolder(pdfs=false){
        if(!folderAccess || !pickerBrowserKey) throw Error('Picker unavailable');
        if(!window.gapi) await new Promise((resolve,reject)=>{
          const script=document.createElement('script');
          script.src='https://apis.google.com/js/api.js';
          script.onload=resolve; script.onerror=reject; document.head.append(script);
        });
        await new Promise((resolve,reject)=>gapi.load('picker',{callback:resolve,onerror:reject,timeout:15000,ontimeout:reject}));
        check();
        return new Promise(resolve=>{
          const view=pdfs ? new google.picker.DocsView(google.picker.ViewId.PDFS).setMimeTypes("application/pdf") : new google.picker.DocsView(google.picker.ViewId.FOLDERS)
            .setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes(folderType);
          const builder=new google.picker.PickerBuilder().setAppId(DRIVE_CLIENT_ID.split('-')[0])
            .setDeveloperKey(pickerBrowserKey).setOAuthToken(bearer).addView(view);
          if(pdfs) builder.enableFeature(google.picker.Feature.MULTISELECT_ENABLED);
          builder.setCallback(r=>{
              if(r.action==='picked') resolve(pdfs?r.docs:r.docs[0]);
              if(r.action==='cancel') resolve(null);
            }).build().setVisible(true);
        });
      },
      async list(destination=folder){
        if(!destination || !/^[\w-]+$/.test(destination) || folderAccess===(destination==='appDataFolder')) throw Error('Invalid destination');
        const entries=await query(folderAccess?'drive':'appDataFolder',
          'trashed = false'+(folderAccess ? " and '"+destination+"' in parents" : ''));
        const found=new Map(), labels=new Map();
        for(const file of entries){
          if(!file.name.startsWith(prefix)) continue;
          const [id,encoded]=file.name.slice(prefix.length).split('.');
          if(!validId(id)) continue;
          if(encoded){
            const secret=await key(false);
            try {
              const data=new Uint8Array(b64ToBuf(encoded.replaceAll("_","/")));
              const label=await crypto.subtle.decrypt(params('name/'+id,data.slice(0,12)),secret,data.slice(12));
              labels.set(id,td.decode(label));
            } catch { continue; }
          }
          found.set(id,file.id);
        }
        check();
        folder=destination;
        files.clear(); names.clear();
        found.forEach((value,id)=>files.set(id,value));
        labels.forEach((value,id)=>names.set(id,value));
        return [...files.keys()];
      },
      async put(id,bytes,label){
        check();
        if(!folder || !validId(id)) throw Error('Invalid library item.');
        if(files.has(id)) return;
        const secret=await key(true);
        let name=prefix+id;
        if(label){
          const nonce=crypto.getRandomValues(new Uint8Array(12));
          const data=await crypto.subtle.encrypt(params('name/'+id,nonce),secret,te.encode(label));
          name+='.'+bufToB64(new Uint8Array([...nonce,...new Uint8Array(data)])).replaceAll('/','_');
        }
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const cipher=await crypto.subtle.encrypt(params(id,iv),secret,bytes);
        const body=new Blob([iv,cipher],{type:'application/octet-stream'});
        const session=await request(googleApi+'/upload/drive/v3/files?uploadType=resumable&fields=id',{
          method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':body.type},
          body:JSON.stringify({name,parents:[folder]})
        });
        const upload=await request(session.headers.get('Location'),{method:'PUT',body});
        const file=await upload.json();
        check();
        files.set(id,file.id);
        if(label) names.set(id,label);
      },
      async get(id){
        check();
        if(!files.has(id)) throw Error('PDF missing in Drive.');
        const secret=await key(false);
        const bytes=await (await request(googleApi+'/drive/v3/files/'+encodeURIComponent(files.get(id))+'?alt=media')).arrayBuffer();
        const plain=await crypto.subtle.decrypt(params(id,new Uint8Array(bytes,0,12)),secret,new Uint8Array(bytes,12));
        check();
        return plain;
      }
    };
  }

  window.MED_QUIZ_ZK = {
    libraryClient,
    PROXY_BASE,
    AVATAR_COLORS,
    deriveZkKeys,
    importEncKey,
    encryptVault,
    decryptVault, recoverVault,
    computeDeviceHash,
    markDeviceRegisteredLocal,
    isDeviceRegisteredLocal,
    loadZkSession,
    saveZkSession,
    collectLocalVaultPayload,
    applyVaultToLocal,
    compressAvatarFile,
    pushEncryptedVaultNow,
    scheduleAutoSync, acceptLogin, remember,
    renderAvatarHtml
  };
})();
