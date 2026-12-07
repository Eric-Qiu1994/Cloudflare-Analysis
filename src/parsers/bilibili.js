import { fetchWithTimeout } from '../utils/http.js';

const BILI_HOST_RE = /(?:^|\.)(?:bilibili\.com|b23\.tv)$/i;

export function matchBilibili(url) {
  return BILI_HOST_RE.test(url.hostname);
}

/**
 * Parse a public Bilibili video link (resolves b23.tv short links and fetches public MP4 stream).
 */
export async function parseBilibili(targetUrl) {
  let finalUrl = targetUrl;
  const parsed = new URL(targetUrl);

  if (/b23\.tv$/i.test(parsed.hostname)) {
    const res = await fetchWithTimeout(targetUrl, { redirect: 'follow' });
    finalUrl = res.url || targetUrl;
  }

  const bvMatch = finalUrl.match(/BV([a-zA-Z0-9]{10})/);
  const avMatch = finalUrl.match(/av(\d+)/i);
  if (!bvMatch && !avMatch) {
    throw new Error('未识别到有效的 Bilibili 视频 ID (BV/av)');
  }

  const viewUrl = new URL('https://api.bilibili.com/x/web-interface/view');
  if (bvMatch) viewUrl.searchParams.set('bvid', `BV${bvMatch[1]}`);
  else viewUrl.searchParams.set('aid', avMatch[1]);

  const viewRes = await fetchWithTimeout(viewUrl.toString(), {
    headers: { Referer: 'https://www.bilibili.com/' },
  });
  const viewJson = await viewRes.json();

  if (viewJson.code !== 0 || !viewJson.data) {
    throw new Error(viewJson.message || '获取 Bilibili 视频信息失败');
  }

  const { bvid, cid, title, pic, owner } = viewJson.data;
  const playUrl = new URL('https://api.bilibili.com/x/player/playurl');
  playUrl.searchParams.set('bvid', bvid);
  playUrl.searchParams.set('cid', String(cid));
  playUrl.searchParams.set('qn', '80');
  playUrl.searchParams.set('fnval', '1');
  playUrl.searchParams.set('platform', 'html5');

  const playRes = await fetchWithTimeout(playUrl.toString(), {
    headers: { Referer: `https://www.bilibili.com/video/${bvid}` },
  });
  const playJson = await playRes.json();

  const durl = playJson.data?.durl?.[0];
  if (playJson.code !== 0 || !durl?.url) {
    throw new Error(playJson.message || '获取 Bilibili 播放地址失败（可能需要登录或视频受限）');
  }

  return {
    platform: 'bilibili',
    platformName: '哔哩哔哩',
    type: 'video',
    title: title || bvid,
    author: owner?.name || '',
    cover: pic || '',
    downloadUrl: durl.url,
    headers: { Referer: 'https://www.bilibili.com/' },
  };
}
