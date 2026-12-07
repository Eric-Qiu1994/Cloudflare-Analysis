import { fetchWithTimeout } from '../utils/http.js';

const MEDIA_EXT_RE = /\.(mp4|webm|m3u8|mp3|flac|zip|7z|apk|exe|pdf)(?:\?.*)?$/i;

/**
 * Fallback parser: direct media URLs or OpenGraph og:video / og:title pages.
 */
export async function parseGeneric(targetUrl) {
  if (MEDIA_EXT_RE.test(targetUrl)) {
    const pathname = new URL(targetUrl).pathname;
    const filename = decodeURIComponent(pathname.split('/').pop() || 'media');
    return {
      platform: 'generic',
      platformName: '直链媒体',
      type: /\.(mp4|webm|m3u8)$/i.test(targetUrl) ? 'video' : 'file',
      title: filename,
      downloadUrl: targetUrl,
    };
  }

  const res = await fetchWithTimeout(targetUrl);
  const contentType = res.headers.get('content-type') || '';

  if (/^(video|audio|application\/octet-stream)/i.test(contentType)) {
    const pathname = new URL(res.url || targetUrl).pathname;
    return {
      platform: 'generic',
      platformName: '直链媒体',
      type: contentType.startsWith('video/') ? 'video' : 'file',
      title: decodeURIComponent(pathname.split('/').pop() || 'download'),
      downloadUrl: res.url || targetUrl,
    };
  }

  const html = await res.text();
  const ogVideo =
    html.match(/<meta[^>]+property=["']og:video(?::url)?["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<video[^>]+src=["']([^"']+)["']/i)?.[1];

  if (!ogVideo) {
    throw new Error('暂不支持该平台链接，或页面未包含可解析的公开媒体直链');
  }

  const title =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<title>([^<]+)<\/title>/i)?.[1] ||
    '解析结果';
  const cover = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';

  return {
    platform: 'generic',
    platformName: '通用网页媒体',
    type: 'video',
    title: title.trim(),
    cover,
    downloadUrl: new URL(ogVideo, res.url || targetUrl).toString(),
  };
}
