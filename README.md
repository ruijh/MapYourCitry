# MapYourCitry · 一图游 50 城

[打开互动地图](https://ruijh.github.io/MapYourCitry/) · [32 张配图新旧对照](https://ruijh.github.io/MapYourCitry/compare.html) · [图片与资料说明](https://ruijh.github.io/MapYourCitry/credits.html)

在一张地图上找景点、看风景、安排游线。50 座城市按 [2026 年 10 月 20 日 CPPPS 中国城市宜居指数](https://www.cppps.com/indices/livable.html) 的当期顺序排列，共有 150 幅地图和 1,236 处景点。排名仅代表该期参评城市。

- 在首页输入城市、拼音、省份、排名或景点名称，可以直接跳到景点详情。
- 在城市页切换地图，拖动、缩放或点选标记，查看景点介绍、图片和附近去处。
- 试试看 [济南 · 大明湖](https://ruijh.github.io/MapYourCitry/cities/32.html#1)、[贵阳 · 青云市集](https://ruijh.github.io/MapYourCitry/cities/02.html#C07) 或 [西安 · 秦始皇兵马俑博物馆](https://ruijh.github.io/MapYourCitry/cities/41.html#31)。

[![贵阳青云市集的夜间市井生活，AI 场景示意图](assets/02/C07.webp)](https://ruijh.github.io/MapYourCitry/cities/02.html#C07)

*贵阳 · 青云市集，AI 场景示意图。可在[重绘提示词](prompts.txt)中查看城市风格与构图设计。*

## 本地浏览

下载并解压仓库，直接打开 `index.html`。也可以在仓库根目录使用 Python 3.10 或更高版本启动静态服务器。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

访问 [http://127.0.0.1:8000](http://127.0.0.1:8000)。项目使用原生 HTML、CSS 和 JavaScript，无需安装前端依赖或配置地图密钥。GitHub Pages 直接发布 `main` 分支根目录。

## 文件与维护

| 文件 | 用途 |
| --- | --- |
| `index.html`、`src/index.js` | 城市目录、封面和搜索索引 |
| `cities/NN.html`、`data/NN.js` | 对应城市页面和地图、坐标、景点及游线数据，NN 为两位排名 |
| `src/guide.*` | 地图交互与景点面板，济南和西安分别沿用 `jinan.*`、`xian.*` |
| `assets/` | 底图、景点配图、目录封面和重绘前的预览 |
| `compare.html`、`credits.html` | 25 城 32 张 AI 配图对照及图片来源 |

欢迎提交景点纠错、位置修正和开放许可照片。在 Issue 或 Pull Request 中写明城市、景点编号、修改依据及来源。替换图片时请同步更新景点数据和 `credits.html` 中的作者、原图及许可信息。修改名称时也请更新首页搜索索引。提交前运行以下离线检查，验证本地链接、资源路径、景点编号及坐标。

```sh
python tests/validate.py
```

## 资料与授权

项目代码采用 [MIT 许可证](LICENSE)。地图、摄影作品和引用资料各自适用原许可，详见 [NOTICE.md](NOTICE.md) 以及[逐图署名](https://ruijh.github.io/MapYourCitry/credits.html)。

公开版景点配图含 622 张开放许可或公有领域照片、306 张 AI 场景示意图和 1 张位置图。另有 307 处景点显示位置预览，点击“查看原站照片”后需联网访问第三方网站。AI 插画可能与实景有差异。地图和游线仅供游览参考。
