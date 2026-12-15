# 吃了没 · What-to-eat

一个面向个人使用的私密饮食记录与“今天吃什么”转盘 App。

**吃了没**帮助你记录吃过的店铺和菜品，保存评价、分类、位置文字、备注与照片；当你不知道吃什么时，可以从自定义转盘中随机选出一个选项。第一版默认只有自己的账号可以访问数据，不提供公开动态或社交功能。

> This is a private, personal food diary and decision-wheel app.
> It records shops, dishes, ratings, categories, text locations, notes, and photos, and helps choose what to eat with customizable wheels. The first version is private by default and does not include a public social feed.

## 当前版本 · Current scope

### 已实现 · Implemented

- 邮箱密码登录；首次部署时只允许初始化一个个人账号
- 饮食记录：菜名、店铺、分类、好评/一般/差评、位置文字、备注和用餐日期
- 每条记录最多 5 张图片；客户端压缩后上传到私有 Cloudflare R2
- 图片只能通过已登录的 Worker 接口读取、删除，R2 不使用公开图片 URL
- 预置分类：米饭/快餐、火锅、烤肉、粉面、奶茶/饮品、小吃、早餐、夜宵、西餐、日料/韩餐、甜品、其他
- 自定义分类的增删
- 自定义“吃什么”转盘、转盘选项的增删和权重
- Android 与 iPhone 的 Flutter 工程骨架

- Email/password sign-in; the first deployment can initialize one personal account
- Food records with dish, shop, category, rating, text location, notes, and date
- Up to five photos per record; images are compressed on the client before upload
- Private R2 images are served only through authenticated Worker endpoints
- Built-in food categories plus custom categories
- Custom decision wheels with add/remove items and item weights
- Flutter project structure for Android and iOS

### 暂不包含 · Not included yet

- 地图和定位 API
- 外卖平台订单自动导入
- OCR 识别订单截图
- 多用户共享、评论和公开主页
- App 内数据导出和云端备份界面
- 相机拍照（当前版本从系统相册选择图片）

## 技术架构 · Architecture

```text
Flutter App (Android / iOS)
          │ HTTPS
          ▼
Cloudflare Workers  ── authentication, authorization, API, image access
       ┌──┴──┐
       ▼     ▼
Cloudflare D1       Cloudflare R2
text data           private photos
```

- **Flutter**：跨平台客户端、表单、转盘、图片压缩和安全会话存储
- **Cloudflare Workers**：后端 API、登录、权限检查、密码派生、图片上传和读取
- **Cloudflare D1**：用户、会话、分类、饮食记录、图片元数据和转盘数据
- **Cloudflare R2**：私有图片对象存储
- **Cloudflare DNS/Pages**：可用于绑定域名、部署隐私政策或后续网页管理页面

## 项目目录 · Repository layout

```text
.
├── app/                    # Flutter Android/iOS application
│   ├── lib/main.dart       # Current app entry and screens
│   ├── android/            # Android native project
│   ├── ios/                # iOS native project
│   ├── pubspec.yaml        # Flutter dependencies
│   └── test/               # Flutter widget tests
├── cloudflare/             # Cloudflare backend
│   ├── src/index.ts        # Workers API
│   ├── migrations/         # D1 schema migrations
│   ├── wrangler.toml       # D1/R2 bindings and deployment config
│   └── package.json        # Wrangler/TypeScript scripts
└── README.md
```

## 本地开发 · Local development

### 1. Cloudflare Worker

需要 Node.js 22.19 或更高版本。先安装 Wrangler 依赖：

```bash
cd cloudflare
npm install
npm run typecheck
```

Cloudflare 线上资源已创建：D1 `foodnote-db`、私有 R2 Bucket `foodnote-private-photos`。D1 表结构已通过控制台初始化，`wrangler.toml` 已绑定这两个资源。

Worker 已绑定自定义域名：`https://eat.211508.xyz`。Android/iOS 客户端构建时优先使用这个地址；`workers.dev` 地址仍可用于管理和回退测试。

首次部署前，先登录 Cloudflare：

```bash
npx wrangler login
```

然后在 `cloudflare/` 目录执行：

```bash
npx wrangler d1 migrations apply foodnote-db --remote
npx wrangler secret put BOOTSTRAP_SECRET
npx wrangler deploy
```

`BOOTSTRAP_SECRET` 只用于第一次初始化账号。部署后可调用：

运行仓库中的交互脚本。它会隐藏密钥和新密码输入，并避免把密码写入命令历史：

```bash
python3 scripts/bootstrap_account.py
```

默认 Worker 地址已经预填。该接口只在数据库中没有用户时有效。请使用新的强密码，不要复用曾发在聊天中的密码。初始化完成后可以删除 Secret：

```bash
npx wrangler secret delete BOOTSTRAP_SECRET
```

本地 Worker 可以使用：

```bash
printf 'BOOTSTRAP_SECRET=local-only-secret\n' > .dev.vars
npx wrangler d1 migrations apply foodnote-db --local
npx wrangler dev --local
```

不要提交 `.dev.vars`、Cloudflare API Token、生产密码或任何登录 Token。

### 2. Flutter App

推荐使用 GitHub Actions 构建 Android APK，这样本机不用安装 Flutter SDK 或 Android 模拟器：

1. 打开仓库的 **Actions → Build Android APK → Run workflow**。
2. 输入 `https://eat.211508.xyz`（也可以输入 `https://foodnote-api.1454097327.workers.dev` 作为回退地址）。
3. 等待任务完成后，在运行结果的 Artifacts 区域下载 `what-to-eat-android-debug` 并解压。
4. 将 `app-debug.apk` 传到 Android 手机安装。首次安装时，Android 会询问是否允许安装此来源的应用。

此工作流构建的是用于个人安装测试的 debug APK。之后若要发布到应用商店，需要配置正式签名和商店发布流程。

如本机已经安装 Flutter SDK，也可以：

```bash
cd app
flutter pub get
flutter test
flutter analyze
flutter run --dart-define=API_BASE_URL=https://<worker-url>
```

当前客户端会把会话 Token 写入系统安全存储。图片从系统相册选择，上传前压缩为 JPEG。Android 和 iOS 的发布还需要各自的签名、应用图标、包名和商店账号配置。

## 磁盘空间说明 · Disk usage

Flutter SDK、Android SDK、iOS Simulator 和构建缓存不属于本仓库，也不会被提交到 Git。它们可能占用较多磁盘空间：

- Flutter SDK 通常约 1–2GB
- Android SDK 和模拟器镜像可能额外占用数 GB
- Flutter 项目的 `.dart_tool/`、`build/` 和插件缓存属于临时文件，已加入 `.gitignore`
- 本地开发后可以删除项目内的 `.dart_tool/` 和 `build/`，之后运行 `flutter pub get` 会重新生成
- 不需要模拟器时，可以只连接实体 Android/iPhone 设备测试
- 生成工程后，如果磁盘紧张，可以删除本地 Flutter SDK；仓库中的源码不会受影响，之后重新安装 SDK 即可

The Flutter SDK, Android SDK, iOS Simulator images, and build caches are local development tools. They are not part of this repository and are excluded from Git. They can be removed or cleaned when disk space is limited.

## 数据与隐私 · Data and privacy

- D1 中的每条业务数据都绑定 `user_id`
- R2 Bucket 保持私有，图片对象 key 不直接暴露给客户端
- Worker 只接受有效会话 Token 的读写请求
- 密码使用 PBKDF2-SHA256 派生后保存，数据库只保存会话 Token 的 SHA-256 摘要
- 当前 Worker 的 CORS 为兼容移动端暂时开放；绑定正式域名后应收窄到自己的客户端来源
- 目前没有 App 内导出功能，重要数据应定期通过数据库备份或后续导出功能保存

## API 概览 · API overview

```text
POST   /auth/bootstrap
POST   /auth/login
POST   /auth/logout
GET    /categories
POST   /categories
DELETE /categories/:id
GET    /records
POST   /records
PATCH  /records/:id
DELETE /records/:id
POST   /records/:id/images
GET    /images/:id
DELETE /images/:id
GET    /wheels
POST   /wheels
DELETE /wheels/:id
POST   /wheels/:id/items
DELETE /wheel-items/:id
```

## 验证 · Validation

当前本地验证包括：

- D1 migration applied successfully in a local Wrangler database
- Worker TypeScript typecheck passes
- Local API smoke test passes for bootstrap, categories, records, wheels, and duplicate-bootstrap protection
- Flutter widget test passes
- Flutter analyzer reports no code errors; only SDK deprecation notices for the current Material API

## License

This project is currently for personal use. Add a license before distributing it publicly.

## 手机调试排查 · Mobile troubleshooting

如果登录按钮长时间显示“正在登录”，请安装最新 APK 后先点击登录页的“测试服务器连接”。新版本会在 20 秒后停止请求，并显示具体原因。也可以在手机浏览器打开：

```text
https://eat.211508.xyz/health
```

如果浏览器能显示 `{"ok":true,"app":"Foodnote"}`，但 App 仍无法连接，请确认安装的是最新 GitHub Actions 构建的 APK，并卸载旧 APK 后重新安装。当前客户端会显示 HTTP 状态、超时和网络错误，不会再无限等待。
