# AnimeSchedule · 番剧播出时间线

未来七天的节目按日期分段。每天有按实际时刻分布的 24 小时刻度，大海报保持横向排列。支持滚轮横移、拖动、触屏滚动、跳日期和搜索单部作品的逐集排期。

## 使用

复制 `public/` 和 `server/` 到图文站核心。数据入口为 `/api/airing-timeline`、`/api/airing-timeline/search` 与 `/api/airing-timeline/episodes`，后端共用评分模块的 AniList 客户端。时间戳为 Unix 秒，页面按北京时间展示。

`timeline-scale.js` 可独立导入。`chronologicalDay(dayStart, entries)` 得到 3 小时间隔的刻度和按时间归并的事件点，`bindTimelineWheel(scroller)` 将垂直滚轮转换为横向滚动。它返回解绑函数，适合在卸载视图时清理监听、定时器和滚动标记。分段线性日刻度改编自 [Microsoft Timeline Storyteller](https://github.com/microsoft/timelinestoryteller)，使用自行实现的 DOM 界面。上游 MIT 文本见 [TIMELINE-STORYTELLER-MIT.txt](TIMELINE-STORYTELLER-MIT.txt)。

## 许可

原创代码采用 [MIT](LICENSE)，允许使用、修改和再分发。第三方依赖及另行下载的素材按各自许可使用。
