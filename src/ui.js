export function renderHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Cloudflare-Analysis · 网盘 &amp; 视频解析</title>
  <style>
    :root {
      --bg: #0b1020;
      --card: #121a2f;
      --border: #243052;
      --text: #e8eefc;
      --muted: #93a3c7;
      --accent: #4f8cff;
      --accent-hover: #3b78eb;
      --ok: #22c55e;
      --err: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
      background: radial-gradient(circle at top, #172347 0%, var(--bg) 60%);
      color: var(--text);
      padding: 32px 16px;
    }
    .wrap { max-width: 760px; margin: 0 auto; }
    header { text-align: center; margin-bottom: 24px; }
    h1 { margin: 0 0 8px; font-size: 1.85rem; letter-spacing: -0.02em; }
    .sub { color: var(--muted); font-size: 0.95rem; margin: 0; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 20px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
      margin-bottom: 16px;
    }
    label { display: block; font-size: 0.85rem; color: var(--muted); margin-bottom: 6px; }
    textarea, input {
      width: 100%;
      background: #0c1326;
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
      font-size: 0.95rem;
      outline: none;
    }
    textarea:focus, input:focus { border-color: var(--accent); }
    textarea { min-height: 88px; resize: vertical; }
    .row { display: flex; gap: 10px; margin-top: 12px; align-items: center; }
    .row input { max-width: 180px; }
    button {
      background: var(--accent);
      color: #fff;
      border: none;
      border-radius: 10px;
      padding: 12px 20px;
      font-size: 0.95rem;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    button:hover { background: var(--accent-hover); }
    button:disabled { opacity: 0.6; cursor: wait; }
    button.ghost {
      background: transparent;
      border: 1px solid var(--border);
      color: var(--text);
      padding: 8px 14px;
      font-size: 0.85rem;
    }
    .tags { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    .tag {
      font-size: 0.78rem;
      color: var(--muted);
      background: #0c1326;
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 4px 10px;
    }
    .status { margin-top: 12px; font-size: 0.9rem; }
    .status.err { color: var(--err); }
    .result { display: none; }
    .result.show { display: block; }
    .meta { display: flex; gap: 14px; align-items: flex-start; }
    .cover { width: 120px; height: 76px; object-fit: cover; border-radius: 8px; background: #0c1326; flex-shrink: 0; }
    .title { font-size: 1.05rem; font-weight: 600; margin: 0 0 6px; word-break: break-all; }
    .info { color: var(--muted); font-size: 0.85rem; margin: 0 0 12px; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; }
    .btn-link {
      display: inline-block;
      text-decoration: none;
      background: var(--accent);
      color: #fff;
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 0.85rem;
      font-weight: 600;
    }
    .btn-link.secondary { background: #1c2745; }
    video { width: 100%; max-height: 360px; margin-top: 14px; border-radius: 10px; background: #000; }
    .items { margin-top: 12px; padding-left: 18px; color: var(--muted); font-size: 0.88rem; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>Cloudflare-Analysis</h1>
      <p class="sub">基于 Cloudflare Workers 的网盘 &amp; 视频分享链接解析平台</p>
    </header>

    <div class="card">
      <label for="input">粘贴分享链接或完整分享口令（自动识别链接与提取码）</label>
      <textarea id="input" placeholder="例如：https://wwx.lanzoux.com/i12345 提取码: abcd&#10;或：https://www.bilibili.com/video/BV1xx411c7mD"></textarea>
      <div class="row">
        <input id="pwd" type="text" placeholder="提取码（可选）" />
        <button id="submit">立即解析</button>
      </div>
      <div class="tags">
        <span class="tag">蓝奏云</span>
        <span class="tag">123 云盘</span>
        <span class="tag">夸克网盘</span>
        <span class="tag">阿里云盘</span>
        <span class="tag">哔哩哔哩</span>
        <span class="tag">抖音</span>
        <span class="tag">通用直链 / OpenGraph</span>
      </div>
      <div id="status" class="status"></div>
    </div>

    <div id="result" class="card result">
      <div class="meta">
        <img id="cover" class="cover" alt="" style="display:none" />
        <div style="flex:1;min-width:0;">
          <p id="title" class="title"></p>
          <p id="info" class="info"></p>
          <div class="actions">
            <a id="directBtn" class="btn-link" target="_blank" rel="noopener noreferrer">直接打开 / 下载</a>
            <a id="proxyBtn" class="btn-link secondary" target="_blank" rel="noopener noreferrer">中转下载</a>
            <button id="copyBtn" class="ghost" type="button">复制直链</button>
          </div>
        </div>
      </div>
      <ul id="items" class="items" style="display:none"></ul>
      <video id="player" controls playsinline style="display:none"></video>
    </div>
  </div>

  <script>
    const $ = (id) => document.getElementById(id);
    let currentUrl = '';

    $('submit').addEventListener('click', async () => {
      const input = $('input').value.trim();
      const pwd = $('pwd').value.trim();
      if (!input) {
        $('status').textContent = '请先输入分享链接或文本';
        $('status').className = 'status err';
        return;
      }

      $('submit').disabled = true;
      $('status').textContent = '正在解析...';
      $('status').className = 'status';
      $('result').classList.remove('show');

      try {
        const res = await fetch('/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input, pwd }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || '解析失败');
        }

        const d = json.data;
        currentUrl = d.downloadUrl;
        $('title').textContent = d.title || '解析成功';
        $('info').textContent = [d.platformName, d.author, d.size].filter(Boolean).join(' · ');

        if (d.cover) {
          $('cover').src = d.cover;
          $('cover').style.display = 'block';
        } else {
          $('cover').style.display = 'none';
        }

        $('directBtn').href = d.downloadUrl;
        const proxyParams = new URLSearchParams({
          url: d.downloadUrl,
          download: '1',
          filename: d.title || 'download',
        });
        if (d.headers && d.headers.Referer) {
          proxyParams.set('referer', d.headers.Referer);
        }
        const proxyUrl = '/api/proxy?' + proxyParams.toString();
        $('proxyBtn').href = proxyUrl;

        const itemsEl = $('items');
        if (Array.isArray(d.items) && d.items.length) {
          itemsEl.innerHTML = d.items
            .map((it) => '<li>' + [it.name, it.size].filter(Boolean).join(' - ') + '</li>')
            .join('');
          itemsEl.style.display = 'block';
        } else {
          itemsEl.style.display = 'none';
        }

        const player = $('player');
        if (d.type === 'video' && d.downloadUrl) {
          const playParams = new URLSearchParams({ url: d.downloadUrl });
          if (d.headers && d.headers.Referer) playParams.set('referer', d.headers.Referer);
          player.src = '/api/proxy?' + playParams.toString();
          player.style.display = 'block';
        } else {
          player.removeAttribute('src');
          player.style.display = 'none';
        }

        $('status').textContent = '';
        $('result').classList.add('show');
      } catch (err) {
        $('status').textContent = err.message || '请求失败';
        $('status').className = 'status err';
      } finally {
        $('submit').disabled = false;
      }
    });

    $('copyBtn').addEventListener('click', async () => {
      if (!currentUrl) return;
      await navigator.clipboard.writeText(currentUrl);
      $('copyBtn').textContent = '已复制';
      setTimeout(() => { $('copyBtn').textContent = '复制直链'; }, 1500);
    });
  </script>
</body>
</html>`;
}
