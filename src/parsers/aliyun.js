import { formatBytes } from '../utils/extract.js';
import { UA_DESKTOP, fetchWithTimeout } from '../utils/http.js';

const ALIYUN_HOST_RE = /(?:^|\.)(?:alipan|aliyundrive)\.com$/i;

export function matchAliyun(url) {
  return ALIYUN_HOST_RE.test(url.hostname);
}

async function aliyunPost(url, body, extraHeaders = {}) {
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'User-Agent': UA_DESKTOP,
      Referer: 'https://www.alipan.com/',
      Origin: 'https://www.alipan.com',
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.message || `阿里云盘接口异常 (HTTP ${res.status})`);
  }
  return json;
}

/**
 * Parse an Aliyun Drive share link using a user-provided ALIYUN_REFRESH_TOKEN.
 */
export async function parseAliyun(targetUrl, pwd = '', env = {}, options = {}) {
  const refreshToken = (options.aliyunToken || env.ALIYUN_REFRESH_TOKEN || '').trim();
  if (!refreshToken) {
    throw new Error('阿里云盘解析需要配置 ALIYUN_REFRESH_TOKEN（请在 Cloudflare Secrets 中设置或通过请求传入）');
  }

  const parsed = new URL(targetUrl);
  const shareId = parsed.pathname.match(/\/s\/([a-zA-Z0-9]+)/)?.[1];
  if (!shareId) {
    throw new Error('无效的阿里云盘分享链接');
  }

  const authJson = await aliyunPost('https://auth.aliyundrive.com/v2/account/token', {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  const accessToken = authJson.access_token;
  if (!accessToken) {
    throw new Error('阿里云盘 refresh_token 无效或已过期');
  }

  const tokenJson = await aliyunPost('https://api.aliyundrive.com/v2/share_link/get_share_token', {
    share_id: shareId,
    share_pwd: pwd || '',
  });
  const shareToken = tokenJson.share_token;
  if (!shareToken) {
    throw new Error('获取阿里云盘 share_token 失败（请检查链接或提取码）');
  }

  const listJson = await aliyunPost(
    'https://api.aliyundrive.com/adrive/v2/file/list_by_share',
    {
      share_id: shareId,
      parent_file_id: 'root',
      limit: 50,
      order_by: 'name',
      order_direction: 'ASC',
    },
    { 'x-share-token': shareToken }
  );

  const items = listJson.items || [];
  if (!items.length) {
    throw new Error('阿里云盘分享内容为空或已失效');
  }

  const firstFile = items.find((item) => item.type === 'file') || items[0];
  if (firstFile.type !== 'file') {
    return {
      platform: 'aliyun',
      platformName: '阿里云盘',
      type: 'folder',
      title: firstFile.name || `阿里云盘分享 (${shareId})`,
      downloadUrl: targetUrl,
      items: items.map((f) => ({ name: f.name, size: formatBytes(f.size) })),
    };
  }

  const dlJson = await aliyunPost(
    'https://api.aliyundrive.com/v2/file/get_share_link_download_url',
    { share_id: shareId, file_id: firstFile.file_id },
    {
      Authorization: `Bearer ${accessToken}`,
      'x-share-token': shareToken,
    }
  );
  if (!dlJson.download_url) {
    throw new Error('未获取到阿里云盘下载直链');
  }

  return {
    platform: 'aliyun',
    platformName: '阿里云盘',
    type: 'file',
    title: firstFile.name || '阿里云盘文件',
    size: formatBytes(firstFile.size),
    downloadUrl: dlJson.download_url,
    headers: { Referer: 'https://www.alipan.com/' },
  };
}
