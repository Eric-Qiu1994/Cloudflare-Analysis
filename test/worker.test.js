import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../src/index.js';
import { extractShareInput } from '../src/utils/extract.js';
import { isSafePublicUrl } from '../src/utils/http.js';

function withMockFetch(handler, fn) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    return handler(url, init);
  };
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      globalThis.fetch = originalFetch;
    });
}

test('extractShareInput extracts URL and password from share text', () => {
  const res1 = extractShareInput('分享给你 链接: https://wwx.lanzoux.com/i999abc 提取码: ab12 快来下载');
  assert.equal(res1.url, 'https://wwx.lanzoux.com/i999abc');
  assert.equal(res1.pwd, 'ab12');

  const res2 = extractShareInput('https://www.123pan.com/s/testKey?pwd=xyz9');
  assert.equal(res2.url, 'https://www.123pan.com/s/testKey?pwd=xyz9');
  assert.equal(res2.pwd, 'xyz9');

  const res3 = extractShareInput('没有链接的文本');
  assert.equal(res3.url, null);
});

test('isSafePublicUrl blocks SSRF targets and allows public HTTP(S)', () => {
  assert.equal(isSafePublicUrl('https://example.com/file.mp4'), true);
  assert.equal(isSafePublicUrl('http://127.0.0.1:8080/admin'), false);
  assert.equal(isSafePublicUrl('http://localhost/test'), false);
  assert.equal(isSafePublicUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafePublicUrl('http://10.0.0.1/secret'), false);
  assert.equal(isSafePublicUrl('http://192.168.1.1/'), false);
  assert.equal(isSafePublicUrl('http://[::1]/'), false);
  assert.equal(isSafePublicUrl('file:///etc/passwd'), false);
});

test('Worker serves UI, platforms list, and rejects unsafe proxy URLs', async () => {
  const home = await worker.fetch(new Request('https://worker.local/'));
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Cloudflare-Analysis/);

  const platforms = await worker.fetch(new Request('https://worker.local/api/platforms'));
  assert.equal(platforms.status, 200);
  const pJson = await platforms.json();
  assert.equal(pJson.ok, true);
  assert.ok(pJson.platforms.length >= 4);

  const blockedProxy = await worker.fetch(
    new Request('https://worker.local/api/proxy?url=http://127.0.0.1/secret')
  );
  assert.equal(blockedProxy.status, 400);
});

test('POST /api/parse parses Lanzou share with password', async () => {
  await withMockFetch(
    async (url) => {
      if (url.includes('lanzoux.com/i123')) {
        return new Response(
          `<html><title>app-release.apk - 蓝奏云</title>
           <script>var skdklds = 'sign_token_123'; /* 输入密码 */ url:'/ajaxm.php', 'action':'downprocess'</script></html>`,
          { status: 200 }
        );
      }
      if (url.includes('/ajaxm.php')) {
        return new Response(
          JSON.stringify({ zt: 1, dom: 'https://vip.d0.baidupan.com', url: 'dl/app.apk', inf: 'app-release.apk' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
    async () => {
      const res = await worker.fetch(
        new Request('https://worker.local/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: 'https://wwx.lanzoux.com/i123 提取码: 8888' }),
        })
      );
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.ok, true);
      assert.equal(json.data.platform, 'lanzou');
      assert.equal(json.data.downloadUrl, 'https://vip.d0.baidupan.com/file/dl/app.apk');
    }
  );
});

test('POST /api/parse parses 123Pan single file share', async () => {
  await withMockFetch(
    async (url) => {
      if (url.includes('/b/api/share/get')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: {
              InfoList: [{ Type: 0, FileId: 42, FileName: 'demo.zip', Size: 2048, S3KeyFlag: 's3', Etag: 'abc' }],
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/b/api/share/download/info')) {
        return new Response(
          JSON.stringify({ code: 0, data: { DownloadURL: 'https://cdn.123pan.com/demo.zip' } }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
    async () => {
      const res = await worker.fetch(
        new Request('https://worker.local/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: 'https://www.123pan.com/s/testKey' }),
        })
      );
      const json = await res.json();
      assert.equal(json.ok, true);
      assert.equal(json.data.platform, '123pan');
      assert.equal(json.data.title, 'demo.zip');
      assert.equal(json.data.size, '2.00 KB');
      assert.equal(json.data.downloadUrl, 'https://cdn.123pan.com/demo.zip');
    }
  );
});

test('POST /api/parse parses Bilibili and Douyin video links', async () => {
  await withMockFetch(
    async (url) => {
      if (url.includes('api.bilibili.com/x/web-interface/view')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: { bvid: 'BV1xx411c7mD', cid: 1001, title: 'B站测试视频', pic: 'https://i0.hdslb.com/cover.jpg', owner: { name: 'UP主' } },
          })
        );
      }
      if (url.includes('api.bilibili.com/x/player/playurl')) {
        return new Response(
          JSON.stringify({ code: 0, data: { durl: [{ url: 'https://upos.bilivideo.com/test.mp4' }] } })
        );
      }
      if (url.includes('iesdouyin.com/share/video/7123456')) {
        const routerData = {
          loaderData: {
            'video_(id)/page': {
              videoInfoRes: {
                item_list: [
                  {
                    desc: '抖音测试视频',
                    author: { nickname: '作者A' },
                    video: {
                      play_addr: { url_list: ['https://aweme.snssdk.com/aweme/v1/playwm/?video_id=123'] },
                      cover: { url_list: ['https://p3.douyinpic.com/cover.jpg'] },
                    },
                  },
                ],
              },
            },
          },
        };
        return new Response(`<script>window._ROUTER_DATA = ${JSON.stringify(routerData)}</script>`);
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
    async () => {
      const biliRes = await worker.fetch(
        new Request('https://worker.local/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: 'https://www.bilibili.com/video/BV1xx411c7mD' }),
        })
      );
      const biliJson = await biliRes.json();
      assert.equal(biliJson.ok, true);
      assert.equal(biliJson.data.platform, 'bilibili');
      assert.equal(biliJson.data.downloadUrl, 'https://upos.bilivideo.com/test.mp4');

      const dyRes = await worker.fetch(
        new Request('https://worker.local/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: 'https://www.douyin.com/video/7123456' }),
        })
      );
      const dyJson = await dyRes.json();
      assert.equal(dyJson.ok, true);
      assert.equal(dyJson.data.platform, 'douyin');
      assert.equal(dyJson.data.downloadUrl, 'https://aweme.snssdk.com/aweme/v1/play/?video_id=123');
    }
  );
});

test('POST /api/parse parses Quark and Aliyun Drive shares with env secrets', async () => {
  const missingQuark = await worker.fetch(
    new Request('https://worker.local/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: 'https://pan.quark.cn/s/abc123' }),
    }),
    {}
  );
  assert.equal(missingQuark.status, 502);

  await withMockFetch(
    async (url) => {
      if (url.includes('/share/sharepage/token')) {
        return new Response(JSON.stringify({ code: 0, data: { stoken: 'stk_1' } }));
      }
      if (url.includes('/share/sharepage/detail')) {
        return new Response(
          JSON.stringify({
            code: 0,
            data: { list: [{ file: true, fid: 'f1', share_fid_token: 'ft1', file_name: 'quark.zip', size: 1024 }] },
          })
        );
      }
      if (url.includes('/share/sharepage/save')) {
        return new Response(JSON.stringify({ code: 0, data: { save_as: { save_as_top_fids: ['saved_1'] } } }));
      }
      if (url.includes('/file/download')) {
        return new Response(JSON.stringify({ code: 0, data: [{ download_url: 'https://dl-pc.quark.cn/quark.zip' }] }));
      }
      if (url.includes('/file/delete')) {
        return new Response(JSON.stringify({ code: 0 }));
      }
      if (url.includes('auth.aliyundrive.com/v2/account/token')) {
        return new Response(JSON.stringify({ access_token: 'ali_acc' }));
      }
      if (url.includes('/v2/share_link/get_share_token')) {
        return new Response(JSON.stringify({ share_token: 'ali_stk' }));
      }
      if (url.includes('/adrive/v2/file/list_by_share')) {
        return new Response(JSON.stringify({ items: [{ type: 'file', file_id: 'af1', name: 'ali.mp4', size: 4096 }] }));
      }
      if (url.includes('/v2/file/get_share_link_download_url')) {
        return new Response(JSON.stringify({ download_url: 'https://cn-beijing-data.aliyundrive.net/ali.mp4' }));
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
    async () => {
      const qRes = await worker.fetch(
        new Request('https://worker.local/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: 'https://pan.quark.cn/s/abc123' }),
        }),
        { QUARK_COOKIE: 'k=v' }
      );
      const qJson = await qRes.json();
      assert.equal(qJson.ok, true);
      assert.equal(qJson.data.platform, 'quark');
      assert.equal(qJson.data.downloadUrl, 'https://dl-pc.quark.cn/quark.zip');

      const aRes = await worker.fetch(
        new Request('https://worker.local/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: 'https://www.alipan.com/s/shareXYZ' }),
        }),
        { ALIYUN_REFRESH_TOKEN: 'rt_123' }
      );
      const aJson = await aRes.json();
      assert.equal(aJson.ok, true);
      assert.equal(aJson.data.platform, 'aliyun');
      assert.equal(aJson.data.downloadUrl, 'https://cn-beijing-data.aliyundrive.net/ali.mp4');
    }
  );
});
