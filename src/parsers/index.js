import { matchAliyun, parseAliyun } from './aliyun.js';
import { matchBilibili, parseBilibili } from './bilibili.js';
import { matchDouyin, parseDouyin } from './douyin.js';
import { parseGeneric } from './generic.js';
import { matchLanzou, parseLanzou } from './lanzou.js';
import { matchPan123, parsePan123 } from './pan123.js';
import { matchQuark, parseQuark } from './quark.js';

export const PLATFORMS = [
  { id: 'lanzou', name: '蓝奏云', category: 'cloud', domains: ['lanzoux.com', 'lanzoui.com', 'lanzouv.com'] },
  { id: '123pan', name: '123 云盘', category: 'cloud', domains: ['123pan.com', '123684.com', '123865.com'] },
  { id: 'quark', name: '夸克网盘', category: 'cloud', domains: ['pan.quark.cn'], requiresSecret: 'QUARK_COOKIE' },
  { id: 'aliyun', name: '阿里云盘', category: 'cloud', domains: ['alipan.com', 'aliyundrive.com'], requiresSecret: 'ALIYUN_REFRESH_TOKEN' },
  { id: 'bilibili', name: '哔哩哔哩', category: 'video', domains: ['bilibili.com', 'b23.tv'] },
  { id: 'douyin', name: '抖音', category: 'video', domains: ['douyin.com', 'v.douyin.com'] },
  { id: 'generic', name: '通用直链 / OpenGraph', category: 'generic', domains: ['*'] },
];

export async function parseLink(targetUrl, pwd = '', env = {}, options = {}) {
  const url = new URL(targetUrl);

  if (matchLanzou(url)) return parseLanzou(targetUrl, pwd);
  if (matchPan123(url)) return parsePan123(targetUrl, pwd);
  if (matchQuark(url)) return parseQuark(targetUrl, pwd, env, options);
  if (matchAliyun(url)) return parseAliyun(targetUrl, pwd, env, options);
  if (matchBilibili(url)) return parseBilibili(targetUrl);
  if (matchDouyin(url)) return parseDouyin(targetUrl);

  return parseGeneric(targetUrl);
}
