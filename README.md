上游插件：https://github.com/PeanutSplash/chelaile-mcp

# 公交地铁查询（DSH 插件）

在 DSH 的「插件 → 连接器 → 自定义 MCP 服务器」中注册“公交地铁查询”（内部 `serverName` 为 `chelaile`），让 AI 在对话中查询国内公交、地铁的线路、站点、实时到站、时刻表和换乘方案。

## 功能特性

- **公交与地铁查询**：支持城市列表、线路/站点/POI 关键词搜索及分类“查看更多”，同时覆盖公交与地铁数据。
- **线路与站点详情**：查看线路首末班、票价、方向、完整站序、反方向 `lineId`、经过站台的线路与附近地铁。
- **实时车辆与到站预测**：返回在途车辆位置、速度、载客等级，以及驶向目标站的车辆 ETA；可一次刷新多个线路-站点对。
- **首站发车预测**：解析上游按首站排班的预测时刻，保留时段分组、间隔、下一班预测及“仅供参考”免责声明。
- **换乘与地理能力**：公交 + 地铁换乘规划（含耗时、步行、乘车段明细）、附近站点、WGS-84 坐标反查地址、按 IP 估算城市级位置。

## 安装与启用

- **DSH 版本**：`engines.dsh: ^0.3.0-rc.4`，已在 **0.3.0-rc.4** 实测。
- **运行环境**：Node.js ≥ 18，可访问车来了上游接口的网络。
- **npm 安装（推荐）**：已发布为公共 npm 包 [`dsh-chelaile-transit`](https://www.npmjs.com/package/dsh-chelaile-transit)。在 DSH 打开 **插件 → 添加插件**，输入包名 `dsh-chelaile-transit`；或在终端运行 `dsh plugin --profile <profile> add dsh-chelaile-transit`。DSH 安装 npm 版本后，后续提升 npm 版本即可参与更新检测/提醒。
- **从源码安装（开发）**：如需修改源码，可在 DSH 打开 **插件 → 添加插件 → 本地目录**，选择本目录。本地目录与 npm 包使用同一个插件 id，切换安装方式前先在插件管理中移除已安装版本，再重新添加。
- **依赖与密钥**：MCP 服务器与运行依赖 `@modelcontextprotocol/sdk`、`zod` 由 npm/DSH 安装；不需要 `npx` 下载上游 MCP 包，也不需要 API Key 或账号。

启用后可看到两个入口：

1. **插件 → 已安装**：显示插件“公交地铁查询”。
2. **插件 → 连接器 → 自定义 MCP 服务器**：显示服务器 **公交地铁查询**（`serverName: chelaile`），带与本插件相同的蓝色公交图标。

> `cordis.patch.yml` 的 `args` 全部是普通字符串：用 `node --input-type=module --eval` 运行一段内联引导代码，在运行中的 DSH profile 下查找已安装包的 `server/dist/index.js` 并导入。它不写死本机绝对路径，也不含 `!!js` 表达式，因此可跨机器/profile 启动，并能被 DSH 连接器页面识别、编辑、测试连接和开关。
>
> **不要在该 MCP 行的 `config` 中加入 `!!js` 表达式。** DSH `0.3.0-rc.4` 会把含表达式的行显示为“无法识别的条目”，即使 MCP 进程本身仍能启动。

### 连接器名称、说明与图标

DSH `0.3.0-rc.4` 原生连接器页只渲染 `serverName`、`stdio` 的 `command` 和默认图标，没有自定义标题/描述/图标字段。本插件从 `1.0.12` 起内置一个标准 DSH 浏览器客户端模块 `client.js`：插件启用后它会自动加载，只在页面运行时装饰 `data-custom-server="chelaile"` 这一行，把显示改为：

- 名称：**公交地铁查询**
- 说明：**在对话中使用公交地铁查询线路、站点、实时车辆与到站预测、首站发车预测和换乘方案。**
- 图标：本插件的蓝色公交车 SVG

该模块只操作自己这一行的 DOM，不修改 `app.asar`、DSH 安装文件或其他连接器，也不依赖 `dsh-ui-patches/` 旧脚本。更新插件后如页面尚未加载新客户端模块，刷新或重启 DSH 一次即可。

## 配置说明

本插件没有独立设置页，配置由包内 `cordis.patch.yml` 写入；连接器行上的齿轮可查看/编辑由 MCP 管理器托管的字段。通常无需修改：

| 字段 | 默认值 | 含义 |
| --- | --- | --- |
| `serverName` | `chelaile` | 工具命名空间；仅允许 `[A-Za-z0-9_-]`，决定 `mcp__chelaile__*` 前缀 |
| `transport` | `stdio` | 由 DSH MCP 管理器以标准输入输出启动本地子进程 |
| `command` / `args` | `node` + `--input-type=module --eval` 普通字符串 | 在 profile 的 `node_modules/dsh-chelaile-transit` 定位并启动修复版 MCP 服务器；不含 `!!js` 表达式 |
| `startupTimeoutMs` | `60000` | 启动、连接与初始工具同步的超时时间（毫秒） |
| `toolCallTimeoutMs` | `60000` | 单次 MCP 工具调用超时（毫秒） |
| `toolLoading` | `on-demand` | 工具按需加载，避免 15 个长描述定义反复占用上下文 |

## 使用方法

### 1. 按需加载工具

工具不在初始工具列表中。先调用加载器，再调用具体工具：

```json
{
  "name": "mcp__chelaile__load_tools",
  "arguments": {
    "tools": ["bus_search", "bus_get_line_detail", "bus_get_line_realtime"]
  }
}
```

加载后即可调用 `mcp__chelaile__bus_search`、`mcp__chelaile__bus_get_line_detail`、`mcp__chelaile__bus_get_line_realtime` 等。工具名 = `mcp__chelaile__` + 工具短名；所有工具都接受 `response_format: "markdown" | "json"`（默认 `markdown`）。

### 2. 直接对 AI 说

- “帮我查一下XX市XX路现在车到哪里了，到XX站还有多久？”
- “XX市XX路XX到XX方向的首站发车预测时刻表。”
- “XX市XX路XX到XX方向的首末班、票价和全部站点。”
- “从XX到XX坐公交和地铁怎么换乘？”
- “查一下XX大学附近有哪些公交站。”

实际使用时把 `XX` 替换为具体的城市、线路或地点名称。

### 3. 工具一览

| 分类 | 工具 | 用途 |
| --- | --- | --- |
| 城市与位置 | `bus_list_cities`、`bus_get_city_config`、`bus_get_my_location` | 查城市 ID（`hot_only:false` 返回全量）、城市刷新配置、按 IP 估算城市级位置 |
| 搜索 | `bus_search`、`bus_search_more` | 按关键词返回匹配线路/站点/POI；按 `type=1/2/3` 获取某一类更多结果 |
| 站点与地理 | `bus_get_nearby_stops`、`bus_get_stop_detail`、`bus_reverse_geocode` | 附近站点及实时到站、站台经过线路与附近地铁、WGS-84 坐标反查中文地址 |
| 线路 | `bus_get_line_detail`、`bus_get_line_route`、`bus_get_line_realtime`、`bus_list_line_buses`、`bus_refresh_lines` | 线路站序/首末班/车辆、轨迹坐标、指定站到站预测、临近车辆与下一站、批量刷新 |
| 时刻表 | `bus_get_timetable` | 首站发车预测逐班时刻、分组、下一班预测与免责声明；固定间隔线路返回 `mode:"interval"` |
| 换乘规划 | `bus_plan_transit` | 公交 + 地铁候选方案；`strategy=0/1/2/3` 分别按推荐/最少换乘/最少步行/最短耗时整理 |

参数约定：

- `city_id` 由 `bus_list_cities` 获取；例如 `hot_only:false` 可查全量支持城市。
- 线路与站点工具需要 `line_id`、`sId`/`physical_st_id`、`target_order` 等 ID，先调用 `bus_search`、`bus_get_line_detail` 或 `bus_get_nearby_stops` 获取。
- `bus_plan_transit` 需要 **GCJ-02** 坐标（可用 `bus_search.pois[]`）；`bus_get_nearby_stops`、`bus_get_line_realtime`、`bus_reverse_geocode` 使用 **WGS-84**。
- `bus_refresh_lines` 的 `line_stn` 形如 `lineId,stopId,nextId,targetOrder`，多组用 `;` 分隔，`nextId` 可留空。
- `bus_plan_transit` 的 JSON 中 `transitCount` 是乘车段数，`transfers = max(0, transitCount - 1)` 是换乘次数，直达方案 `transfers: 0`。

示例调用与返回：

```json
// 调用 mcp__chelaile__bus_search
{ "city_id": "<城市ID>", "keyword": "XX路", "response_format": "json" }

// 返回（节选）
{
  "lines": [
    {
      "name": "XX",
      "directions": [
        { "direction": 0, "lineId": "…-0", "startSn": "起点", "endSn": "终点" },
        { "direction": 1, "lineId": "…-1", "startSn": "终点", "endSn": "起点" }
      ]
    }
  ],
  "stations": [],
  "pois": []
}
```

拿到 `lineId` 与站点 `order`/`sId`/坐标后，可继续调用 `bus_get_line_detail`、`bus_get_line_realtime` 或 `bus_list_line_buses`。

### 4. 配套调用 Skill

插件包内置了调用本插件自身的 DSH Skill：[skills/chelaile-transit/SKILL.md](skills/chelaile-transit/SKILL.md)。Host 入口 `index.js` 注入 `skills` 服务，并在插件启用时通过 `ctx.skills.register()` 将 `chelaile-transit` 注册为内嵌的 `runtime` 技能；技能正文直接从包内文件读取，`resourceBase` 指向包内 `skills/chelaile-transit/`。

不需要把 Skill 复制到 `~/.dsh/skills`：安装或启用插件后，`/chelaile-transit` 与模型技能目录会自动出现；卸载/停用插件时 Cordis 清理该注册。Skill 只编排 `mcp__chelaile__*` 工具（按需加载、选方向、查实时车辆/ETA、解析首站发车预测、换乘规划与回答边界），不直接访问上游接口，也不包含独立脚本。

## 许可证与署名

插件本体与本地补丁采用 **MIT**，见 [LICENSE](LICENSE)。

`server/` 内的 `chelaile-mcp-server@1.1.0` 来自上游 [PeanutSplash/chelaile-mcp](https://github.com/PeanutSplash/chelaile-mcp)，其 MIT 许可与版权声明保留在 [server/LICENSE](server/LICENSE)（Copyright (c) 2026 Jan Liu）。
