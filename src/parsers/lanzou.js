import { fetchWithTimeout, UA_MOBILE } from '../utils/http.js';

const LANZOU_HOST_RE = /(?:^|\.)lanzou[a-z]*\.com$/i;

export function matchLanzou(url) {
  return LANZOU_HOST_RE.test(url.hostname);
}

/**
 * Parse a public Lanzou share link (with optional extraction password).
 */
export async function parseLanzou(targetUrl, pwd = '') {
  const parsed = new URL(targetUrl);
  const res = await fetchWithTimeout(parsed.toString(), {
    headers: { 'User-Agent': UA_MOBILE },
  });
  if (!res.ok) {
    throw new Error(`Lanzou upstream returned HTTP ${res.status}`);
  }
  const html = await res.text();

  if (/文件取消分享|文件不存在|已被删除/.test(html)) {
    throw new Error('蓝奏云分享链接已失效或不存在');
  }

  const title =
    html.match(/<title>([^<]+)<\/title>/i)?.[1]?.replace(/\s*-\s*蓝奏云.*$/, '').trim() ||
    html.match(/class="appname"[^>]*>([^<]+)</i)?.[1]?.trim() ||
    '蓝奏云文件';
  const size = html.match(/文件大小[：:]\s*([^<\n]+)/i)?.[1]?.trim() || '';

  // Check if password-protected or direct iframe
  const signMatch = html.match(/['"]sign['"]\s*:\s*['"]([^'"]+)['"]/i) || html.match(/var\s+skdklds\s*=\s*['"]([^'"]+)['"]/);
  const ajaxMatch = html.match(/url\s*:\s*['"](\/ajaxm\.php[^'"]*)['"]/i);

  // Some Lanzou pages embed an iframe (/fn?...) when no password is needed
  const iframeSrc = html.match(/<iframe[^>]+src=['"](\/fn\?[^'"]+)['"]/i)?.[1];
  let ajaxHtml = html;
  let referer = parsed.toString();

  if (iframeSrc && !ajaxMatch) {
    const iframeUrl = new URL(iframeSrc, parsed.origin).toString();
    const iframeRes = await fetchWithTimeout(iframeUrl, {
      headers: { 'User-Agent': UA_MOBILE, Referer: parsed.toString() },
    });
    ajaxHtml = await iframeRes.text();
    referer = iframeUrl;
  }

  const sign =
    ajaxHtml.match(/['"]sign['"]\s*:\s*['"]([^'"]+)['"]/i)?.[1] ||
    ajaxHtml.match(/var\s+(?:postdown|skdklds|ajaxdata)\s*=\s*['"]([^'"]+)['"]/i)?.[1] ||
    signMatch?.[1];

  const ajaxPath = ajaxHtml.match(/url\s*:\s*['"](\/ajaxm\.php[^'"]*)['"]/i)?.[1] || '/ajaxm.php';
  const action = ajaxHtml.match(/['"]action['"]\s*:\s*['"]([^'"]+)['"]/i)?.[1] || 'downprocess';

  if (!sign) {
    throw new Error('未能提取蓝奏云解析参数（可能是目录分享或页面结构已变更）');
  }

  const needsPwd = /输入密码|pwd/i.test(ajaxHtml) && !iframeSrc;
  if (needsPwd && !pwd) {
    throw new Error('该蓝奏云分享需要提取码，请在输入中附带提取码');
  }

  const body = new URLSearchParams({ action, sign });
  if (pwd) body.set('p', pwd);

  const apiUrl = new URL(ajaxPath, parsed.origin).toString();
  const apiRes = await fetchWithTimeout(apiUrl, {
    method: 'POST',
    headers: {
      'User-Agent': UA_MOBILE,
      Referer: referer,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: body.toString(),
  });

  const data = await apiRes.json();
  if (data.zt !== 1 || !data.dom || !data.url) {
    throw new Error(data.inf || '蓝奏云直链解析失败（请检查提取码）');
  }

  const downloadUrl = `${data.dom}/file/${data.url}`;
  return {
    platform: 'lanzou',
    platformName: '蓝奏云',
    type: 'file',
    title: data.inf && typeof data.inf === 'string' && !data.inf.includes('成功') ? data.inf : title,
    size,
    downloadUrl,
  };
}
