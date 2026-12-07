import { fetchWithTimeout, UA_MOBILE } from '../utils/http.js';

const DOUYIN_HOST_RE = /(?:^|\.)(?:douyin\.com|iesdouyin\.com)$/i;

export function matchDouyin(url) {
  return DOUYIN_HOST_RE.test(url.hostname);
}

/**
 * Parse a public Douyin share link and extract watermark-free video URL from share page metadata.
 */
export async function parseDouyin(targetUrl) {
  let resolvedUrl = targetUrl;
  const parsed = new URL(targetUrl);

  if (/^v\.douyin\.com$/i.test(parsed.hostname)) {
    const redirectRes = await fetchWithTimeout(targetUrl, {
      headers: { 'User-Agent': UA_MOBILE },
      redirect: 'follow',
    });
    resolvedUrl = redirectRes.url || targetUrl;
  }

  const idMatch = resolvedUrl.match(/\/(?:video|note)\/(\d+)/) || resolvedUrl.match(/modal_id=(\d+)/);
  if (!idMatch) {
    throw new Error('未能从抖音链接中提取视频 ID');
  }
  const awemeId = idMatch[1];

  const shareUrl = `https://www.iesdouyin.com/share/video/${awemeId}/`;
  const res = await fetchWithTimeout(shareUrl, {
    headers: { 'User-Agent': UA_MOBILE },
  });
  if (!res.ok) {
    throw new Error(`抖音分享页请求失败: HTTP ${res.status}`);
  }
  const html = await res.text();

  // Try extracting embedded _ROUTER_DATA JSON or playwm URL from share HTML
  const routerMatch = html.match(/window\._ROUTER_DATA\s*=\s*(\{.+?\})\s*<\/script>/s);
  if (routerMatch) {
    try {
      const data = JSON.parse(routerMatch[1]);
      const item =
        data?.loaderData?.['video_(id)/page']?.videoInfoRes?.item_list?.[0] ||
        Object.values(data?.loaderData || {}).find((v) => v?.videoInfoRes?.item_list?.[0])?.videoInfoRes?.item_list?.[0];

      if (item?.video?.play_addr?.url_list?.[0]) {
        const rawPlayUrl = item.video.play_addr.url_list[0].replace('/playwm/', '/play/');
        return {
          platform: 'douyin',
          platformName: '抖音',
          type: 'video',
          title: item.desc || `抖音视频 ${awemeId}`,
          author: item.author?.nickname || '',
          cover: item.video.cover?.url_list?.[0] || '',
          downloadUrl: rawPlayUrl,
        };
      }
    } catch {
      // Fall through to regex fallback
    }
  }

  const wmMatch = html.match(/https?:\/\/[^"'\s]+playwm[^"'\s]+/i);
  if (wmMatch) {
    return {
      platform: 'douyin',
      platformName: '抖音',
      type: 'video',
      title: `抖音视频 ${awemeId}`,
      downloadUrl: wmMatch[0].replace('/playwm/', '/play/'),
    };
  }

  throw new Error('未能解析该抖音视频（可能为私密视频或页面结构受限）');
}
