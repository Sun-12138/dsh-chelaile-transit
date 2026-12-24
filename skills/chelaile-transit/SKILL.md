---
name: chelaile-transit
description: 调用已安装的 DSH 插件“公交地铁查询”（MCP serverName 为 chelaile）查询国内城市公交、地铁。适用于询问线路或站点、车辆当前位置、还有多久到站、首末班、首站发车预测时刻表、附近站点、站点经过线路或公交地铁换乘方案；本 Skill 只编排插件工具，不直接访问上游接口。
---

# 调用“公交地铁查询”插件

本 Skill 是 **MCP 工具调用指南**：数据查询全部由已安装的 DSH 插件“公交地铁查询”提供（内部包名 `dsh-chelaile-transit`，MCP `serverName: chelaile`），不直接访问车来了 HTTP 接口，不运行本地脚本，也不使用 `npx`。本 Skill 随插件包内置，由插件 Host 半边通过 `ctx.skills.register()` 自动注册，不需要复制到 `~/.dsh/skills`。若插件或连接器未启用，先告知用户到 **插件 → 连接器 → 自定义 MCP 服务器** 启用“公交地铁查询”，不要用其他方式伪造结果。

## 第一步：按需加载工具

插件使用 `toolLoading: on-demand`。当系统提示中存在 `On-demand tools from MCP server chelaile` 时，先调用 `mcp__chelaile__load_tools`，只加载本次需要的工具短名：

```json
{
  "name": "mcp__chelaile__load_tools",
  "arguments": {
    "tools": ["bus_search", "bus_get_line_detail", "bus_get_line_realtime"]
  }
}
```

加载成功后用 `mcp__chelaile__` + 短名调用，例如 `mcp__chelaile__bus_search`。如果系统提示中没有该服务器的按需工具目录，或调用返回工具不存在，说明插件未启用/连接失败：让用户检查连接器，不要反复加载或直接访问上游。

所有工具都接受 `response_format: "markdown" | "json"`；需要计算、筛选或引用字段时用 `json`，直接展示简洁结果可用 `markdown`。

## 工具选择

| 用户意图 | 优先工具 | 关键说明 |
| --- | --- | --- |
| 不确定城市 ID / 支持哪些城市 | `bus_list_cities` | `hot_only:false` 查全量；从 `cities[].cityId` 取城市 ID |
| 城市刷新策略 | `bus_get_city_config` | 返回 `maxInterval`、到站阈值与展示配置 |
| 不知道用户在哪 | `bus_get_my_location` | 仅城市级粗略定位，可能受 VPN/代理影响 |
| 查线路/站点/地点 | `bus_search`、`bus_search_more` | `bus_search.lines[].directions[]` 给出方向与 `lineId`；`stations[]` 有 `sId`、`physicalStId`、`namesakeStId`；`pois[]` 为 GCJ-02 |
| 线路站序、首末班、票价、全部车辆 | `bus_get_line_detail` | 返回 `line`、有序 `stations[]`（`order`/`sId`/`wgsLat`/`wgsLng`）、`buses[]`、`reverseDirection` |
| 线路轨迹 | `bus_get_line_route` | `include_shape:false` 只要站点标记；`true` 返回完整折线 |
| 某线路到某站还有多久 | `bus_get_line_realtime` | 必须传同一方向的 `target_order`、`station_id`、`lat`、`lng`；详见下文 |
| 最快看下一辆临近车 | `bus_list_line_buses` | 传 `target_order` + `station_name`，返回 1–2 辆临近车、`nextStop` 与 ETA |
| 批量刷新多个线路-站点 | `bus_refresh_lines` | `line_stn` 为 `lineId,stopId,nextId,targetOrder`，多组用 `;` 分隔 |
| 首末班/首站发车预测时刻 | `bus_get_timetable` | 需要 `line_id`、`line_no`、`direction`；结果是第三方首站发车预测，不是官方固定时刻 |
| 附近有哪些站 | `bus_get_nearby_stops` | 需要 WGS-84 `lat`/`lng`，可设 `limit`；返回站点、线路、到站状态、地铁方向 |
| 某站经过哪些线路/附近地铁 | `bus_get_stop_detail` | 用 `nearby`/`search` 得到的 `physical_st_id`（可选 `namesake_st_id`） |
| 坐标反查地址 | `bus_reverse_geocode` | 输入 WGS-84 经纬度 |
| 从 A 到 B 怎么坐车 | `bus_plan_transit` | 起终点用 GCJ-02 坐标；`strategy` 默认 `"0"` |

## 标准流程

### 1. 城市

用户没有给出城市且上下文也无法判断时，先询问城市。已知城市名时用 `bus_list_cities` 的 `hot_only:false` 在结果中匹配 `cityName`/`pinyin` 得到三位 `cityId`（如厦门 `036`）。不要猜城市 ID。

### 2. 搜索线路并选对方向

调用 `bus_search`：`city_id` + `keyword`（线路号、站名或地点）。线路在 `lines[]` 中按 `lineNo` 分组，`directions[]` 含每个方向的 `lineId`、`startSn`、`endSn`。用户说“到软件园方向”时选 `endSn` 含目的地的方向；不要用反方向 `lineId`。地铁线路 `isSubway:true`，不支持 `bus_get_line_detail`。

### 3. 查实时车辆与到站

1. 调用 `bus_get_line_detail` 获取完整站序与在途车辆。
2. 若用户问某站还有多久到：在 `stations[]` 找到候车站，用它的 `order`、`sId`、`wgsLat`、`wgsLng` 调 `bus_get_line_realtime`。
3. 若只是快速看临近车辆：用 `target_order` + `station_name` 调 `bus_list_line_buses`。

- **ETA 可多辆非空**：仍在驶向目标站的多辆车都可能带 `eta`；已驶过目标站或正停靠在站的车辆可能 `eta:null`。读取所有非空 `eta`，不要只看第一辆。
- `eta.travelTime` 是秒，`eta.displayTime` 是上游提示时间（HH:MM），`eta.arrivalTime` 是毫秒时间戳。
- 回答车辆位置时，将 `buses[].lat/lng` 与 `stations[].wgsLat/wgsLng` 对照，说明“已过某站/位于某站与某站之间、下一站某站”；如用 `bus_list_line_buses` 可直接引用 `nextStop`。每次工具调用是不同快照，不要把不同调用的坐标混成同一时刻。

### 4. 首站发车预测时刻表

调用 `bus_get_timetable`：`city_id`、`line_id`、`line_no`（乘客看到的线路名，如 `94`）、`direction`（`"0"`/`"1"`）。

- `mode:"scheduled"` 时 `timetable[]` 是逐班预测（每项 `time`、`from`、`to`、`depIntervalTips`、可选 `forecastDesc`）；`timetableGroups[]` 保留时段分组和 `times[]`；`prediction` 保留上游标题、免责声明、下一班预测。
- 必须向用户说明：这是**首站发车预测**，来源为第三方，仅供参考，不是官方固定时刻表，也不是中途站到站时刻；`timetable[]` 已直接复制 `schedules[].time`，不要自行按间隔补算。
- `mode:"interval"`、`timetable:null` 表示上游只提供固定间隔，没有逐班数据；改用 `bus_get_line_detail` 的首末班/票价并说明。

### 5. 附近站点与站点详情

- `bus_get_nearby_stops` 需要 WGS-84 坐标；若用户只给地名，先用 `bus_search` 找站点/POI。
- 从附近站点或搜索结果取 `physicalStId`（必要时同时取 `namesakeStId`）调 `bus_get_stop_detail`。返回的 `stations[].lines[]` 是经过线路与实时车辆，`metros[]` 是附近地铁。
- 不要拿 `sId` 当 `physicalStId`；它们是不同字段。

### 6. 换乘规划

调用 `bus_plan_transit`：`city_id`、起点/终点名称与 GCJ-02 经纬度。优先使用 `bus_search.pois[].lat/lng`（`gpsType:"gcj"`）。手机 GPS/WGS-84 坐标不要直接传入，可先用 `bus_search` 找 POI。

- `strategy:"0"` 推荐（默认，通常含地铁）；`"1"` 最少换乘（按乘车段数升序）；`"2"` 最少步行；`"3"` 最短耗时（上游常只返回纯公交方案，怀疑有地铁时改用 `0`，结果含 `note` 时告知用户）。
- 返回 `plans[]`：`duration` 秒、`walkingDistance` 米、`distance` 米、`tag`、`transitCount`（乘车段数）、`transfers`（换乘次数 = rides−1）、`segments[]`。`segments[].type` 为 `walking` 或 `bus`；`bus.lineType` 1=地铁，0=公交；含 `departureStop`、`arrivalStop`、`viaStops`、`startTime`/`endTime`。展示时换算成分钟/公里，给 1–2 个推荐方案并说明换乘次数、步行距离与运营时间。
- 规划出发时间取当前时间，是路线参考，不是实时车辆。

## 坐标、字段与常见错误

- **WGS-84**：`bus_get_nearby_stops`、`bus_get_line_realtime`、`bus_reverse_geocode`、站点/线路详情坐标。
- **GCJ-02**：`bus_plan_transit` 输入、`bus_search.pois[]`。
- `bus_refresh_lines` 的 `line_stn` 形如 `lineId,stopId,nextId,targetOrder`；最多约 10 组，一次传太多上游可能截断。
- `bus_get_line_route` 的 `stopCount` 可能少于线路站数（上游原始 `route[]` 缺少终点 `stopOrder`，终点坐标仍在轨迹末端）；不要把该差异当插件故障。
- `bus_get_line_detail` 对地铁 `lineId` 返回 `empty:true` 和提示；改用 `bus_get_stop_detail.metros`、`bus_get_nearby_stops.subwayLines` 或 `bus_plan_transit`。
- 工具返回 `isError:true` 时如实告知错误或数据缺失；不要编造线路、车辆、班次或 ETA。上游偶发超时/限流时间隔数秒重试一次，不频繁轮询。
- 数据来自车来了第三方非官方接口，查询会把城市/关键词/坐标发送给上游，无需 API Key；预测与 ETA 仅供参考，实际运营以官方为准。

## 回答要求

1. 开头先给结论（有没有车、最近车辆在哪、预计多久、有哪些线路/方案），再列必要依据。
2. 实时数据标明查询时间（可用 `date '+%Y-%m-%d %H:%M:%S %Z'`）；预测类数据注明“上游预测、仅供参考”。
3. 时刻表只展示本次工具返回的 `timetable`/`timetableGroups`；不要自算或补班次。
4. 数据缺失时写“未知/暂无数据/上游未返回”，不要猜测；不要把规划方案说成实时到站。
