# Overleaf GitHub Import Enhancer

**简体中文** | [English](./README.en.md)

针对个人/课题组拥有大量 GitHub 仓库（实测 7,275 个）时 Overleaf `Import from GitHub` 弹窗难用、打开极慢的问题而设计的油猴脚本。

## 实测发现

- 接口：`GET https://www.overleaf.com/user/github-sync/repos`
  - **无分页、无截断**：账户下存在大量组织仓库时，会一次性返回全部仓库（实测 7,275 个，解压后约 `816 KB`），耗时约 **70s+**。
  - **个人仓库都在返回里**，只是被包含数千个仓库的大 org（如下文示例中的 `large-dataset-org`，5,927 个，占 81.5%）淹没。
- 弹窗 DOM：Bootstrap `.import-project-from-github-modal`，单个 `<table><tbody>` 直接塞入全部 `<tr>`，导致 `.modal-body` 高达 **42 万+ px**。

## 脚本核心功能

1. **IndexedDB 本地缓存（24h TTL）**：同时拦截 `fetch` 与 `XMLHttpRequest`，第二次打开弹窗几乎秒开（告别 73s 等待）；工具栏提供「刷新缓存」和「清空缓存」按钮。
2. **React 安全的分页代理表格**：不删除或移动 React 管理的原始 `<tr>` 节点（仅隐藏原 `<table>`），默认每页只渲染 100 行，彻底消除 44 万像素长列表卡顿；点击 `Import to Overleaf` 直接转发给原生按钮，保留 100% 原生 CSRF、loading 状态、报错和跳转逻辑。
3. **多词实时搜索 + 高亮**：支持空格多词 AND 匹配（`owner/repo`），打开弹窗自动聚焦；支持 `/` 聚焦、`↑`/`↓` 选择、`Enter` 导入、`Esc` 清空搜索。
4. **Owner/Org 筛选 + 黑名单永久隐藏**：下拉框按仓库数量降序统计；一键隐藏噪声大 org，状态持久化在 `localStorage`。
5. **仓库置顶（★）与多种排序**：置顶常用论文仓库，支持「置顶 + 仓库名」「Owner + 仓库名」「仓库名 A→Z / Z→A」「默认顺序」。
6. **主题自适应**：直接复用 Overleaf 的 Bootstrap 控件和弹窗背景色，自动适配 Dark / Light 模式。
7. **URL 预填搜索**：访问 `https://www.overleaf.com/project?ol_gh_q=alice` 打开弹窗时会自动填入搜索词。
8. **中 / EN 界面语言切换**：工具栏右侧提供 `EN` / `中` 按钮，点击即可实时切换全部界面文案（状态持久保存在 `localStorage`）。

## 效果预览

> 以下截图由无头 Chromium 加载 **1:1 复刻的 Overleaf 弹窗（含 7,275 个脱敏示例仓库）** 并直接注入 [overleaf-gh-import-enhancer.user.js](./overleaf-gh-import-enhancer.user.js) 实际运行生成。

### 1. 增强前（原生弹窗：无搜索、无筛选、42 万+ 像素长列表）
![增强前的原生弹窗](./docs/screenshots/01-before-native.png)

### 2. 增强后总览（Dark 模式 + Sticky 工具栏 + 分页限制 100 行）
![增强后总览](./docs/screenshots/02-enhanced-overview.png)

### 3. 屏蔽大 Org 黑名单 + 置顶常用仓库（屏蔽 5,927 个仓库）
![黑名单隐藏与置顶](./docs/screenshots/03-blacklist-pinned.png)

### 4. 多词搜索高亮 + 键盘选中回车触发原生导入（镜像 `Importing…` 状态）
![多词搜索高亮与导入状态](./docs/screenshots/04-search-import.png)

### 5. Light 模式自动适配 + 英文界面（点击 `EN` / `中` 切换）
![Light 模式自动适配](./docs/screenshots/05-light-mode.png)

## 端到端实测数据（无头 Chromium + 真实 API/DOM 契约模拟）

| 测试项 | 实测结果 |
| --- | --- |
| 弹窗高度（7,275 仓库） | `422,011 px` → **`6,252 px`**（默认渲染 100 行，缩短约 67.5×） |
| 首次打开（模拟 400ms 接口延迟） | `487 ms`（写入真实 IndexedDB 缓存，`repos_hits = 1`） |
| 刷新页面后二次打开（缓存命中） | **`71 ms`**（`repos_hits` 仍为 `1`，零网络请求） |
| 屏蔽 `large-dataset-org` | `匹配 1348 / 7275 · 已屏蔽黑名单 5927` |
| 多词搜索 `alice ieee` + `↓` + `Enter` | 精准命中 1 条、`<mark>` 高亮、成功转发点击并镜像 `Importing…` |
| 「刷新缓存」/「清空缓存」 | 刷新触发真实请求并更新缓存（`repos_hits = 2`），清空后下次重开重新拉取 |
| 控制台报错 / 页面异常 | **`0`** |

## 安装方式

### 方式一：浏览器插件（Chrome / Edge MV3，免安装油猴）
1. 从 [Releases](https://github.com/WeLET-chao/overleaf-gh-import-enhancer/releases) 下载 `overleaf-gh-import-enhancer-extension-v1.2.1.zip` 并解压（或克隆本仓库使用 `extension/` 目录）。
2. 打开 `chrome://extensions`（Edge 为 `edge://extensions`），开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选中解压后的 `extension/` 目录即可。
   - 使用 MV3 原生 `world: "MAIN"` + `document_start`，**零权限弹窗**，无需额外配置油猴；点击工具栏图标可快速输入关键词直达 Overleaf 搜索。
   - ![扩展弹窗预览](./docs/screenshots/06-extension-popup.png)

### 方式二：油猴脚本（Tampermonkey / Violentmonkey）
1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 点击 [一键安装 Raw 链接](https://raw.githubusercontent.com/WeLET-chao/overleaf-gh-import-enhancer/main/overleaf-gh-import-enhancer.user.js)（内置自动更新地址与主页）。
3. 刷新 `https://www.overleaf.com/project`，点击 `New project` → `GitHub repo` 即可看到增强工具栏。
4. **首次打开仍需约 70s 拉取并写入本地缓存**，之后 24 小时内再次打开弹窗即可秒开。

> 维护说明：`extension/content.js` 是 `overleaf-gh-import-enhancer.user.js` 的同步副本（Chrome 不允许扩展引用目录外文件），更新主脚本后执行 `cp overleaf-gh-import-enhancer.user.js extension/content.js` 即可。

## 后续可选扩展

- 如需从 GitHub 仓库页一键跳到 Overleaf 并定位该仓库，可再加一个 15 行的 GitHub 页面伴生脚本跳转到 `?ol_gh_q=<owner/repo>`。
- 如需分发给课题组其他同学，可将该脚本直接打包为 Chrome MV3 扩展或托管在 GitHub raw URL 一键安装。
