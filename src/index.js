import { PLATFORMS, parseLink } from './parsers/index.js';
import { renderHtml } from './ui.js';
import { extractShareInput } from './utils/extract.js';
import { UA_DESKTOP, isSafePublicUrl, jsonResponse } from './utils/http.js';

async function handleParse(request, env = {}) {
  let rawInput = '';
  let explicitPwd = '';
  let options = {};

  if (request.method === 'GET') {
    const reqUrl = new URL(request.url);
    rawInput = reqUrl.searchParams.get('url') || reqUrl.searchParams.get('input') || '';
    explicitPwd = reqUrl.searchParams.get('pwd') || '';
  } else {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ ok: false, error: '请求体必须是有效的 JSON' }, 400);
    }
    rawInput = body?.input || body?.url || '';
    explicitPwd = body?.pwd || '';
    options = { cookie: body?.cookie, aliyunToken: body?.aliyunToken };
  }

  const { url, pwd } = extractShareInput(rawInput, explicitPwd);
  if (!url || !isSafePublicUrl(url)) {
    return jsonResponse({ ok: false, error: '未检测到合法的公开 HTTP(S) 链接' }, 400);
  }

  try {
    const data = await parseLink(url, pwd, env, options);
    return jsonResponse({ ok: true, data });
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || '解析失败' }, 502);
  }
}

async function handleProxy(request, env = {}) {
  const reqUrl = new URL(request.url);
  const target = reqUrl.searchParams.get('url') || '';
  if (!isSafePublicUrl(target)) {
    return jsonResponse({ ok: false, error: '无效或不允许代理的目标地址' }, 400);
  }

  const headers = new Headers({ 'User-Agent': UA_DESKTOP });
  const range = request.headers.get('Range');
  if (range) headers.set('Range', range);

  const referer = reqUrl.searchParams.get('referer');
  if (referer && isSafePublicUrl(referer)) {
    headers.set('Referer', referer);
  }

  // Keep QUARK_COOKIE server-side when proxying Quark CDN downloads
  const targetHost = new URL(target).hostname;
  if (/(?:^|\.)quark\.cn$/i.test(targetHost) && env.QUARK_COOKIE) {
    headers.set('Cookie', env.QUARK_COOKIE);
  }

  const upstream = await fetch(target, { headers, redirect: 'follow' });
  const outHeaders = new Headers();
  for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const val = upstream.headers.get(key);
    if (val) outHeaders.set(key, val);
  }
  outHeaders.set('Access-Control-Allow-Origin', '*');

  if (reqUrl.searchParams.get('download') === '1') {
    const rawName = (reqUrl.searchParams.get('filename') || 'download').replace(/["\r\n]/g, '_');
    outHeaders.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(rawName)}`);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}

export default {
  async fetch(request, env = {}) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
      });
    }

    const { pathname } = new URL(request.url);

    if (request.method === 'GET' && pathname === '/') {
      return new Response(renderHtml(), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    if (request.method === 'GET' && pathname === '/api/platforms') {
      return jsonResponse({ ok: true, platforms: PLATFORMS });
    }

    if ((request.method === 'GET' || request.method === 'POST') && pathname === '/api/parse') {
      return handleParse(request, env);
    }

    if (request.method === 'GET' && pathname === '/api/proxy') {
      return handleProxy(request, env);
    }

    return jsonResponse({ ok: false, error: 'Not Found' }, 404);
  },
};
