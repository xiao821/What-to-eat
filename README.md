# 吃了没 · What-to-eat

一个个人使用、默认私密的饮食记录 App，也帮你决定“今天吃什么”。当前版本 **0.3.1**，客户端使用 **uni-app + Vue 3**，后端使用 **Cloudflare Workers + D1 + 私有 R2**。

A private food journal and meal decision app for personal use. Built with uni-app and Vue 3, backed by Cloudflare Workers, D1, and private R2 storage. Current version: **0.3.1**.

## 功能 · Features

| 功能                     | 目前支持                                                                   |
| ------------------------ | -------------------------------------------------------------------------- |
| 登录 / Sign-in           | 邮箱密码登录、退出登录、本机会话保存，请求超时及网络错误提示               |
| 饮食记录 / Food journal  | 新增、查看、编辑、删除；菜名、店铺、分类、价格、评价、日期、文字位置、备注 |
| 查找 / Search            | 搜索菜名、店铺、备注或位置；分类筛选；下拉刷新，当前最多读取最近 200 条    |
| 照片 / Photos            | 每条最多 5 张；JPEG、PNG、WebP，单张最大 5 MB；编辑时保留、添加或移除照片  |
| 图片预览 / Image preview | 点击列表照片直接打开图片查看器；点击记录文字打开详情，详情照片同样可预览   |
| 详情 / Record details    | 按店铺、日期、价格、评价、位置、备注、照片分区，底部固定“关闭 / 编辑记录”  |
| 分类 / Categories        | 新增、删除、修改名称，从 14 个统一风格食物图标中选择并同步保存             |
| 转盘 / Meal wheel        | 新建转盘、新增/删除选项、随机选择、按权重分配扇区，顶部指针指向结果        |
| 页面布局 / Layout        | 主页面固定标题和底部操作，中间内容独立滚动；分类和详情弹层也可独立滚动     |

价格以人民币元输入，最多两位小数，在 D1 中以整数分保存；空白表示未记价格，0 元是有效金额。编辑价格或备注时，未改变日期就会保留原始用餐时间。删除分类不会删除饮食记录，记录会变成未分类。

Records can be edited without recreating them or losing existing photos. Prices are stored as integer cents. Category icon choices persist across devices; older categories automatically use a name-based icon until you choose one.

## 界面与 App 图标 · UI and launcher icon

界面使用奶油白、暖黄色和本地食物 SVG 插画。导航图标、食物图标和转盘指针均随项目打包，不依赖远程图标字体，也不受手机 emoji 样式影响。登录页保留简洁的邮箱密码入口，没有连接测试按钮。

**手机桌面的 App 图标尚未定稿，也未配置正式的多尺寸启动图标。** 登录页的饭碗插画是界面素材，不代表已经确定了桌面图标。后续确定图标后，在 HBuilderX 的 `manifest.json → App 图标配置` 中生成 Android/iOS 所需尺寸。

The launcher icon is **not finalized**. The in-app food mascot is UI artwork. A production launcher icon and native signing configuration are still required before release.

## 项目结构 · Project structure

```text
.
├── uniapp/                       # uni-app Vue 3 客户端，导入此目录
│   ├── src/pages/                # 登录、记录、记录编辑、分类、转盘、我的
│   ├── src/components/           # 导航、图标、记录详情弹层
│   ├── src/lib/                  # API、会话、金额/日期、转盘计算
│   ├── src/static/               # 本地图标及插画
│   ├── src/manifest.json         # App 名称、版本及原生打包配置
│   ├── scripts/                  # 生成 HBuilderX 独立 App 打包项目
│   └── tests/                    # 记录编辑、图标和转盘回归测试
├── cloudflare/
│   ├── src/index.ts              # Workers API
│   ├── migrations/               # D1 增量迁移
│   ├── tests/local_smoke.py       # 仅用于一次性本地数据库的 API 验证
│   └── wrangler.toml             # D1、R2、自定义域名绑定
├── scripts/bootstrap_account.py  # 首个个人账号的一次性初始化
├── hbuilder-app/                 # prepare:apk 生成的独立打包项目，不提交 Git
└── .github/workflows/            # H5 构建检查，不是 APK 打包流程
```

## 浏览器与真机调试 · Development

浏览器开发不需要安装 Flutter、Android SDK 或模拟器。推荐 Node.js **22.19.0 或更新的 LTS 版本**；后端 Wrangler 对 Node 有最低版本要求。

```bash
cd uniapp
npm ci
npm run dev:h5
```

打开终端显示的本地地址，在浏览器开发者工具中查看 Console 和 Network。客户端 API 地址在 `uniapp/src/lib/api.js`，当前为 `https://eat.211508.xyz`。本地 H5 默认连接现有线上后端，保存和删除会影响自己的真实记录。

Android/iOS 云打包需要 CLI 原生运行时 `@dcloudio/uni-app-plus`，其版本必须和 `@dcloudio/vite-plugin-uni` 一致。准备独立的 App 打包项目：

```bash
cd uniapp
npm ci
npm run prepare:apk
```

该命令先构建 `uniapp/dist/build/app/` 原生资源，再生成仓库根目录的 **`hbuilder-app/`**，同时复制 manifest 引用的桌面图标。资源构建本身不产生 APK。

在 HBuilderX 使用“文件 → 导入 → 从本地目录导入”，选择 **`hbuilder-app/`**。左侧必须出现与 `uniapp` 并列的顶层项目 `hbuilder-app`，不能只展开 `uniapp/dist/build/app`。在这个新项目中打开 `manifest.json`，再选择“发行 → 原生 App 云打包 → Android”。成功提交后日志应依次出现“压缩打包资源”“向云端发送打包请求”“已成功提交到云端”，然后通过“发行 → 查看云打包状态”等待 APK 下载链接。

**HBuilderX 5.39 直接从此 CLI 源项目执行云打包，目前会落到 H5 编译。** HBuilderX 日志显示它执行 `uni.js build`（没有平台参数；CLI 默认值是 `h5`），随后虽然输出“编译成功”，云打包资源生成却报 `manifest false` 和 `compilerPackageResource false`，没有提交云端任务。AppID 校验和 Android 包名不是这个故障的原因。项目依赖中的 App 原生运行时也不能让这条无平台参数的命令自动切到 App。

因此源代码仍在 `uniapp/src/` 正常开发，但 App 发行要先运行 `npm run prepare:apk` 生成独立的 `hbuilder-app/` 原生资源项目，再对 HBuilderX 中这个 App 项目执行“发行 → 原生 App 云打包”。此流程已成功提交云端并产出 APK。该处理让同一份源码继续作为唯一维护入口，同时给 HBuilderX 提供正确的 App 原生打包资源。

记录照片预览会先用会话鉴权下载成临时文件，再将本地文件路径交给 Android/iOS 系统图片预览器；页面缩略图继续使用私有 API。转盘页面按手机可视高度排列并禁用页面纵向滚动；较短屏幕会收小转盘并为顶部指针留出位置。转盘动画先挂载动画状态，再更新旋转角度，避免 App WebView 合并同一帧内的样式更新而跳过过渡。

若 manifest 引用 `unpackage/res/icons/`，先在源项目中通过 HBuilderX 生成图标；缺少引用文件时 `prepare:apk` 会报错，而不会提交缺图的安装包。仓库默认的 `__UNI__CHILEME` 需要在本机替换成自己账号下的正式 AppID。

HBuilderX 使用步骤：

1. 安装 HBuilderX（App 开发版），导入仓库内的 **`uniapp/` 目录**。
2. 首次使用先在该目录运行 `npm ci`。
3. 浏览器预览可使用上面的 `npm run dev:h5`；也可在 HBuilderX 中选择“运行 → 运行到浏览器”，按提示安装对应运行插件。
4. Android 真机开启 USB 调试并连接电脑，选择“运行 → 运行到手机或模拟器”。日常修改可直接调试，不用每次重新安装发行 APK。
5. iPhone 真机运行需要按 DCloud 当前要求准备 iOS 调试环境、基座及签名，具体取决于所选运行方式。

**APK 可通过 HBuilderX 的“发行 → 原生 App 云打包”生成，不需要 GitHub Actions。** iOS 打包和安装仍需 Apple 签名/描述文件。当前 `__UNI__CHILEME` 是占位 AppID，正式云打包前需要在 DCloud 申请并替换，同时完成包名、证书、签名和桌面图标配置。

For browser development, run `npm ci && npm run dev:h5` inside `uniapp/`. Use HBuilderX for device debugging and native cloud packaging. GitHub Actions builds an H5 artifact only; it is not required for APK packaging.

## Cloudflare 后端 · Backend

当前绑定：

- Worker：`foodnote-api`
- API 自定义域名：[eat.211508.xyz](https://eat.211508.xyz/health)
- D1：`foodnote-db`，保存账号、会话、记录、分类、转盘和图片元数据
- R2：`foodnote-private-photos`，保存私密照片原文件

更新后端时，先执行增量迁移，再部署 Worker：

```bash
cd cloudflare
npm ci
npm run typecheck
npx wrangler login
npx wrangler d1 migrations list foodnote-db --remote
npx wrangler d1 migrations apply foodnote-db --remote
npx wrangler deploy
```

已有账号无需再次初始化。`0002_category_icons.sql` 只给分类表增加可为空的 `icon_key` 字段，兼容现有记录和旧分类。自定义域名已写入 Wrangler 配置，后续部署会保留绑定。健康检查 `GET /health` 返回 `{"ok":true,"app":"吃了没"}`。

首次搭建新环境时，应先创建自己的 D1/R2、修改 Wrangler 绑定和域名、应用全部迁移，再设置 `BOOTSTRAP_SECRET` 并运行账号初始化脚本。密钥使用 `wrangler secret put BOOTSTRAP_SECRET` 输入，密码通过脚本的隐藏输入填写。已有个人环境不会开放自由注册。

Apply D1 migrations before deploying the Worker. Existing installations need the additive `0002_category_icons.sql` migration. Bootstrap is only for an empty, newly created personal environment.

## 数据与隐私 · Data and privacy

业务查询按登录用户隔离。R2 桶保持私有，图片通过带 Bearer 会话鉴权的 Worker API 读取；不会生成公开 R2 链接，也不会将 token 放入图片 URL。客户端在本机保存会话，不保存登录密码；服务器保存加盐的密码派生值。照片预览使用经过鉴权读取的数据。

当前按个人使用设计：位置使用文字填写，尚未接入地图；没有公开分享、自动外卖导入、完整统计报表或自动更新功能。免费额度取决于 Cloudflare 当前计划及实际使用量，可在 Cloudflare 控制台查看 D1、R2 和 Worker 用量。

All records are private and owner-scoped. Photos require authentication. Maps, public sharing, automatic delivery imports, detailed analytics, and automatic app updates are not implemented.

## API

除健康检查、登录和一次性初始化外，以下接口均需要 `Authorization: Bearer <session>`。

| Method             | Path                          | 用途                                   |
| ------------------ | ----------------------------- | -------------------------------------- |
| GET                | `/health`                     | 健康检查                               |
| POST               | `/auth/bootstrap`             | 空环境首个账号初始化，需额外初始化密钥 |
| POST               | `/auth/login`、`/auth/logout` | 登录 / 退出                            |
| GET、POST          | `/categories`                 | 读取 / 新增分类                        |
| PATCH、DELETE      | `/categories/:id`             | 修改名称和图标 / 删除分类              |
| GET、POST          | `/records`                    | 读取列表 / 新增记录                    |
| GET、PATCH、DELETE | `/records/:id`                | 读取详情 / 部分更新 / 删除记录         |
| POST               | `/records/:id/images`         | 上传照片                               |
| GET、DELETE        | `/images/:id`                 | 私密读取 / 删除照片                    |
| GET、POST          | `/wheels`                     | 读取 / 新建转盘                        |
| DELETE             | `/wheels/:id`                 | 删除转盘                               |
| POST               | `/wheels/:id/items`           | 新增转盘选项                           |
| DELETE             | `/wheel-items/:id`            | 删除转盘选项                           |

## 验证 · Validation

```bash
cd uniapp
npm test
npm run build:h5
cd ../cloudflare
npm run typecheck
```

自动测试覆盖编辑金额时保留原记录时间和其他字段、空价格与零元、分类图标选择、转盘权重和指针对齐。本地 API 集成验证覆盖分类图标写入/读取、记录部分更新与照片保留、字段校验及未登录访问拒绝。

本地 API 测试只使用一次性数据库：先用 `wrangler d1 migrations apply foodnote-db --local --persist-to <一次性目录>` 建表，再用相同 `--persist-to` 启动 `wrangler dev --local --port 8799 --var BOOTSTRAP_SECRET:local-disposable-test`，然后运行 `python3 tests/local_smoke.py`。脚本地址固定为 localhost，每次需使用全新的本地数据库。

本版完成 H5 生产构建及 320px / 390px 手机宽度检查，验证了记录编辑保存、图片直达预览、详情布局、分类固定按钮和图标保存。**Android/iOS 原生真机仍需在 HBuilderX 中验收。**

Unit tests, a disposable local Worker integration test, and H5 responsive checks are included. Native Android/iOS device validation remains necessary.
