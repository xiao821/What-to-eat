# 吃了没 · What-to-eat

一个只给自己使用的私密饮食记录和“今天吃什么”小应用。客户端使用 **uni-app + Vue 3**，可以在 HBuilderX 里直接运行到浏览器或连接 Android/iPhone 真机调试；后端使用 Cloudflare Workers、D1 和私有 R2。

> 这次客户端从 Flutter 切换到了 uni-app。手机不能访问旧 `workers.dev` 域名的问题也已通过自定义域名解决，客户端固定连接 `https://eat.211508.xyz`。

## 当前功能

- 邮箱密码登录、会话保存在本机
- 饮食记录列表，支持下拉刷新、删除记录
- 添加菜名、店铺、分类、价格、好评/一般/踩雷、日期、位置和备注
- 选择并上传饮食照片到私有 R2
- 自定义分类
- “今天吃什么”转盘，可新增和删除选项
- 连接错误和服务状态诊断，不会无限停在登录状态
- Android/iOS 名称为“吃了没”

## 项目结构

```text
.
├── uniapp/                  # 新客户端，HBuilderX 可直接导入
│   ├── src/pages/           # 登录、记录、添加记录、转盘、分类
│   ├── src/lib/api.js       # API、登录会话、图片上传
│   ├── src/pages.json
│   └── src/manifest.json
├── cloudflare/              # Workers 后端
│   ├── src/index.ts
│   ├── migrations/
│   └── wrangler.toml
├── scripts/                 # 个人账号初始化脚本
└── .github/workflows/       # H5 构建检查
```

## 数据现状

线上 D1 中已有你的私密账号和一条「酸汤面」记录，记录没有丢。旧 Flutter APK 使用 `workers.dev` 域名，手机网络无法连这个地址时，列表就取不到数据。当前 API 使用自定义域名 `https://eat.211508.xyz`；在新版客户端可以通过“测试服务器连接”确认手机是否连通。

饮食记录的价格字段以分存储在 `food_records.price_cents`。API 已支持此字段，uni-app 新建记录页会将人民币价格转换为分后保存并显示。

## 用 HBuilderX 调试

1. 安装 HBuilderX（App 开发版）和 Node.js 22 LTS。
2. 在 HBuilderX 选择 **文件 → 导入 → 从本地目录导入**，选择仓库里的 `uniapp/` 文件夹。
3. 第一次使用 npm CLI 时，在 `uniapp/` 目录运行 `npm install`。
4. 在 HBuilderX 选择 **运行 → 运行到浏览器 → Chrome**，可用浏览器 DevTools 查看网络请求、console 和 Vue 页面。
5. Android 真机连接电脑并开启 USB 调试后，选择 **运行 → 运行到手机或模拟器**。iPhone 可用 HBuilderX 连接 Mac/Xcode 真机调试。
6. 也可在终端运行 `npm run dev:h5` 做 H5 预览；GitHub Actions 会在客户端改动后构建一个 H5 预览包。

建议优先用浏览器 DevTools 检查 Network 面板：登录接口是 `POST /auth/login`，饮食列表是 `GET /records?limit=200`，添加接口是 `POST /records`。手机真机可以点登录页的“测试服务器连接”，或直接用手机浏览器打开 [API 健康检查](https://eat.211508.xyz/health)。

> Android APK 可在 HBuilderX 中通过发行/云打包生成。APK 安装后显示“吃了没”；开发调试可直接运行到手机，不需要每次都重新打包。发布到应用商店前还需要配置包名、证书和正式签名。

## Cloudflare 后端

线上资源已经创建并部署：

- Worker：`foodnote-api`
- 自定义 API：`https://eat.211508.xyz`
- D1：`foodnote-db`
- 私有图片桶：`foodnote-private-photos`

健康检查：`GET https://eat.211508.xyz/health`，成功时返回 `{"ok":true,"app":"吃了没"}`。

Worker 本地类型检查与部署：

```bash
cd cloudflare
npm install
npm run typecheck
npx wrangler deploy
```

Cloudflare Worker 账号创建是一次性的，`BOOTSTRAP_SECRET` 已用于初始化当前个人账号；不要把账号密码或 Secret 提交到代码或聊天中。

## 本地数据/隐私

数据库业务行按登录用户隔离。R2 Bucket 保持私有，图片通过带会话鉴权的 Worker API 读取；客户端不会获得公开 R2 链接。手机端只有 App 本地存会话 token，不保存账号密码。

## API 概览

```text
POST   /auth/login
POST   /auth/logout
GET    /health
GET/POST/DELETE       /categories
GET/POST/PATCH/DELETE /records
POST   /records/:id/images
GET/DELETE            /images/:id
GET/POST/DELETE       /wheels
POST                  /wheels/:id/items
DELETE                /wheel-items/:id
```
