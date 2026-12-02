# React migration preview — Stage 2

独立 React + TypeScript + Vite 预览工程。**不是正式网站替代品**：根目录原生前端、Python 后端、`site/` 和数据库均保持原状。

## 启动

需要 Node.js 22.22.2+（已使用22.23.3验证）。在本目录执行：

```sh
npm ci --ignore-scripts
npm run dev:public
```

浏览器打开 **http://127.0.0.1:5173/**，只监听本机，端口被占用会报错。`npm run dev` 等同公开模式。

- 公开模式只从已有 `../site/index.html` 提取公开 JSON 数据，不执行页面脚本、不读取数据库、也不回退到本地完整 API。
- 若没有 `site/`，页面明确显示错误；按旧站正常导出流程准备公开快照。本工程不会自动运行可能清理媒体的导出器。
- `/legacy-public/` 只提供已有公开导出的页面、图片和音频，供未迁移功能跳转对照；不开放任意仓库路径。

显式连接本地服务时：

```sh
npm run dev:local
```

先按旧站说明启动Python服务，地址仍为 `http://127.0.0.1:18271/`。Vite只代理 GET `/api/state`，`changeOrigin:true`兼容既有Host校验，拒绝写请求。此模式仅用于可信本机开发，不构成登录或安全隔离。API返回的日记和token被适配器排除，不进入展示模型；不启动真实服务也可使用公开模式。

没有新增 `.env`，没有改永久代理或旧服务端口。内部Vite模式使用 `local-api`（`local` 是Vite保留名称）。

## 本轮迁移范围

- 页头、栏目导航、首页简介与诗笺、公开内容卡片。
- 首页置顶与精选展示；分类、关键词与月份筛选。
- 兼容 `#home/#work/#art/#life/#music` 和已有文章hash的解析。
- 保留400px等高卡片和3/2/1列布局；继承既有晨昏选择作为初始配色，暂不迁移金星交互／主题转场。

### 第2阶段：文字阅读、路由与分享

文字卡片在 React 内打开阅读器，不再跳回原版。原生 dialog 保留常驻关闭区、背景滚动锁、焦点／位置恢复和每篇从顶部开始。正文仍为纯文本，支持长标题、连续网址和原换行，不解析 HTML。

兼容已有 `#entry/<encoded-id>?from=<section>`：刷新直达、Back关闭、Forward重开；栏目与文章历史保存列表筛选上下文。直接打开／刷新后的文章关闭时回来源栏目，不根据 history.length 盲目退离本站。失效文章显示可关闭提示，数据加载期间不误报不存在。

阅读器复制当前 React 站点链接，保留部署子路径，不依赖原版地址；本地地址明确提醒，剪贴板失败时在阅读器内显示手工复制框。同文连续复制与切换文章的过期异步结果均隔离。

**未迁移：** 图片灯箱、全局音乐播放、编辑器、备份、岁时星图、天文星空与认星。图片卡片和音乐入口仍真实标注为“在原版查看作品／前往原版播放”，开发预览中新标签打开原版，不自动播放；跨两个应用不承诺无缝播放。无原版可用的构建预览会明确显示不可用，不伪造公网域名。

### 为后续 React Bits 动效保留的边界

- `components/Modal.tsx` 仅负责原生弹窗、锁滚、焦点和可取消手势；支持 ref、resetKey、初始／恢复焦点接口。
- `features/reader/TextReader.tsx` 与 `reader.css` 负责内容和稳定视觉 surface；后续视觉效果挂在局部 surface，不重建路由或音频实例。
- `routing.ts` 的有订阅清理 external store 负责历史与来源上下文，URL是阅读器是否打开的单一来源。
- `hooks/useEntryShare.ts` 负责分享异步状态；`useReducedMotion.ts` 统一监听系统减少动态偏好。
- 本轮未安装 React Bits／Motion／GSAP，不提前引入额外动画运行时。后续每个动效必须清理 observer/timer/rAF，支持减少动态，不以 animationend 决定导航、解锁和数据正确性。

## 检查

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

构建输出 `frontend/dist/`，不覆盖正式 `site/`，`emptyOutDir:false` 不自动清理输出目录。公开构建仅包含公开字段、按需图片，不把音频整首复制进本轮不播放的预览。`dist/`可能包含公开文章数据，不提交Git。

**本轮不要上传此dist替换正式网站。** 它用于确认模块化构建可工作；正式导出与发布流程会在后续迁移完成后切换。Vite构建需要HTTP预览，不保证直接双击HTML的file模式。

## 结构

- `src/domain.ts`：类型、公开数据白名单、URL、筛选与旧hash规则。
- `src/data.ts` / `config.ts`：显式公开／本地读取适配。
- `src/routing.ts`：可清理的hash订阅，避免提前改变既有链接格式。
- `src/App.tsx` / `styles.css`：JSX展示与独立样式，不加载旧DOM脚本。
- `tooling/public-snapshot.ts` / `vite.config.ts`：受限公开快照与本地只读代理。

依赖固定版本并保留lockfile。后续每轮先迁移一块并回归，最后才切换正式入口；不同时更换数据库、视觉和托管平台。
