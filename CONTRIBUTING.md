# 维护与贡献

项目名：心歌随录；仓库名：`xinge-space`。

## 本地检查

需要 Python 3.10+；星空测试另需已安装的 Node.js，不需要 npm 依赖。

```sh
python -m py_compile server.py export_static.py verify.py build_assets.py sync_site.py
python build_assets.py --check
python verify.py
node --test *.test.cjs
node sky.test.cjs
python pin-feature.test.py
```

`verify.py` 在临时目录初始化与验证数据库，不读取个人数据。

React 迁移工程另需 Node.js 22.22.2+，在 `frontend/` 中执行：

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
npm run build
```

`frontend/dist/` 仅用于迁移预览，不提交或替换正式 `site/`。迁移进度与限制见 [MIGRATION.md](frontend/MIGRATION.md)。

## 变更与版本

- 使用分支开发，保持每次变更范围清楚，提交信息使用简洁英文。
- 版本号保存在 `VERSION`，变更说明写入 `version.md`；当前处于 0.x 开发阶段。
- 修复使用 patch，新增兼容功能使用 minor；改变数据格式需说明迁移与备份方法。
- 版本标签使用 `vX.Y.Z`，与实际发布提交对应，不为没有 Git 历史的旧记录补造标签。
- 更新前备份本地数据；提交时显式选择源码，检查差异及文件清单。
- 不提交 `data/`、`site/`、个人备份、凭据、私密内容和第三方音频作品。
- 发布源码与部署网站是两个独立动作。仓库公开不代表本地服务可以安全暴露公网。

## 许可边界

星表数据的许可见 `SKY-CATALOG-LICENSE.md`。应用代码尚未选定开源许可证，公开可见不等于授予任意复制、修改或分发权。个人文章、绘画和音乐也不自动开放许可。
