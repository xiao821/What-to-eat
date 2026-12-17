# 吃了没 · What-to-eat

一个个人使用、默认私密的饮食记录 App，也帮你决定“今天吃什么”。当前版本 **0.3.7**，客户端使用 **uni-app + Vue 3**，后端使用 **Cloudflare Workers + D1 + 私有 R2**。

A private food journal and meal decision app for personal use. Built with uni-app and Vue 3, backed by Cloudflare Workers, D1, and private R2 storage. Current version: **0.3.7**.

## 功能 · Features

| 功能                     | 目前支持                                                                   |
| ------------------------ | -------------------------------------------------------------------------- |
| 登录 / Sign-in           | 邮箱密码登录、退出登录、本机会话保存，请求超时及网络错误提示               |
| 饮食记录 / Food journal  | 按一次用餐记录一道或多道菜；共享店铺、总花费、日期、照片、位置和备注；每道菜可记分类、评价和档口 |
| 查找 / Search            | 搜索菜名、店铺、备注或位置；分类筛选；下拉刷新，当前最多读取最近 200 条    |
| 照片 / Photos            | 每条最多 5 张；JPEG、PNG、WebP，单张最大 5 MB；编辑时保留、添加或移除照片  |
| 图片预览 / Image preview | 点击列表照片直接打开图片查看器；点击记录文字打开详情，详情照片同样可预览   |
| 详情 / Record details    | 按店铺、日期、价格、评价、位置、备注、照片分区，底部固定“关闭 / 编辑记录”  |
| 分类 / Categories        | 新增、删除、修改名称，从 14 个统一风格食物图标中选择并同步保存             |
| 转盘 / Meal wheel        | 新建转盘、新增/删除选项、随机选择、按权重分配扇区，顶部指针指向结果        |
| AI 推荐 / AI meal chat   | 按用户输入的口味和预算，结合转盘选项及近期记录评价推荐菜品；不会自动创建饮食记录 |
| 页面布局 / Layout        | 主页面固定标题和底部操作，中间内容独立滚动；分类和详情弹层也可独立滚动     |

价格以人民币元输入，最多两位小数，在 D1 中以整数分保存；空白表示未记价格，0 元是有效金额。编辑价格或备注时，未改变日期就会保留原始用餐时间。删除分类不会删除饮食记录，记录会变成未分类。

Records can be edited without recreating them or losing existing photos. Prices are stored as integer cents. Category icon choices persist across devices; older categories automatically use a name-based icon until you choose one.

## 客户端结构 · Project structure

**在 HBuilderX 里直接打开 `uniapp/`。** 这是 HBuilderX 默认模板创建的 Vue 3 项目，入口、页面清单和原生配置都在同一层。HBuilderX 使用内置编译器，直接运行和发行无需安装 npm 依赖。

```text
.
├── uniapp/                  # 唯一的客户端源码
│   ├── App.vue、main.js     # 全局样式与 Vue 3 入口
│   ├── index.html           # Web 入口
│   ├── manifest.json        # AppID、Vue 版本、发行配置
│   ├── pages.json           # 页面路由与全局导航样式
│   ├── pages/               # 登录、记录、新增与编辑、分类、转盘、我的
│   ├── components/          # 导航、图标、记录详情
│   ├── lib/                 # API、会话、记录和转盘逻辑
│   ├── static/              # 随客户端发布的界面素材
│   └── res/                 # 桌面图标原图和各尺寸 PNG
├── package.json             # 本地命令行和 GitHub Actions 使用的构建依赖
├── tests/                   # 客户端回归测试
├── cloudflare/              # Worker API、D1 迁移和本地集成测试
└── scripts/                 # CLI 构建入口、产物检查和账号初始化
```

## 运行与打包 · Development and packaging

### HBuilderX

1. 使用 HBuilderX App 开发版，选择“文件 → 导入 → 从本地目录导入”，选中仓库里的 `uniapp/`。如果工作区还保留旧版项目，先移除旧条目，保留磁盘文件。
2. 选择“运行 → 运行到浏览器”预览 H5，或连接手机，选择“运行 → 运行到手机或模拟器”调试。
3. 打开 `uniapp/manifest.json` 核对发行配置。当前桌面名称为“吃什么”，应用内标题为“吃了没”，版本为 `0.3.7`（37）。桌面图标原图在 `res/icon-source.jpg`，Android 和 iOS 各尺寸文件在 `res/icons/`。清理构建缓存时保留 `res/`。
4. 生成安装包时选择“发行 → 原生 App 云打包”。Android 更新已有安装时沿用原包名和签名证书，iOS 需要对应的 Bundle ID、证书和描述文件。签名文件和密码请留在仓库外。

本地导出的 App 资源位于 `uniapp/unpackage/resources/`，WGT 位于 `uniapp/unpackage/release/`。WGT 需要配套的原生运行环境，手机直接安装需要 APK 或 IPA。无需另建打包项目或导入编译目录。

### 命令行与持续集成

在**仓库根目录**使用 Node.js 22 LTS。若同时运行后端，建议使用 22.19.0 或更新的兼容 LTS 版本。

```bash
npm ci
npm run dev:h5
```

默认 API 地址在 `uniapp/lib/api.js`，指向 `https://eat.211508.xyz`。**默认预览连接线上服务，增删改会影响真实数据。**

`scripts/uni.cjs` 让 DCloud CLI 直接读取 `uniapp/`。Web 和 App 分别使用 `-p h5` 与 `-p app`。命令行产物写入仓库根目录的 `dist/build/h5/` 和 `dist/build/app/`。GitHub Actions 在客户端或构建配置变更后运行测试、构建这两个目标并保存 H5 预览包。

Open `uniapp/` in HBuilderX for device debugging and native packaging. Run npm commands from the repository root. Both workflows use the same Vue 3 source files.

## Cloudflare 后端 · Backend

当前绑定：

- Worker：`foodnote-api`
- API 自定义域名：[eat.211508.xyz](https://eat.211508.xyz/health)
- D1：`foodnote-db`，保存账号、会话、记录、分类、转盘和图片元数据
- R2：`foodnote-private-photos`，保存私密照片原文件
- AI 推荐通过 Worker 调用 DeepSeek 兼容接口；密钥只存为 Worker Secret，客户端不接触密钥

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

`0003_meal_dishes.sql` 将现有每条记录迁移为一道菜，并新增一次用餐下的多菜明细。部署新 Worker 前，先在 Cloudflare D1 上应用待执行的迁移。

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
| POST               | `/ai/recommend`                | 按对话条件、转盘选项和近期菜品评价生成推荐 |

本地调试 Worker 时，将 `cloudflare/.dev.vars.example` 复制为 `cloudflare/.dev.vars` 并填入 AI Key；该文件已加入 Git 忽略。线上使用 `npx wrangler secret put DEEPSEEK_API_KEY` 设置密钥，模型地址和名称使用 `wrangler.toml` 的变量。修改线上配置后重新部署 Worker，无需仅因模型配置变化而重打 App。

## 验证 · Validation

```bash
npm ci
npm test
npm run build:h5
npm run build:app
cd cloudflare
npm ci
npm run typecheck
```

自动测试覆盖编辑金额时保留原记录时间和其他字段、空价格与零元、分类图标选择、转盘权重和指针对齐。本地 API 集成验证覆盖分类图标写入/读取、记录部分更新与照片保留、字段校验及未登录访问拒绝。

本地 API 测试只使用一次性数据库：先用 `wrangler d1 migrations apply foodnote-db --local --persist-to <一次性目录>` 建表，再用相同 `--persist-to` 启动 `wrangler dev --local --port 8799 --var BOOTSTRAP_SECRET:local-disposable-test`，然后运行 `python3 tests/local_smoke.py`。脚本地址固定为 localhost，每次需使用全新的本地数据库。

`npm run build:app` 会检查 AppID、版本、Vue 3 运行时、启动文件、页面注册及原生图标。HBuilderX 导出本地 App 资源后，也可以从仓库根目录运行以下检查。

```bash
node scripts/check-app.mjs uniapp/unpackage/resources/__UNI__F18476D/www
```

发布前请在真机上验证冷启动、相机和相册授权、私密照片预览、转盘动画以及已有版本的覆盖安装。

App 遇到请求缓慢时，在操作后进入「我的 → 导出接口诊断记录」，将复制的文本粘贴给开发者。正式版也会在本机保留最近 200 次 API、照片上传和照片读取请求，包含时间、脱敏后的接口路径、状态码和总耗时。记录不包含令牌、请求/响应正文、照片内容、记录 ID 或设备唯一标识。日志以异步方式写入本机，不会自动上传。

更新后的 Worker 通过 `Server-Timing` 返回处理耗时。`worker` 表示生成响应前的总耗时，`auth` 包含会话哈希和数据库验证，`db` 在分类、记录列表/详情、转盘和照片读取接口上表示业务查询阶段耗时，`r2` 表示获取照片对象的耗时。并行查询的 `db` 是这一组查询完成的等待时间。各项存在包含关系，不能直接相加。照片正文的流式传输不计入 `worker`，App 请求总耗时还包含网络、正文传输和客户端回调前的等待。原生下载接口没有响应头时，以及连接旧版 Worker 时，服务器耗时显示为 `unavailable`。

Worker 同时返回 `X-Foodnote-Timing` 和 `X-Foodnote-Release`，方便确认后端版本，并在平台改写 `Server-Timing` 时保留应用计时。第 2 版诊断优先记录应用计时，还包含可用的 Cloudflare 请求标识和缓存命中、合并请求、实际读取次数。下载任务支持响应头事件时，也会记录照片下载的服务器计时。

页面间共享当前登录会话的内存缓存。分类保鲜 5 分钟、转盘 1 分钟、记录列表 15 秒、照片 5 分钟。记录页在后台更新前可先显示 5 分钟内的旧列表，分类可先显示 15 分钟内的数据。下拉刷新会绕过分类和记录列表缓存，新增、修改和删除成功后会让相关缓存失效。缓存有大小和条数上限，清理登录态、切换账号或重启 App 会清空它。来自其他设备的变更在下次刷新或保鲜时间到期后获取。缓存命中不生成新的网络请求日志。

App 照片使用带登录鉴权下载的临时文件，列表、详情和原生预览共享同一文件，减少重复下载和 Base64 转换。复用前检查文件是否仍存在，丢失后重新下载。编辑表单加载与照片下载分开进行，照片缓慢不会锁住已经读取完成的表单。
