/**
 * Extract the first HTTP(S) URL and optional share password from raw user input
 * (e.g. "链接: https://wwx.lanzoux.com/i12345 提取码: abcd").
 */
export function extractShareInput(rawInput, explicitPwd = '') {
  const text = String(rawInput ?? '').trim();
  const urlMatch = text.match(/https?:\/\/[^\s<>"'\]）)]+/i);
  if (!urlMatch) {
    return { url: null, pwd: explicitPwd.trim() };
  }

  let url = urlMatch[0].replace(/[.,;!?]+$/, '');
  let pwd = explicitPwd.trim();

  if (!pwd) {
    try {
      const parsed = new URL(url);
      pwd = parsed.searchParams.get('pwd') || parsed.searchParams.get('password') || '';
    } catch {
      // Ignore malformed URL here; caller validates URL
    }
  }

  if (!pwd) {
    const pwdMatch = text.match(/(?:提取码|密码|访问码|口令|pwd|code)\s*[:：=]?\s*([a-zA-Z0-9]{3,8})/i);
    if (pwdMatch) {
      pwd = pwdMatch[1];
    }
  }

  return { url, pwd };
}

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = n;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(val >= 100 || idx === 0 ? 0 : 2)} ${units[idx]}`;
}
