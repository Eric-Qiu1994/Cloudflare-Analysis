import { formatBytes } from '../utils/extract.js';
import { fetchWithTimeout } from '../utils/http.js';

const PAN123_HOST_RE = /(?:^|\.)(?:123pan|123684|123865|123912|123pan\.cn)\.com$|(?:^|\.)123pan\.cn$/i;

export function matchPan123(url) {
  return PAN123_HOST_RE.test(url.hostname);
}

/**
 * Parse a public 123Pan share link using its public share info API.
 */
export async function parsePan123(targetUrl, pwd = '') {
  const parsed = new URL(targetUrl);
  const keyMatch = parsed.pathname.match(/\/s\/([a-zA-Z0-9_-]+)/);
  if (!keyMatch) {
    throw new Error('无效的 123 云盘分享链接');
  }
  const shareKey = keyMatch[1];
  const apiOrigin = 'https://www.123pan.com';

  const listUrl = new URL('/b/api/share/get', apiOrigin);
  listUrl.searchParams.set('limit', '100');
  listUrl.searchParams.set('next', '1');
  listUrl.searchParams.set('orderBy', 'file_id');
  listUrl.searchParams.set('orderDirection', 'desc');
  listUrl.searchParams.set('shareKey', shareKey);
  listUrl.searchParams.set('SharePwd', pwd || '');
  listUrl.searchParams.set('ParentFileId', '0');
  listUrl.searchParams.set('Page', '1');

  const listRes = await fetchWithTimeout(listUrl.toString(), {
    headers: { Referer: `${apiOrigin}/s/${shareKey}` },
  });
  const listJson = await listRes.json();

  if (listJson.code !== 0 || !listJson.data?.InfoList?.length) {
    throw new Error(listJson.message || '123 云盘分享解析失败（请检查链接或提取码）');
  }

  const firstFile = listJson.data.InfoList.find((item) => item.Type === 0) || listJson.data.InfoList[0];
  if (firstFile.Type === 1) {
    return {
      platform: '123pan',
      platformName: '123 云盘',
      type: 'folder',
      title: firstFile.FileName || `123云盘分享 (${shareKey})`,
      downloadUrl: parsed.toString(),
      items: listJson.data.InfoList.map((f) => ({
        name: f.FileName,
        size: formatBytes(f.Size),
      })),
    };
  }

  const dlRes = await fetchWithTimeout(`${apiOrigin}/b/api/share/download/info`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Referer: `${apiOrigin}/s/${shareKey}`,
    },
    body: JSON.stringify({
      ShareKey: shareKey,
      FileID: firstFile.FileId,
      S3KeyFlag: firstFile.S3KeyFlag,
      Size: firstFile.Size,
      Etag: firstFile.Etag,
    }),
  });
  const dlJson = await dlRes.json();
  if (dlJson.code !== 0 || !dlJson.data?.DownloadURL) {
    throw new Error(dlJson.message || '123 云盘直链获取失败');
  }

  return {
    platform: '123pan',
    platformName: '123 云盘',
    type: 'file',
    title: firstFile.FileName || '123云盘文件',
    size: formatBytes(firstFile.Size),
    downloadUrl: dlJson.data.DownloadURL,
  };
}
