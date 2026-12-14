/**
 * IUHW Medical Quiz Hub — 100% FREE Cloudflare Worker AI Proxy
 * Features:
 *  - Zero API key needed for visitors on https://med-quiz.github.io
 *  - CORS locked strictly to https://med-quiz.github.io (+ localhost for dev)
 *  - Multi-Key Rotation Pool (GEMINI_KEYS comma-separated) + automatic model fallback
 *  - Optional Groq Free Tier fallback (GROQ_API_KEY) if all Gemini keys hit 429
 *  - Shared Edge Cache (Cloudflare Cache API — 100% FREE, UNLIMITED reads/writes!) for translations & quick tutor prompts
 *  - Per-IP Daily Rate Limit: 500 requests / day / user (UTC)
 *  - Owner Unlimited Bypass: send header `X-Owner-Token` matching secret `OWNER_TOKEN`
 *  - 100% Free Tier compatible (NO credit card, NO paid KV/DO required)
 */

const ALLOWED_ORIGINS = new Set([
  'https://med-quiz.github.io',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:3000'
]);

const DEFAULT_DAILY_LIMIT = 500;
const TRANSLATE_MODELS = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.0-flash'];
const TUTOR_MODELS = ['gemini-2.5-flash', 'gemini-3.0-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];

// In-memory per-isolate rate-limit counter (backed by Cloudflare Cache API per PoP — 100% Free!)
const memRateMap = new Map();

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : 'https://med-quiz.github.io';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Owner-Token',
    'Access-Control-Expose-Headers': 'X-RateLimit-Limit, X-RateLimit-Remaining, X-Cache-Status, X-Model-Used',
    'Vary': 'Origin'
  };
}

function jsonResp(obj, status, origin, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(origin),
      ...extraHeaders
    }
  });
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

async function checkAndIncrementRateLimit(ip, dailyLimit) {
  const day = new Date().toISOString().slice(0, 10); // YYYY-MM-DD UTC
  const ipHash = await sha256Hex(`${day}:${ip || 'anon'}`);
  const memKey = `${day}:${ipHash}`;
  const cacheKey = new Request(`https://rate.internal.med-quiz/${day}/${ipHash}`);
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

  if (count >= dailyLimit) {
    return { allowed: false, count, remaining: 0 };
  }

  count += 1;
  memRateMap.set(memKey, count);
  try {
    await cache.put(
      cacheKey,
      new Response(String(count), { headers: { 'Cache-Control': 'public, max-age=86400' } })
    );
  } catch (_) {}

  return { allowed: true, count, remaining: Math.max(0, dailyLimit - count) };
}

async function callGeminiWithRotation(keys, bodyObj, models) {
  let lastErr = 'All Gemini keys/models temporarily busy.';

  async function tryPass(withTools) {
    // Rotate starting key pseudo-randomly to spread load evenly across the Free Tier key pool
    const offset = Math.floor(Math.random() * keys.length);
    for (let kIdx = 0; kIdx < keys.length; kIdx++) {
      const apiKey = keys[(offset + kIdx) % keys.length];
      for (const model of models) {
        try {
          const payload = JSON.parse(JSON.stringify(bodyObj));
          if (!withTools) delete payload.tools;
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            }
          );
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            lastErr = (data && data.error && data.error.message)
              ? `${model}: ${data.error.message}`
              : `${model}: HTTP ${res.status}`;
            // On 429 (quota) or 503, move to next model/key immediately
            continue;
          }
          const cand = data.candidates && data.candidates[0];
          const parts = (cand && cand.content && cand.content.parts) || [];
          const txt = parts
            .filter(p => !p.thought && typeof p.text === 'string')
            .map(p => p.text)
            .join('\n')
            .trim();
          const rawChunks = (cand && cand.groundingMetadata && Array.isArray(cand.groundingMetadata.groundingChunks))
            ? cand.groundingMetadata.groundingChunks
            : [];
          const webSources = [];
          const seenUri = new Set();
          for (const ch of rawChunks) {
            if (ch && ch.web && ch.web.uri && !seenUri.has(ch.web.uri)) {
              seenUri.add(ch.web.uri);
              webSources.push({ title: ch.web.title || ch.web.uri, uri: ch.web.uri });
            }
          }
          if (txt) {
            return { text: txt, model, webSources, usedWebRag: !!withTools && !!(bodyObj && bodyObj.tools) };
          }
          lastErr = `${model}: Empty response`;
        } catch (e) {
          lastErr = e.message || String(e);
        }
      }
    }
    return null;
  }

  const first = await tryPass(true);
  if (first) return first;
  if (bodyObj && bodyObj.tools) {
    const fallback = await tryPass(false);
    if (fallback) return fallback;
  }
  throw new Error(lastErr);
}

async function callGroqFallback(groqKey, bodyObj) {
  const msgs = [];
  const sysTxt = bodyObj?.systemInstruction?.parts?.map(p => p.text).join('\n') || '';
  if (sysTxt) msgs.push({ role: 'system', content: sysTxt });
  for (const c of (bodyObj.contents || [])) {
    const role = c.role === 'model' ? 'assistant' : 'user';
    const content = (c.parts || []).map(p => p.text || '').join('\n');
    if (content) msgs.push({ role, content });
  }
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${groqKey}`
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: msgs,
      temperature: bodyObj?.generationConfig?.temperature ?? 0.2
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Groq HTTP ${res.status}`);
  const txt = data?.choices?.[0]?.message?.content?.trim();
  if (!txt) throw new Error('Groq empty response');
  return { text: txt, model: 'groq/llama-3.3-70b', webSources: [], usedWebRag: false };
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      const keys = (env.GEMINI_KEYS || env.GEMINI_API_KEY || '').split(',').map(s => s.trim()).filter(Boolean);
      return jsonResp({
        ok: true,
        service: 'IUHW Medical Quiz AI Proxy (100% Free Tier)',
        keysConfigured: keys.length,
        hasGroqFallback: !!(env.GROQ_API_KEY && env.GROQ_API_KEY.trim()),
        dailyLimitPerUser: parseInt(env.DAILY_LIMIT || String(DEFAULT_DAILY_LIMIT), 10)
      }, 200, origin);
    }

    if (request.method !== 'POST') {
      return jsonResp({ error: 'Method not allowed' }, 405, origin);
    }

    // Strict origin check (allow direct curl/health without origin only with owner token)
    const ownerToken = (request.headers.get('X-Owner-Token') || '').trim();
    const isOwner = !!(env.OWNER_TOKEN && env.OWNER_TOKEN.trim() && ownerToken === env.OWNER_TOKEN.trim());
    if (origin && !ALLOWED_ORIGINS.has(origin) && !isOwner) {
      return jsonResp({ error: 'Origin not allowed' }, 403, origin);
    }

    let reqData;
    try {
      reqData = await request.json();
    } catch (_) {
      return jsonResp({ error: 'Invalid JSON body' }, 400, origin);
    }

    const mode = reqData.mode === 'translate' ? 'translate' : 'tutor';
    const bodyObj = reqData.body;
    const cacheKeyId = typeof reqData.cacheKey === 'string' && reqData.cacheKey.length <= 140 ? reqData.cacheKey : '';
    if (!bodyObj || !Array.isArray(bodyObj.contents)) {
      return jsonResp({ error: 'Missing Gemini request body' }, 400, origin);
    }

    // 1. Check Shared Edge Cache FIRST (translations & quick prompts -> 0 API calls & does NOT count against user rate limit!)
    const cache = caches.default;
    let edgeCacheReq = null;
    if (cacheKeyId) {
      const safeHash = await sha256Hex(cacheKeyId);
      edgeCacheReq = new Request(`https://cache.internal.med-quiz/${mode}/${safeHash}`);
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

    // 2. Per-user daily rate limit (500/day/user; Owner = UNLIMITED)
    const dailyLimit = parseInt(env.DAILY_LIMIT || String(DEFAULT_DAILY_LIMIT), 10) || DEFAULT_DAILY_LIMIT;
    let rlHeaders = { 'X-RateLimit-Limit': String(dailyLimit), 'X-RateLimit-Remaining': 'unlimited' };
    if (!isOwner) {
      const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
      const rl = await checkAndIncrementRateLimit(clientIp, dailyLimit);
      rlHeaders = { 'X-RateLimit-Limit': String(dailyLimit), 'X-RateLimit-Remaining': String(rl.remaining) };
      if (!rl.allowed) {
        return jsonResp({
          error: `Daily limit reached (${dailyLimit} AI requests/day). Please try again tomorrow UTC, or enter your own free Gemini API key in Settings.`
        }, 429, origin, rlHeaders);
      }
    }

    // 3. Call Gemini Multi-Key Rotation Pool (+ optional Groq fallback)
    const keys = (env.GEMINI_KEYS || env.GEMINI_API_KEY || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!keys.length) {
      return jsonResp({ error: 'Proxy has no GEMINI_KEYS configured yet.' }, 503, origin, rlHeaders);
    }

    const models = mode === 'translate' ? TRANSLATE_MODELS : TUTOR_MODELS;
    let result;
    try {
      result = await callGeminiWithRotation(keys, bodyObj, models);
    } catch (geminiErr) {
      if (env.GROQ_API_KEY && env.GROQ_API_KEY.trim() && mode === 'tutor') {
        try {
          result = await callGroqFallback(env.GROQ_API_KEY.trim(), bodyObj);
        } catch (groqErr) {
          return jsonResp({ error: `AI busy: ${geminiErr.message}` }, 502, origin, rlHeaders);
        }
      } else {
        return jsonResp({ error: `AI busy: ${geminiErr.message}` }, 502, origin, rlHeaders);
      }
    }

    // 4. Store in Shared Edge Cache (30 days for translations, 7 days for quick tutor prompts)
    if (edgeCacheReq && result && result.text) {
      const ttl = mode === 'translate' ? 2592000 : 604800;
      ctx.waitUntil(
        cache.put(
          edgeCacheReq,
          new Response(JSON.stringify(result), {
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': `public, max-age=${ttl}`
            }
          })
        )
      );
    }

    return jsonResp(result, 200, origin, {
      ...rlHeaders,
      'X-Cache-Status': 'MISS',
      'X-Model-Used': result.model || ''
    });
  }
};
