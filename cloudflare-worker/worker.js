const ALLOWED_ORIGINS = new Set([
  'https://med-quiz.github.io',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:3000'
]);

const DEFAULT_DAILY_LIMIT = 600;
const MAX_VAULT_CHARS = 1600000;
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const TRANSLATE_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'];
const AUDIO_MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-flash-latest'];
const TUTOR_MODELS_BY_EFFORT = {
  low:  ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash'],
  med:  ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'],
  high: ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-flash-latest']
};
const GROQ_MODELS_BY_EFFORT = {
  low:  ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
  med:  ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
  high: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']
};
const ALLOWED_TTS_LANGS = new Set(['en', 'vi', 'ja', 'ko', 'zh-CN', 'lo']);
const WHISPER_LANG_MAP = { en: 'en', vi: 'vi', ja: 'ja', ko: 'ko', 'zh-CN': 'zh', zh: 'zh', lo: 'lo' };
const memRateMap = new Map();

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : 'https://med-quiz.github.io';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Owner-Token, Authorization',
    'Access-Control-Expose-Headers': 'X-RateLimit-Limit, X-RateLimit-Remaining, X-Cache-Status, X-Model-Used',
    'Vary': 'Origin'
  };
}

function jsonResp(obj, status, origin, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(origin), ...extraHeaders }
  });
}

async function sha256Hex(str, len = 64) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, len);
}

function randomHex(byteLen = 16) {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return [...arr].map(b => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function getTokenSecret(env) {
  const seed = (env.OWNER_TOKEN || '') + '|' + (env.GROQ_API_KEY || '') + '|med-quiz-zk-jwt-v1';
  return sha256Hex(seed, 64);
}

async function signSessionToken(uidHash, env, verifier) {
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = uidHash + '.' + exp;
  const secret = await getTokenSecret(env);
  const sig = await sha256Hex(payload + '.' + verifier + '.' + secret, 48);
  return payload + '.' + sig;
}

async function verifySessionToken(token, env, withVerifier = false) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [uidHash, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!/^[a-f0-9]{64}$/.test(uidHash) || !Number.isFinite(exp) || Date.now() > exp) return null;
  const secret = await getTokenSecret(env);
  const row = await env.DB.prepare('SELECT auth_verifier FROM zk_accounts WHERE uid_hash = ?').bind(uidHash).first();
  if (!row) return null;
  const expected = await sha256Hex(uidHash + '.' + expStr + '.' + row.auth_verifier + '.' + secret, 48);
  if (!safeEqual(sig, expected)) return null;
  return withVerifier ? { uidHash, verifier: row.auth_verifier } : uidHash;
}



function buildFtsQuery(rawText) {
  const stop = new Set(['the','and','for','with','from','that','this','what','which','how','why','are','was','were','compare','explain','between','about','can','you','tell','does','into','have','has','not','but','cua','nhung','trong','la','gi','va','voi','cho','toi','ve','hay','cac','nhu','the','nao','khi','nao','tai','sao']);
  const tokens = String(rawText || '')
    .toLowerCase()
    .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0E80-\u0EFF\s-]+/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !stop.has(w))
    .slice(0, 10);
  if (!tokens.length) return '';
  return tokens.map(t => '"' + t.replace(/"/g, '') + '"').join(' OR ');
}

async function retrieveUnifiedD1Rag(env, queryText, limit = 5) {
  if (!env.DB || !queryText) return [];
  const ftsQ = buildFtsQuery(queryText);
  if (!ftsQ) return [];
  try {
    const res = await env.DB.prepare(
      'SELECT c.src_type, c.src_id, c.page, c.title, substr(c.body, 1, 900) AS body FROM zk_rag_fts f JOIN zk_rag_chunks c ON c.id = f.rowid WHERE zk_rag_fts MATCH ? ORDER BY bm25(zk_rag_fts) LIMIT ?'
    ).bind(ftsQ, limit).all();
    return Array.isArray(res && res.results) ? res.results : [];
  } catch (_) {
    return [];
  }
}

async function checkGlobalAccountQuota(env, uidHash, dailyLimit) {
  const day = new Date().toISOString().slice(0, 10);
  const qk = 'acct:' + day + ':' + uidHash;
  const row = await env.DB.prepare(
    'INSERT INTO zk_ai_quota (quota_key, day, used) VALUES (?, ?, 1) ON CONFLICT(quota_key) DO UPDATE SET used = used + 1 RETURNING used'
  ).bind(qk, day).first();
  const used = Number(row && row.used ? row.used : 1);
  if (used > dailyLimit) return { allowed: false, count: used, remaining: 0, scope: 'account' };
  return { allowed: true, count: used, remaining: Math.max(0, dailyLimit - used), scope: 'account' };
}

async function checkAndIncrementRateLimit(ip, dailyLimit) {
  const day = new Date().toISOString().slice(0, 10);
  const ipHash = await sha256Hex(day + ':' + (ip || 'anon'), 24);
  const memKey = day + ':' + ipHash;
  const cacheKey = new Request('https://rate.internal.med-quiz/' + day + '/' + ipHash);
  const cache = caches.default;

  let count = memRateMap.get(memKey) || 0;
  if (count === 0) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const val = parseInt(await cached.text(), 10);
        if (!Number.isNaN(val)) count = val;
      }
    } catch (_) {}
  }

  if (count >= dailyLimit) return { allowed: false, count, remaining: 0 };

  count += 1;
  memRateMap.set(memKey, count);
  try {
    await cache.put(cacheKey, new Response(String(count), { headers: { 'Cache-Control': 'public, max-age=86400' } }));
  } catch (_) {}

  return { allowed: true, count, remaining: Math.max(0, dailyLimit - count) };
}

async function checkRegHourlyLimit(ip, maxPerHour = 10) {
  const hour = new Date().toISOString().slice(0, 13);
  const ipHash = await sha256Hex('reg:' + hour + ':' + (ip || 'anon'), 24);
  const cacheKey = new Request('https://reghour.internal.med-quiz/' + hour + '/' + ipHash);
  const cache = caches.default;
  let count = 0;
  try {
    const cached = await cache.match(cacheKey);
    if (cached) { const v = parseInt(await cached.text(), 10); if (!Number.isNaN(v)) count = v; }
  } catch (_) {}
  if (count >= maxPerHour) return false;
  try {
    await cache.put(cacheKey, new Response(String(count + 1), { headers: { 'Cache-Control': 'public, max-age=3600' } }));
  } catch (_) {}
  return true;
}

async function checkAttemptLimit(ip, tag, maxPerHour = 10) {
  const hour = new Date().toISOString().slice(0, 13);
  const ipHash = await sha256Hex(tag + ':' + hour + ':' + (ip || 'anon'), 24);
  const cacheKey = new Request('https://' + tag + 'hour.internal.med-quiz/' + hour + '/' + ipHash);
  const cache = caches.default;
  let count = 0;
  try {
    const cached = await cache.match(cacheKey);
    if (cached) { const v = parseInt(await cached.text(), 10); if (!Number.isNaN(v)) count = v; }
  } catch (_) {}
  if (count >= maxPerHour) return false;
  try {
    await cache.put(cacheKey, new Response(String(count + 1), { headers: { 'Cache-Control': 'public, max-age=3600' } }));
  } catch (_) {}
  return true;
}

function base64ToUint8Array(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function callGroqWhisperStt(groqKey, audioBase64, mimeType, langCode) {
  const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim();
  let ext = 'webm';
  if (cleanMime.includes('mp4') || cleanMime.includes('m4a')) ext = 'm4a';
  else if (cleanMime.includes('mpeg') || cleanMime.includes('mp3')) ext = 'mp3';
  else if (cleanMime.includes('ogg')) ext = 'ogg';
  else if (cleanMime.includes('wav')) ext = 'wav';

  const bytes = base64ToUint8Array(audioBase64);
  const fd = new FormData();
  fd.append('file', new Blob([bytes], { type: cleanMime }), 'speech.' + ext);
  fd.append('model', 'whisper-large-v3-turbo');
  fd.append('response_format', 'json');
  fd.append('temperature', '0');
  fd.append('prompt', 'Medical microbiology & infectious diseases: Staphylococcus aureus, Streptococcus pyogenes, MRSA, Ebola, SFTSV, bệnh truyền nhiễm, vi khuẩn, kháng sinh, 感染症, 細菌, 감염병, 感染病.');
  const wLang = WHISPER_LANG_MAP[langCode];
  if (wLang && langCode !== 'auto') fd.append('language', wLang);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 14000);
  try {
    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + groqKey, 'User-Agent': 'med-quiz-ai-proxy/3.0' },
      body: fd,
      signal: ctrl.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || ('Groq Whisper HTTP ' + res.status));
    const txt = (data?.text || '').trim();
    if (!txt) throw new Error('Groq Whisper empty transcript');
    return { text: txt, model: 'groq/whisper-large-v3-turbo' };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGeminiOnce(apiKey, model, payload, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(apiKey),
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctrl.signal }
    );
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiFast(keys, bodyObj, models, effort) {
  let lastErr = 'All Gemini keys/models temporarily busy.';
  const offset = Math.floor(Math.random() * keys.length);
  const timeoutMs = effort === 'high' ? 20000 : (effort === 'med' ? 12000 : 8500);
  let allowTools = !!(bodyObj && bodyObj.tools);
  let allowThinkingCfg = !!(bodyObj && bodyObj.generationConfig && bodyObj.generationConfig.thinkingConfig);

  for (const model of models) {
    for (let kIdx = 0; kIdx < keys.length; kIdx++) {
      const apiKey = keys[(offset + kIdx) % keys.length];
      try {
        const payload = JSON.parse(JSON.stringify(bodyObj));
        if (!allowTools) delete payload.tools;
        if (!allowThinkingCfg && payload.generationConfig) delete payload.generationConfig.thinkingConfig;

        let r = await fetchGeminiOnce(apiKey, model, payload, timeoutMs);
        if (!r.ok && r.status === 400) {
          const em = (r.data && r.data.error && r.data.error.message) || '';
          let retried = false;
          if (allowTools && /tool|search|grounding/i.test(em)) { allowTools = false; delete payload.tools; retried = true; }
          if (allowThinkingCfg && /thinking/i.test(em)) { allowThinkingCfg = false; if (payload.generationConfig) delete payload.generationConfig.thinkingConfig; retried = true; }
          if (retried) r = await fetchGeminiOnce(apiKey, model, payload, timeoutMs);
        }

        if (!r.ok) {
          lastErr = (r.data && r.data.error && r.data.error.message) ? (model + ': ' + r.data.error.message) : (model + ': HTTP ' + r.status);
          if (r.status === 404) break;
          continue;
        }
        const cand = r.data.candidates && r.data.candidates[0];
        const parts = (cand && cand.content && cand.content.parts) || [];
        const txt = parts.filter(p => !p.thought && typeof p.text === 'string').map(p => p.text).join('\n').trim();
        const rawChunks = (cand && cand.groundingMetadata && Array.isArray(cand.groundingMetadata.groundingChunks)) ? cand.groundingMetadata.groundingChunks : [];
        const webSources = [];
        const seenUri = new Set();
        for (const ch of rawChunks) {
          if (ch && ch.web && ch.web.uri && !seenUri.has(ch.web.uri)) {
            seenUri.add(ch.web.uri);
            webSources.push({ title: ch.web.title || ch.web.uri, uri: ch.web.uri });
          }
        }
        if (txt) return { text: txt, model, webSources, usedWebRag: allowTools && !!(bodyObj && bodyObj.tools) };
        lastErr = model + ': Empty response';
      } catch (e) {
        lastErr = e.name === 'AbortError' ? (model + ': Timeout') : (e.message || String(e));
      }
    }
  }
  throw new Error(lastErr);
}

async function callGroqFallback(groqKey, bodyObj, effort, mode) {
  const msgs = [];
  const sysTxt = bodyObj?.systemInstruction?.parts?.map(p => p.text).join('\n') || '';
  if (sysTxt) msgs.push({ role: 'system', content: sysTxt.slice(0, 14000) });
  for (const c of (bodyObj.contents || [])) {
    const role = c.role === 'model' ? 'assistant' : 'user';
    const content = (c.parts || []).map(p => p.text || '').join('\n');
    if (content) msgs.push({ role, content });
  }
  const groqModels = GROQ_MODELS_BY_EFFORT[effort] || GROQ_MODELS_BY_EFFORT.low;
  let lastErr = 'Groq unavailable';
  for (const model of groqModels) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const payload = {
        model,
        messages: msgs,
        temperature: bodyObj?.generationConfig?.temperature ?? 0.2
      };
      if (mode === 'translate') payload.response_format = { type: 'json_object' };
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + groqKey, 'User-Agent': 'med-quiz-ai-proxy/3.0' },
        body: JSON.stringify(payload),
        signal: ctrl.signal
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { lastErr = data?.error?.message || ('Groq HTTP ' + res.status); continue; }
      let txt = (data?.choices?.[0]?.message?.content || '').trim();
      txt = txt.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
      if (txt) return { text: txt, model: 'groq/' + model, webSources: [], usedWebRag: false };
    } catch (e) {
      lastErr = e.message || String(e);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(lastErr);
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      const keys = (env.GEMINI_KEYS || env.GEMINI_API_KEY || '').split(',').map(s => s.trim()).filter(Boolean);
      return jsonResp({
        ok: true,
        service: 'MED-QUIZ Proxy (100% Free · v3.2 + Unified D1 FTS5 AI Brain + Global Quota + Zero-Knowledge D1 Sync + 6-Lang Whisper STT + TTS)',
        keysConfigured: keys.length,
        hasGroqFallback: !!(env.GROQ_API_KEY && env.GROQ_API_KEY.trim()),
        hasZkSync: !!env.DB,
        libraryKV: !!env.LIBRARY,
        syncProtocol: 2,
        dailyLimitPerUser: parseInt(env.DAILY_LIMIT || String(DEFAULT_DAILY_LIMIT), 10)
      }, 200, origin);
    }

    // Free 6-language TTS proxy
    if (request.method === 'GET' && url.pathname === '/tts') {
      const tl = url.searchParams.get('tl') || 'en';
      const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
      if (!ALLOWED_TTS_LANGS.has(tl) || !q) return jsonResp({ error: 'Invalid TTS params' }, 400, origin);
      const ttsUrl = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' + encodeURIComponent(tl) + '&q=' + encodeURIComponent(q);
      const tRes = await fetch(ttsUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } });
      if (!tRes.ok) return jsonResp({ error: 'TTS upstream error' }, 502, origin);
      return new Response(await tRes.arrayBuffer(), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=86400', ...corsHeaders(origin) }
      });
    }

    const ownerToken = (request.headers.get('X-Owner-Token') || '').trim();
    const isOwner = !!(env.OWNER_TOKEN && env.OWNER_TOKEN.trim() && ownerToken === env.OWNER_TOKEN.trim());
    if (origin && !ALLOWED_ORIGINS.has(origin) && !isOwner) {
      return jsonResp({ error: 'Origin not allowed' }, 403, origin);
    }

    // ==================== ZERO-KNOWLEDGE E2EE AUTH & SYNC (Cloudflare D1) ====================
    if (url.pathname === '/auth/register' && request.method === 'POST') {
      if (!env.DB) return jsonResp({ error: 'Sync database not configured' }, 503, origin);
      const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!isOwner && !(await checkRegHourlyLimit(clientIp, 10))) {
        return jsonResp({ error: 'Too many registrations from this network. Please try again later.' }, 429, origin);
      }
      let body;
      try { body = await request.json(); } catch (_) { return jsonResp({ error: 'Invalid JSON' }, 400, origin); }
      const { uidHash, authKey, deviceHash, vaultIv, vaultCt } = body || {};
      if (!/^[a-f0-9]{64}$/.test(uidHash || '') || typeof authKey !== 'string' || authKey.length < 32 || !/^[a-f0-9]{64}$/.test(deviceHash || '')) {
        return jsonResp({ error: 'Invalid registration payload' }, 400, origin);
      }
      if (typeof vaultCt === 'string' && vaultCt.length > MAX_VAULT_CHARS) {
        return jsonResp({ error: 'Vault payload too large (max 1.5MB)' }, 413, origin);
      }
      const existingUid = await env.DB.prepare('SELECT uid_hash FROM zk_accounts WHERE uid_hash = ?').bind(uidHash).first();
      if (existingUid) return jsonResp({ error: 'This User ID is already taken. Please choose another.' }, 409, origin);
      const existingDev = await env.DB.prepare('SELECT uid_hash FROM zk_accounts WHERE device_hash = ?').bind(deviceHash).first();
      if (existingDev) return jsonResp({ error: 'This device has already registered an account. Please sign in with your existing account.' }, 409, origin);

      const salt = randomHex(16);
      const verifier = await sha256Hex(authKey + ':' + salt, 64);
      const now = Date.now();
      await env.DB.prepare(
        'INSERT INTO zk_accounts (uid_hash, auth_salt, auth_verifier, device_hash, vault_iv, vault_ct, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(uidHash, salt, verifier, deviceHash, vaultIv || null, vaultCt || null, now, now).run();

      const token = await signSessionToken(uidHash, env, verifier);
      return jsonResp({ ok: true, token, updatedAt: now }, 201, origin);
    }

    if (url.pathname === '/auth/login' && request.method === 'POST') {
      if (!env.DB) return jsonResp({ error: 'Sync database not configured' }, 503, origin);
      let body;
      try { body = await request.json(); } catch (_) { return jsonResp({ error: 'Invalid JSON' }, 400, origin); }
      const { uidHash, authKey } = body || {};
      if (!/^[a-f0-9]{64}$/.test(uidHash || '') || typeof authKey !== 'string' || authKey.length < 32) {
        return jsonResp({ error: 'Invalid credentials' }, 400, origin);
      }
      const row = await env.DB.prepare(
        'SELECT uid_hash, auth_salt, auth_verifier, vault_iv, vault_ct, updated_at FROM zk_accounts WHERE uid_hash = ?'
      ).bind(uidHash).first();
      if (!row) return jsonResp({ error: 'Invalid User ID or password.' }, 401, origin);
      const check = await sha256Hex(authKey + ':' + row.auth_salt, 64);
      if (!safeEqual(check, row.auth_verifier)) return jsonResp({ error: 'Invalid User ID or password.' }, 401, origin);

      const token = await signSessionToken(uidHash, env, row.auth_verifier);
      return jsonResp({
        ok: true,
        token,
        syncProtocol: 2,
        vaultIv: row.vault_iv || null,
        vaultCt: row.vault_ct || null,
        updatedAt: row.updated_at || 0
      }, 200, origin);
    }

    if (url.pathname === '/auth/change-password' && request.method === 'POST') {
      if (!env.DB) return jsonResp({ error: 'Sync database not configured' }, 503, origin);
      const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!isOwner && !(await checkAttemptLimit(clientIp, 'chpw', 10))) {
        return jsonResp({ error: 'Too many password change attempts. Please try again later.' }, 429, origin);
      }
      let body;
      try { body = await request.json(); } catch (_) { return jsonResp({ error: 'Invalid JSON' }, 400, origin); }
      const { uidHash, oldAuthKey, newAuthKey, vaultIv, vaultCt } = body || {};
      if (!/^[a-f0-9]{64}$/.test(uidHash || '') || typeof oldAuthKey !== 'string' || oldAuthKey.length < 32 ||
          typeof newAuthKey !== 'string' || newAuthKey.length < 32) {
        return jsonResp({ error: 'Invalid password change payload' }, 400, origin);
      }
      if (typeof vaultIv !== 'string' || typeof vaultCt !== 'string' || vaultIv.length < 8 || vaultCt.length < 8) {
        return jsonResp({ error: 'Missing re-encrypted vault payload' }, 400, origin);
      }
      if (vaultCt.length > MAX_VAULT_CHARS) return jsonResp({ error: 'Vault too large (max 1.5MB)' }, 413, origin);
      if (safeEqual(oldAuthKey, newAuthKey)) return jsonResp({ error: 'New password must be different from the current password.' }, 400, origin);

      const row = await env.DB.prepare('SELECT auth_salt, auth_verifier, updated_at FROM zk_accounts WHERE uid_hash = ?').bind(uidHash).first();
      if (!row) return jsonResp({ error: 'Invalid User ID or password.' }, 401, origin);
      const check = await sha256Hex(oldAuthKey + ':' + row.auth_salt, 64);
      if (!safeEqual(check, row.auth_verifier)) return jsonResp({ error: 'Invalid User ID or password.' }, 401, origin);

      const newSalt = randomHex(16);
      const newVerifier = await sha256Hex(newAuthKey + ':' + newSalt, 64);
      if (body.baseVersion !== row.updated_at) return jsonResp({ error: 'Progress changed. Sync and retry.' }, 409, origin);
      const now = Math.max(Date.now(), row.updated_at + 1);
      const upd = await env.DB.prepare(
        'UPDATE zk_accounts SET auth_salt = ?, auth_verifier = ?, vault_iv = ?, vault_ct = ?, updated_at = ? WHERE uid_hash = ? AND auth_verifier = ? AND updated_at = ?'
      ).bind(newSalt, newVerifier, vaultIv, vaultCt, now, uidHash, row.auth_verifier, row.updated_at).run();
      if (!upd.meta || upd.meta.changes !== 1) {
        return jsonResp({ error: 'Account changed concurrently. Please try again.' }, 409, origin);
      }
      const token = await signSessionToken(uidHash, env, newVerifier);
      return jsonResp({ ok: true, token, updatedAt: now }, 200, origin);
    }

    // Each account has an independent namespace. Only encrypted manifests
    // are listed. A manifest is committed after all its parts are uploaded.
    if (url.pathname === '/library') {
      if (!env.LIBRARY || !env.DB) return jsonResp({error:'Unavailable'},503,origin);
      const auth = request.headers.get('Authorization') || '';
      const session = auth.startsWith('Bearer ') && await verifySessionToken(auth.slice(7),env,true);
      if (!session?.uidHash) return jsonResp({error:'Sign in again'},401,origin);
      const prefix = 'v1/'+session.uidHash+'/';
      const id = url.searchParams.get('id');
      const part = url.searchParams.get('part');
      if (!id && request.method==='GET') {
        const result=await env.LIBRARY.list({prefix:prefix+'index/',cursor:url.searchParams.get('cursor')||undefined});
        return jsonResp({entries:result.keys.map(k=>[k.name.slice(prefix.length+6),k.metadata?.data]),
          cursor:result.list_complete?null:result.cursor},200,origin,{'Cache-Control':'no-store'});
      }
      if(!/^[a-f0-9]{64}$/.test(id||'') || (part!==null && !/^(?:[0-9]|1[01])$/.test(part)))
        return jsonResp({error:'Invalid item'},400,origin);
      const key=prefix+(part===null?'index/'+id:'data/'+id+'/'+part);
      if(request.method==='GET' && part!==null){
        const data=await env.LIBRARY.get(key,'stream');
        return new Response(data,{status:data?200:404,headers:{...corsHeaders(origin),'Cache-Control':'no-store','Content-Type':'application/octet-stream'}});
      }
      if(request.method==='PUT'){
        const size=Number(request.headers.get('Content-Length'));
        if(!size || size<1 || size>(part===null?960:8388608)) return jsonResp({error:'Invalid size'},413,origin);
        if(part===null){
          const data=await request.text();
          if(!/^[A-Za-z0-9+/=]+$/.test(data)) return jsonResp({error:'Invalid metadata'},400,origin);
          await env.LIBRARY.put(key,'1',{metadata:{data}});
        }else await env.LIBRARY.put(key,request.body);
        return jsonResp({ok:true},200,origin);
      }
      return jsonResp({error:'Invalid operation'},405,origin);
    }

    if (url.pathname === '/sync' && (request.method === 'GET' || request.method === 'PUT')) {
      if (!env.DB) return jsonResp({ error: 'Sync database not configured' }, 503, origin);
      const authHdr = request.headers.get('Authorization') || '';
      const token = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : '';
      const { uidHash, verifier } = await verifySessionToken(token, env, true) || {};
      if (!uidHash) return jsonResp({ error: 'Session expired. Please sign in again.' }, 401, origin);

      if (request.method === 'GET') {
        const row = await env.DB.prepare('SELECT vault_iv, vault_ct, updated_at FROM zk_accounts WHERE uid_hash = ? AND auth_verifier = ?').bind(uidHash, verifier).first();
        if (!row) return jsonResp({ error: 'Account not found' }, 404, origin);
        return jsonResp({ ok: true, syncProtocol: 2, vaultIv: row.vault_iv || null, vaultCt: row.vault_ct || null, updatedAt: row.updated_at || 0 }, 200, origin);
      }

      let body;
      try { body = await request.json(); } catch (_) { return jsonResp({ error: 'Invalid JSON' }, 400, origin); }
      const { vaultIv, vaultCt } = body || {};
      if (typeof vaultIv !== 'string' || typeof vaultCt !== 'string' || vaultIv.length < 8 || vaultCt.length < 8) {
        return jsonResp({ error: 'Missing encrypted vault payload' }, 400, origin);
      }
      if (vaultCt.length > MAX_VAULT_CHARS) return jsonResp({ error: 'Vault too large (max 1.5MB)' }, 413, origin);
      const { baseVersion } = body;
      if (!Number.isSafeInteger(baseVersion)) return jsonResp({ error: 'Refresh to sync.' }, 409, origin);
      const now = Math.max(Date.now(), baseVersion + 1);
      const result = await env.DB.prepare('UPDATE zk_accounts SET vault_iv = ?, vault_ct = ?, updated_at = ? WHERE uid_hash = ? AND auth_verifier = ? AND updated_at = ?')
        .bind(vaultIv, vaultCt, now, uidHash, verifier, baseVersion).run();
      if (!result.meta?.changes) return jsonResp({ error: 'Concurrent update' }, 409, origin);
      return jsonResp({ ok: true, updatedAt: now }, 200, origin);
    }

    if (request.method !== 'POST') return jsonResp({ error: 'Method not allowed' }, 405, origin);



    // One-click idempotent sync of the 7 public lecture RAG files from med-quiz.github.io into D1 FTS5
    if (url.pathname === '/rag/sync-lectures' && request.method === 'POST') {
      if (!env.DB) return jsonResp({ error: 'DB not configured' }, 503, origin);
      const existing = await env.DB.prepare("SELECT COUNT(*) AS n FROM zk_rag_chunks WHERE src_type = 'lecture'").first();
      if (!isOwner && existing && existing.n > 0) {
        return jsonResp({ ok: true, skipped: true, lectureChunks: existing.n }, 200, origin);
      }
      await env.DB.prepare("DELETE FROM zk_rag_chunks WHERE src_type = 'lecture'").run();
      const doms = ['overview','bacterial','parasitic','viral','fungal','syndrome','stewardship'];
      let inserted = 0;
      for (const d of doms) {
        const r = await fetch('https://med-quiz.github.io/rag/' + d + '.json?v=v49');
        if (!r.ok) continue;
        const arr = await r.json().catch(() => []);
        if (!Array.isArray(arr) || !arr.length) continue;
        for (let i = 0; i < arr.length; i += 50) {
          const slice = arr.slice(i, i + 50);
          const stmts = slice.map(c =>
            env.DB.prepare('INSERT INTO zk_rag_chunks (src_type, src_id, page, title, body) VALUES (?, ?, ?, ?, ?)')
              .bind('lecture', String(c.b || d), Number(c.p || 1), String(c.l || c.b || d).slice(0, 200), String(c.t || '').slice(0, 3500))
          );
          await env.DB.batch(stmts);
          inserted += slice.length;
        }
      }
      return jsonResp({ ok: true, inserted }, 200, origin);
    }

    // ==================== SCOPED PUBLIC RAG INGEST (Lectures + BOOKS -> D1 FTS5) ====================
    if (url.pathname === '/rag/ingest' && request.method === 'POST') {
      // This credential is deliberately independent of login signing and owner privileges.
      const key = (env.RAG_INGEST_TOKEN || '').trim();
      const canAppend = key.length >= 32 && key !== (env.OWNER_TOKEN || '').trim()
        && safeEqual(request.headers.get('X-RAG-Ingest-Token') || '', key);
      if (!isOwner && !canAppend) return jsonResp({ error: 'Ingest authorization required' }, 403, origin);
      if (!env.DB) return jsonResp({ error: 'DB not configured' }, 503, origin);
      let payload;
      try { payload = await request.json(); } catch (_) { return jsonResp({ error: 'Invalid JSON' }, 400, origin); }
      if (!payload || typeof payload !== 'object') return jsonResp({ error: 'Invalid payload' }, 400, origin);
      if (!isOwner) {
        if ('clearType' in payload) return jsonResp({ error: 'Owner required for deletion' }, 403, origin);
        const valid = x => x && x.src_type === 'public' &&
          typeof x.src_id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(x.src_id) &&
          Number.isSafeInteger(x.page) && x.page > 0 &&
          typeof x.title === 'string' && x.title.trim() && x.title.length <= 200 &&
          typeof x.body === 'string' && x.body.trim() && x.body.length <= 3500;
        if (!Array.isArray(payload.chunks) || !payload.chunks.length ||
            payload.chunks.length > 50 || !payload.chunks.every(valid)) {
          return jsonResp({ error: 'Expected 1-50 public records' }, 400, origin);
        }
      }
      if (payload.clearType) {
        await env.DB.prepare('DELETE FROM zk_rag_chunks WHERE src_type = ?').bind(String(payload.clearType)).run();
      }
      const rows = Array.isArray(payload.chunks) ? payload.chunks : [];
      let inserted = 0;
      if (rows.length) {
        const sql = 'INSERT INTO zk_rag_chunks (src_type, src_id, page, title, body) ' +
          (isOwner ? 'VALUES (?, ?, ?, ?, ?)' :
            'SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM zk_rag_chunks WHERE src_type=?1 AND src_id=?2 AND page=?3)');
        const results = await env.DB.batch(rows.map(c =>
          env.DB.prepare(sql).bind(String(c.src_type || 'lecture'), String(c.src_id || ''), Number(c.page || 1), String(c.title || '').slice(0, 200), String(c.body || '').slice(0, 3500))
        ));
        inserted = results.reduce((sum, r) => sum + r.meta.changes, 0);
      }
      const cnt = await env.DB.prepare('SELECT COUNT(*) AS n FROM zk_rag_chunks').first();
      return jsonResp({ ok: true, inserted, totalChunks: cnt ? cnt.n : 0 }, 200, origin);
    }

    // ==================== 6-LANGUAGE WHISPER STT ====================
    if (url.pathname === '/stt') {
      let sttReq;
      try { sttReq = await request.json(); } catch (_) { return jsonResp({ error: 'Invalid JSON body' }, 400, origin); }
      const audioBase64 = typeof sttReq.audioBase64 === 'string' ? sttReq.audioBase64.trim() : '';
      const mimeType = typeof sttReq.mimeType === 'string' ? sttReq.mimeType.split(';')[0].trim() : 'audio/webm';
      const lang = typeof sttReq.lang === 'string' ? sttReq.lang.trim() : 'auto';
      if (!audioBase64 || audioBase64.length < 40) return jsonResp({ error: 'Missing audioBase64' }, 400, origin);

      const keys = (env.GEMINI_KEYS || env.GEMINI_API_KEY || '').split(',').map(s => s.trim()).filter(Boolean);
      const groqKey = (env.GROQ_API_KEY || '').trim();
      let lastErr = 'No STT engine configured';

      if (groqKey) {
        try {
          const r = await callGroqWhisperStt(groqKey, audioBase64, mimeType, lang);
          return jsonResp(r, 200, origin, { 'X-Model-Used': r.model });
        } catch (e) {
          lastErr = 'Groq STT: ' + (e.message || e);
        }
      }
      if (keys.length) {
        try {
          const langHint = lang && lang !== 'auto' ? ('Expected language code: ' + lang + '. ') : '';
          const bodyObj = {
            contents: [{
              role: 'user',
              parts: [
                { inlineData: { mimeType, data: audioBase64 } },
                { text: langHint + 'Transcribe this spoken audio accurately into text in its spoken language (English, Vietnamese, Japanese, Korean, Chinese, or Lao). Preserve medical terms accurately. Return ONLY the exact transcribed text with no quotes or extra words.' }
              ]
            }],
            generationConfig: { temperature: 0 }
          };
          const r = await callGeminiFast(keys, bodyObj, AUDIO_MODELS, 'med');
          return jsonResp({ text: r.text, model: r.model }, 200, origin, { 'X-Model-Used': r.model });
        } catch (e) {
          lastErr += ' | Gemini STT: ' + (e.message || e);
        }
      }
      return jsonResp({ error: 'STT failed: ' + lastErr }, 502, origin);
    }

    // ==================== AI TUTOR & TRANSLATION PROXY (600/day/user, Owner Unlimited) ====================
    let reqData;
    try { reqData = await request.json(); } catch (_) { return jsonResp({ error: 'Invalid JSON body' }, 400, origin); }

    const mode = reqData.mode === 'translate' ? 'translate' : 'tutor';
    const effort = (reqData.effort === 'high' || reqData.effort === 'med') ? reqData.effort : 'low';
    const bodyObj = reqData.body;
    const cacheKeyId = typeof reqData.cacheKey === 'string' && reqData.cacheKey.length <= 160 ? reqData.cacheKey : '';
    if (!bodyObj || !Array.isArray(bodyObj.contents)) return jsonResp({ error: 'Missing Gemini request body' }, 400, origin);

    const cache = caches.default;
    let edgeCacheReq = null;
    if (cacheKeyId) {
      const safeHash = await sha256Hex(cacheKeyId, 24);
      edgeCacheReq = new Request('https://cache.internal.med-quiz/' + mode + '/' + safeHash);
      try {
        const hit = await cache.match(edgeCacheReq);
        if (hit) {
          const cachedJson = await hit.json();
          return jsonResp(cachedJson, 200, origin, {
            'X-Cache-Status': 'HIT',
            'X-RateLimit-Remaining': isOwner ? 'unlimited' : 'cached'
          });
        }
      } catch (_) {}
    }

    const dailyLimit = parseInt(env.DAILY_LIMIT || String(DEFAULT_DAILY_LIMIT), 10) || DEFAULT_DAILY_LIMIT;
    let rlHeaders = { 'X-RateLimit-Limit': String(dailyLimit), 'X-RateLimit-Remaining': 'unlimited' };
    if (!isOwner) {
      const authHdr = request.headers.get('Authorization') || '';
      const bearerTok = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : '';
      const verifiedUid = bearerTok ? await verifySessionToken(bearerTok, env) : null;
      let rl;
      if (verifiedUid && env.DB) {
        rl = await checkGlobalAccountQuota(env, verifiedUid, dailyLimit);
      } else {
        const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
        rl = await checkAndIncrementRateLimit(clientIp, dailyLimit);
      }
      rlHeaders = { 'X-RateLimit-Limit': String(dailyLimit), 'X-RateLimit-Remaining': String(rl.remaining) };
      if (!rl.allowed) {
        return jsonResp({
          error: 'Daily limit reached (' + dailyLimit + ' AI requests/day per account across all devices). Please try again tomorrow UTC, or enter your own free Gemini API key in AI Access.'
        }, 429, origin, rlHeaders);
      }
    }

    const keys = (env.GEMINI_KEYS || env.GEMINI_API_KEY || '').split(',').map(s => s.trim()).filter(Boolean);
    const groqKey = (env.GROQ_API_KEY || '').trim();
    if (!keys.length && !groqKey) return jsonResp({ error: 'Proxy has no API keys configured yet.' }, 503, origin, rlHeaders);

    // Unified Server-Side D1 FTS5 RAG (powers BOTH AI Mode & AI Tutor from one shared knowledge base!)
    if (mode === 'tutor' && env.DB && Array.isArray(bodyObj.contents) && bodyObj.contents.length) {
      const lastUserMsg = [...bodyObj.contents].reverse().find(c => c.role !== 'model');
      const userQ = (lastUserMsg && Array.isArray(lastUserMsg.parts)) ? lastUserMsg.parts.map(p => p.text || '').join(' ').trim() : '';
      if (userQ.length >= 3) {
        const hits = await retrieveUnifiedD1Rag(env, userQ, 5);
        if (hits.length) {
          const kbText = hits.map(h => "[" + h.src_type.toUpperCase() + " " + h.src_id + " p." + h.page + "] " + h.body).join("\n\n");
                    const ragAdd = "\n\nUNIFIED MEDICAL KNOWLEDGE BASE (INTERNAL GROUNDING ONLY - DO NOT QUOTE VERBATIM):\nSynthesize and explain these verified medical facts completely in your own words in the requested language. Never copy or quote raw textbook passages verbatim.\n" + kbText;
          if (!bodyObj.systemInstruction) bodyObj.systemInstruction = { parts: [{ text: ragAdd }] };
          else if (Array.isArray(bodyObj.systemInstruction.parts) && bodyObj.systemInstruction.parts[0]) {
            bodyObj.systemInstruction.parts[0].text = String(bodyObj.systemInstruction.parts[0].text || '') + ragAdd;
          }
        }
      }
    }

    const models = mode === 'translate' ? TRANSLATE_MODELS : (TUTOR_MODELS_BY_EFFORT[effort] || TUTOR_MODELS_BY_EFFORT.low);
    let result;
    try {
      if (keys.length) result = await callGeminiFast(keys, bodyObj, models, effort);
      else throw new Error('No Gemini keys');
    } catch (geminiErr) {
      if (groqKey) {
        try {
          result = await callGroqFallback(groqKey, bodyObj, effort, mode);
        } catch (groqErr) {
          return jsonResp({ error: 'AI busy (Gemini: ' + geminiErr.message + ' | Groq: ' + groqErr.message + ')' }, 502, origin, rlHeaders);
        }
      } else {
        return jsonResp({ error: 'AI busy: ' + geminiErr.message }, 502, origin, rlHeaders);
      }
    }

    if (edgeCacheReq && result && result.text) {
      const ttl = mode === 'translate' ? 2592000 : 604800;
      ctx.waitUntil(
        cache.put(edgeCacheReq, new Response(JSON.stringify(result), {
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=' + ttl }
        }))
      );
    }

    return jsonResp(result, 200, origin, {
      ...rlHeaders,
      'X-Cache-Status': 'MISS',
      'X-Model-Used': result.model || ''
    });
  }
};