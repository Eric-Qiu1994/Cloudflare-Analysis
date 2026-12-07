# Cloudflare-Analysis

基于 **Cloudflare Workers** 搭建的轻量级网盘与视频分享链接解析平台（灵感源自 [CYQawa/YunX](https://github.com/CYQawa/YunX)），零运行时依赖，支持 Web 界面与 REST API。

## 支持平台

| 平台 | 类型 | 说明 |
| --- | --- | --- |
| 蓝奏云 (`lanzou*.com`) | 网盘 | 支持公开分享直链解析与提取码自动识别 |
| 123 云盘 (`123pan.com` 等) | 网盘 | 支持公开单文件直链与目录列表解析 |
| 夸克网盘 (`pan.quark.cn`) | 网盘 | 需配置 `QUARK_COOKIE` 环境变量（支持单文件直链与目录列表） |
| 阿里云盘 (`alipan.com` / `aliyundrive.com`) | 网盘 | 需配置 `ALIYUN_REFRESH_TOKEN` 环境变量（支持单文件直链与目录列表） |
| 哔哩哔哩 (`bilibili.com`, `b23.tv`) | 视频 | 支持短链还原与公开 MP4 播放直链解析 |
| 抖音 (`douyin.com`, `v.douyin.com`) | 视频 | 支持短链还原与公开无水印视频链接提取 |
| 通用直链 / OpenGraph | 媒体 | 支持直链媒体及 `og:video` 页面解析 |

## 环境变量配置（夸克网盘 / 阿里云盘）

夸克网盘与阿里云盘需要账号凭证才能获取直链，请通过 **Cloudflare Secrets** 配置（切勿将个人凭证写入代码仓库）：

- `QUARK_COOKIE`：登录 [pan.quark.cn](https://pan.quark.cn) 后，从浏览器开发者工具请求头中复制的完整 `Cookie`。
- `ALIYUN_REFRESH_TOKEN`：登录 [alipan.com](https://www.alipan.com) 后，从浏览器 `LocalStorage -> token -> refresh_token` 中获取。

**配置方式**：
- **Wrangler CLI**：
  ```bash
  npx wrangler secret put QUARK_COOKIE
  npx wrangler secret put ALIYUN_REFRESH_TOKEN
  ```
- **Cloudflare Dashboard**：进入 **Workers & Pages → cloudflare-analysis → Settings → Variables and Secrets → Add**，选择 **Secret** 类型添加对应变量并重新部署。

---

## 本地开发与测试

```bash
# 1. 安装开发依赖（Wrangler）
npm install

# 2. 运行单元测试（Node 20+ 原生支持）
npm test

# 3. 本地启动 Worker 调试（默认 http://localhost:8787）
npm run dev
```

> **Windows PowerShell 提示**：如果系统禁止运行 `npm.ps1` 脚本，请改用 `npm.cmd install`、`npm.cmd test`、`npm.cmd run dev` 或 `npx.cmd wrangler deploy`。

---

## 详细部署步骤（Cloudflare Workers）

### 方式一：本地 Wrangler CLI 一键部署

适合希望直接在本地命令行快速上线或更新 Worker 的场景。

1. **准备环境**
   - 安装 [Node.js](https://nodejs.org/)（建议 v20 及以上）。
   - 拥有一个已注册的 [Cloudflare](https://dash.cloudflare.com/) 账号。

2. **安装依赖**
   在项目根目录执行：
   ```bash
   npm install
   ```
   （Windows PowerShell 若受执行策略限制，使用 `npm.cmd install`）

3. **登录 Cloudflare 账号**
   ```bash
   npx wrangler login
   ```
   执行后会自动打开浏览器，点击 **Allow** 授权 Wrangler 访问你的 Cloudflare 账号；若在无浏览器环境，可使用 API Token（设置环境变量 `CLOUDFLARE_API_TOKEN`）。

4. **检查项目配置（可选）**
   查看根目录 [wrangler.toml](wrangler.toml)：
   ```toml
   name = "cloudflare-analysis"
   main = "src/index.js"
   compatibility_date = "2026-01-01"
   ```
   如需修改 Worker 服务名称（会决定默认的 `*.workers.dev` 子域名），可修改 `name` 字段。

5. **一键部署上线**
   ```bash
   npm run deploy
   ```
   （等同于 `npx wrangler deploy`；Windows PowerShell 可用 `npm.cmd run deploy`）

6. **访问与绑定自定义域名（可选）**
   - 部署完成后，终端会输出访问地址，例如：`https://cloudflare-analysis.<你的子域>.workers.dev`。
   - 如需绑定自己的域名：进入 **Cloudflare Dashboard → Workers & Pages → cloudflare-analysis → Settings → Domains & Routes → Add**，添加自定义域名即可自动配置 DNS 与 HTTPS 证书。

---

### 方式二：通过 GitHub + Cloudflare Dashboard 自动部署

适合将代码托管在 GitHub，实现“推送代码即自动构建部署”的 CI/CD 工作流，无需本地安装 Wrangler。

1. **将项目推送到 GitHub 仓库**
   在项目根目录初始化并推送到你的 GitHub 仓库（如 `https://github.com/<你的用户名>/Cloudflare-Analysis`）：
   ```bash
   git init
   git add .
   git commit -m "init: Cloudflare-Analysis"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/Cloudflare-Analysis.git
   git push -u origin main
   ```

2. **在 Cloudflare Dashboard 创建 Worker 并连接 GitHub**
   1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
   2. 在左侧菜单选择 **Workers & Pages**（或 **Compute (Workers) → Workers & Pages**）。
   3. 点击右上角 **Create**（创建）→ 切换到 **Import a repository**（或 **Connect to Git**）。
   4. 如果是首次连接，点击 **Connect GitHub**，按页面指引授权 Cloudflare 访问你的 GitHub 账号及对应仓库。
   5. 在仓库列表中选择 `Cloudflare-Analysis`，点击 **Begin setup**。

3. **配置构建与部署参数**
   在设置页面填写以下信息（本项目为零构建依赖的纯 JS Worker，无需复杂打包）：
   - **Project name**：`cloudflare-analysis`（或自定义名称）
   - **Production branch**：`main`
   - **Build command**（构建命令）：留空（或填 `npm test`，仅在部署前跑测试）
   - **Deploy command**（部署命令）：`npx wrangler deploy`（若界面默认已填 `npx wrangler deploy`，保持默认即可）
   - **Root directory**（根目录）：留空（默认仓库根目录，内含 `wrangler.toml`）

4. **开始部署并验证**
   1. 点击 **Save and Deploy**，Cloudflare 会自动拉取代码并执行 `npx wrangler deploy`。
   2. 等待几十秒构建完成后，页面会显示部署成功及默认的 `https://cloudflare-analysis.<你的子域>.workers.dev` 访问链接。
   3. 以后每次向 GitHub `main` 分支 `git push`，Cloudflare 都会自动触发重新部署；提交 PR 时也会自动生成预览链接。

5. **绑定自定义域名（可选）**
   在 Worker 详情页进入 **Settings → Domains & Routes → Add → Custom Domain**，输入托管在 Cloudflare 的域名即可完成绑定。

## API 接口

- `GET /`：Web 解析界面（支持粘贴完整分享口令自动提取链接与提取码）
- `GET /api/platforms`：获取支持平台列表
- `POST /api/parse`：解析分享链接
  ```json
  { "input": "https://wwx.lanzoux.com/i12345 提取码: abcd" }
  ```
- `GET /api/parse?url=...&pwd=...`：GET 方式解析
- `GET /api/proxy?url=...&download=1&filename=...`：带 `Range` 分片转发与 SSRF 防护的安全流式代理
