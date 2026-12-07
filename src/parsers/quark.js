import { formatBytes } from '../utils/extract.js';
import { UA_DESKTOP, fetchWithTimeout } from '../utils/http.js';

const QUARK_HOST_RE = /(?:^|\.)pan\.quark\.cn$/i;
const QUARK_API = 'https://drive-pc.quark.cn/1/clouddrive';

export function matchQuark(url) {
  return QUARK_HOST_RE.test(url.hostname);
}

async function quarkFetch(path, cookie, options = {}) {
  const res = await fetchWithTimeout(`${QUARK_API}${path}`, {
    ...options,
    headers: {
      'User-Agent': UA_DESKTOP,
      Referer: 'https://pan.quark.cn/',
      Origin: 'https://pan.quark.cn',
      Cookie: cookie,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  const json = await res.json();
  if (!res.ok || (json.code !== undefined && json.code !== 0 && json.status !== 200)) {
    throw new Error(json.message || `夸克网盘接口异常 (HTTP ${res.status})`);
  }
  return json;
}

/**
 * Parse a Quark share link using a user-provided QUARK_COOKIE.
 */
export async function parseQuark(targetUrl, pwd = '', env = {}, options = {}) {
  const cookie = (options.cookie || env.QUARK_COOKIE || '').trim();
  if (!cookie) {
    throw new Error('夸克网盘解析需要配置 QUARK_COOKIE（请在 Cloudflare Secrets 中设置或通过请求传入）');
  }

  const parsed = new URL(targetUrl);
  const pwdId = parsed.pathname.match(/\/s\/([a-zA-Z0-9]+)/)?.[1];
  if (!pwdId) {
    throw new Error('无效的夸克网盘分享链接');
  }

  const tokenRes = await quarkFetch('/share/sharepage/token?pr=ucpro&fr=pc', cookie, {
    method: 'POST',
    body: JSON.stringify({ pwd_id: pwdId, passcode: pwd || '' }),
  });
  const stoken = tokenRes.data?.stoken;
  if (!stoken) {
    throw new Error('获取夸克分享 stoken 失败（请检查链接或提取码）');
  }

  const detailParams = new URLSearchParams({
    pr: 'ucpro',
    fr: 'pc',
    pwd_id: pwdId,
    stoken,
    pdir_fid: '0',
    _page: '1',
    _size: '50',
  });
  const detailRes = await quarkFetch(`/share/sharepage/detail?${detailParams}`, cookie);
  const list = detailRes.data?.list || [];
  if (!list.length) {
    throw new Error('夸克分享目录为空或已失效');
  }

  const targetFile = list.find((item) => item.file) || list[0];
  if (!targetFile.file) {
    return {
      platform: 'quark',
      platformName: '夸克网盘',
      type: 'folder',
      title: targetFile.file_name || `夸克分享 (${pwdId})`,
      downloadUrl: targetUrl,
      items: list.map((f) => ({ name: f.file_name, size: formatBytes(f.size) })),
    };
  }

  // Save to root temporarily to obtain an authenticated direct download URL
  const saveRes = await quarkFetch('/share/sharepage/save?pr=ucpro&fr=pc', cookie, {
    method: 'POST',
    body: JSON.stringify({
      fid_list: [targetFile.fid],
      fid_token_list: [targetFile.share_fid_token],
      to_pdir_fid: '0',
      pwd_id: pwdId,
      stoken,
    }),
  });

  let savedFid = saveRes.data?.save_as?.save_as_top_fids?.[0];
  const taskId = saveRes.data?.task_id;
  if (!savedFid && taskId) {
    const taskRes = await quarkFetch(`/task?pr=ucpro&fr=pc&task_id=${encodeURIComponent(taskId)}&retry_index=0`, cookie);
    savedFid = taskRes.data?.save_as?.save_as_top_fids?.[0];
  }
  if (!savedFid) {
    throw new Error('夸克转存临时文件失败（可能网盘空间不足或 Cookie 已过期）');
  }

  try {
    const dlRes = await quarkFetch('/file/download?pr=ucpro&fr=pc', cookie, {
      method: 'POST',
      body: JSON.stringify({ fids: [savedFid] }),
    });
    const downloadUrl = dlRes.data?.[0]?.download_url;
    if (!downloadUrl) {
      throw new Error('未获取到夸克文件下载直链');
    }

    return {
      platform: 'quark',
      platformName: '夸克网盘',
      type: 'file',
      title: targetFile.file_name || '夸克网盘文件',
      size: formatBytes(targetFile.size),
      downloadUrl,
      headers: { Referer: 'https://pan.quark.cn/' },
    };
  } finally {
    // Best-effort cleanup of the temporary saved file
    quarkFetch('/file/delete?pr=ucpro&fr=pc', cookie, {
      method: 'POST',
      body: JSON.stringify({ action_type: 2, filelist: [savedFid], exclude_fids: [] }),
    }).catch(() => {});
  }
}
