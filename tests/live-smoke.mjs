#!/usr/bin/env node
/**
 * Live smoke test for the vendored, patched chelaile-mcp-server.
 * Calls all 15 MCP tools against real upstream data (Xiamen unless noted).
 * Run from the plugin root: npm run test:live
 *
 * This is an integration probe, not a deterministic unit test: bus counts,
 * ETAs and forecasts change with the time of day. Assertions therefore check
 * response contracts and invariants, while the printed summary records the
 * actual observations of this run.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const serverEntry = path.resolve(here, "..", "server", "dist", "index.js");
const transport = new StdioClientTransport({ command: process.execPath, args: [serverEntry], stderr: "ignore" });
const client = new Client({ name: "chelaile-live-smoke", version: "1.0.0" });
await client.connect(transport);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const calledTools = new Set();
const observations = [];
let failures = 0;

async function call(name, args) {
  calledTools.add(name);
  const started = Date.now();
  try {
    const res = await client.callTool({ name, arguments: args });
    const text = (res.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
    let data = res.structuredContent?.data ?? null;
    if (data === null && args.response_format === "json" && !res.isError) {
      try { data = JSON.parse(text); } catch { /* assertion below reports this */ }
    }
    return { name, args, isError: res.isError === true, data, text, ms: Date.now() - started };
  } catch (error) {
    return { name, args, isError: true, threw: error?.message ?? String(error), data: null, text: "", ms: Date.now() - started };
  }
}

async function test(label, fn) {
  try {
    const detail = await fn();
    console.log(`PASS  ${label}${detail ? ` — ${detail}` : ""}`);
  } catch (error) {
    failures++;
    console.log(`FAIL  ${label} — ${error?.message ?? String(error)}`);
  }
}

function okJson(r) {
  assert.equal(r.threw, undefined, r.threw);
  assert.equal(r.isError, false, r.text?.slice(0, 500) || "tool returned isError");
  assert.ok(r.data !== null && typeof r.data === "object", `missing structured JSON data; text=${r.text?.slice(0, 300)}`);
  return r.data;
}

function okMarkdown(r, pattern) {
  assert.equal(r.threw, undefined, r.threw);
  assert.equal(r.isError, false, r.text?.slice(0, 500) || "tool returned isError");
  assert.ok(r.text.length > 0, "empty markdown");
  if (pattern) assert.match(r.text, pattern);
  return r.text;
}

try {
  const { tools } = await client.listTools();
  assert.equal(tools.length, 15, "expected 15 MCP tools");

  let xiamen;
  let detail94;
  let nearby;

  await test("bus_list_cities (hot JSON)", async () => {
    const d = okJson(await call("bus_list_cities", { hot_only: true, response_format: "json" }));
    assert.ok(Array.isArray(d.cities) && d.cities.length > 0 && d.cities.length < 100);
    assert.ok(d.cities.every((c) => c.hot === true));
    return `${d.cities.length} hot cities`;
  });
  await test("bus_list_cities (all JSON, Xiamen present)", async () => {
    const d = okJson(await call("bus_list_cities", { hot_only: false, response_format: "json" }));
    assert.ok(d.cities.length > 400);
    xiamen = d.cities.find((c) => c.cityId === "036");
    assert.deepEqual(xiamen, { cityId: "036", cityName: "厦门", pinyin: "XiaMen", supportSubway: false, hot: false });
    return `${d.cities.length} cities; ${JSON.stringify(xiamen)}`;
  });
  await test("bus_list_cities (Markdown)", async () => {
    const r = await call("bus_list_cities", { hot_only: true, response_format: "markdown" });
    okMarkdown(r, /# Supported Cities/);
    return `${r.text.length} chars`;
  });
  await sleep(250);

  await test("bus_get_city_config (Xiamen JSON + Markdown)", async () => {
    const d = okJson(await call("bus_get_city_config", { city_id: "036", response_format: "json" }));
    assert.equal(typeof d.maxInterval, "number");
    assert.equal(typeof d.arrivingStationLimitSeconds, "number");
    assert.ok(d.busDisplayConfig && typeof d.busDisplayConfig === "object");
    okMarkdown(await call("bus_get_city_config", { city_id: "036", response_format: "markdown" }), /# City config \(036\)/);
    return `maxInterval=${d.maxInterval}s arrivingThreshold=${d.arrivingStationLimitSeconds}s`;
  });
  await sleep(250);

  await test("bus_get_my_location (default IP JSON + explicit IP Markdown)", async () => {
    const d = okJson(await call("bus_get_my_location", { response_format: "json" }));
    assert.ok(Number.isFinite(d.lat) && Number.isFinite(d.lng));
    assert.equal(typeof d.city, "string");
    assert.equal(typeof d.inChina, "boolean");
    const md = okMarkdown(await call("bus_get_my_location", { ip: "114.114.114.114", response_format: "markdown" }), /# IP-based location/);
    assert.match(md, /济南/);
    return `default => ${d.country}/${d.region}/${d.city} (${d.isp}), inChina=${d.inChina}; explicit 114.114.114.114 => 济南`;
  });
  await sleep(250);

  await test("bus_reverse_geocode (Xiamen Software Park JSON + Markdown)", async () => {
    const d = okJson(await call("bus_reverse_geocode", { lat: "24.487256", lng: "118.176676", response_format: "json" }));
    assert.match(d.formatted, /福建.*厦门/);
    assert.equal(d.city, "厦门市");
    assert.equal(d.district, "思明区");
    assert.equal(d.citycode, "0592");
    okMarkdown(await call("bus_reverse_geocode", { lat: "24.487256", lng: "118.176676", response_format: "markdown" }), /# Reverse geocode/);
    return d.formatted;
  });
  await sleep(250);

  await test("bus_search (94路 JSON + Markdown)", async () => {
    const d = okJson(await call("bus_search", { city_id: "036", keyword: "94路", response_format: "json" }));
    const l94 = d.lines.find((l) => l.name === "94");
    assert.ok(l94, "94 line missing");
    assert.deepEqual(l94.directions.map((x) => x.lineId), ["0592-94-0", "0592-94-1"]);
    assert.ok(Array.isArray(d.stations) && Array.isArray(d.pois));
    const md = okMarkdown(await call("bus_search", { city_id: "036", keyword: "94路", response_format: "markdown" }), /# Search results/);
    assert.match(md, /0592-94-1/);
    return `${d.lines.length} line groups, ${d.stations.length} stations, ${d.pois.length} POIs`;
  });
  await sleep(250);

  await test("bus_search (station/POI keyword 软件园)", async () => {
    const d = okJson(await call("bus_search", { city_id: "036", keyword: "软件园", response_format: "json" }));
    assert.ok(d.stations.some((s) => s.sn === "软件园" && s.physicalStId));
    assert.ok(d.pois.length > 0 && d.pois.every((p) => p.gpsType === "gcj"));
    return `${d.stations.length} stations, ${d.pois.length} POIs`;
  });
  await sleep(250);

  await test("bus_search_more (types 1/2/3 JSON + Markdown)", async () => {
    const counts = {};
    for (const type of ["1", "2", "3"]) {
      const d = okJson(await call("bus_search_more", { city_id: "036", keyword: "软件园", type, response_format: "json" }));
      assert.ok(Array.isArray(d.lines) && Array.isArray(d.stations) && Array.isArray(d.pois));
      counts[type] = [d.lines.length, d.stations.length, d.pois.length];
    }
    assert.ok(counts["2"][1] > 3, "type=2 should return more stations than the initial search");
    assert.ok(counts["3"][2] > 3, "type=3 should return more POIs than the initial search");
    okMarkdown(await call("bus_search_more", { city_id: "036", keyword: "软件园", type: "2", response_format: "markdown" }), /# Search results/);
    return `lines/stations/pois: type1=${counts["1"]} type2=${counts["2"]} type3=${counts["3"]}`;
  });
  await sleep(250);

  await test("bus_get_nearby_stops (JSON + Markdown)", async () => {
    const d = okJson(await call("bus_get_nearby_stops", { city_id: "036", lat: "24.487256", lng: "118.176676", limit: 3, response_format: "json" }));
    assert.ok(d.stops.length > 0 && d.stops.length <= 3);
    nearby = d.stops.find((s) => s.physicalStId);
    assert.ok(nearby, "no nearby stop with physicalStId");
    assert.ok(Array.isArray(nearby.lines));
    okMarkdown(await call("bus_get_nearby_stops", { city_id: "036", lat: "24.487256", lng: "118.176676", limit: 3, response_format: "markdown" }), /# Nearby stops \(3\)/);
    return d.stops.map((s) => `${s.sn}(${s.distance}m, ${s.lines.length} lines)`).join("; ");
  });
  await sleep(250);

  await test("bus_get_stop_detail (JSON + Markdown)", async () => {
    const d = okJson(await call("bus_get_stop_detail", { city_id: "036", physical_st_id: nearby.physicalStId, namesake_st_id: nearby.namesakeStId, response_format: "json" }));
    assert.ok(d.stations.length >= 1);
    assert.ok(d.stations.some((s) => s.lines.length > 0));
    const md = okMarkdown(await call("bus_get_stop_detail", { city_id: "036", physical_st_id: nearby.physicalStId, response_format: "markdown" }), /Lines through this stop/);
    assert.match(md, /94/);
    return `${d.stations.length} platform group(s); lines: ${d.stations[0].lines.map((l) => l.name).join(",")}; metro: ${d.stations[0].metros.map((m) => m.name).join(",")}`;
  });
  await sleep(250);

  await test("bus_get_line_detail (94 direction 1 JSON + Markdown)", async () => {
    const d = okJson(await call("bus_get_line_detail", { city_id: "036", line_id: "0592-94-1", response_format: "json" }));
    assert.equal(d.line.name, "94");
    assert.equal(d.line.startSn, "象屿花园");
    assert.equal(d.line.endSn, "软件园");
    assert.equal(d.stations.length, 33);
    assert.equal(d.reverseDirection.lineId, "0592-94-0");
    assert.ok(Array.isArray(d.buses));
    detail94 = d;
    okMarkdown(await call("bus_get_line_detail", { city_id: "036", line_id: "0592-94-1", response_format: "markdown" }), /# Line 94 \(0592-94-1\)/);
    return `33 stations; first/last ${d.line.firstTime}/${d.line.lastTime}; ${d.buses.length} live buses`;
  });
  await sleep(250);

  await test("bus_get_line_detail (subway line degrades gracefully)", async () => {
    const d = okJson(await call("bus_get_line_detail", { city_id: "036", line_id: "1214", response_format: "json" }));
    assert.equal(d.empty, true);
    assert.match(d.hint, /SUBWAY|subway/);
    return "empty=true with subway hint";
  });
  await sleep(250);

  await test("bus_get_line_route (stops-only and full shape JSON + Markdown)", async () => {
    const stops = okJson(await call("bus_get_line_route", { city_id: "036", line_id: "0592-94-1", include_shape: false, response_format: "json" }));
    assert.ok(stops.stopCount > 0 && stops.pointCount > stops.stopCount);
    assert.equal(stops.points.length, stops.stopCount);
    assert.ok(stops.points.every((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Number.isFinite(p.stopOrder)));
    const full = okJson(await call("bus_get_line_route", { city_id: "036", line_id: "0592-94-1", include_shape: true, response_format: "json" }));
    assert.equal(full.points.length, full.pointCount);
    assert.ok(full.pointCount >= stops.pointCount);
    okMarkdown(await call("bus_get_line_route", { city_id: "036", line_id: "0592-94-1", include_shape: false, response_format: "markdown" }), /# Line route/);
    return `raw route ${full.pointCount} points, ${full.stopCount} stop markers (line detail has 33 stations; final marker absent upstream)`;
  });
  await sleep(250);

  await test("bus_get_line_realtime (94 @ 软件园 JSON + Markdown)", async () => {
    const last = detail94.stations.at(-1);
    const args = { city_id: "036", line_id: "0592-94-1", target_order: String(last.order), station_id: last.sId, lat: String(last.wgsLat), lng: String(last.wgsLng) };
    const d = okJson(await call("bus_get_line_realtime", { ...args, response_format: "json" }));
    assert.equal(d.targetOrder, 33);
    assert.equal(typeof d.realData, "boolean");
    assert.ok(Array.isArray(d.buses));
    for (const b of d.buses) {
      assert.equal(typeof b.order, "number");
      assert.ok(b.eta === null || (typeof b.eta.travelTime === "number" && typeof b.eta.arrivalTime === "number"));
    }
    assert.match(d.note, /Multiple approaching buses/);
    const md = okMarkdown(await call("bus_get_line_realtime", { ...args, response_format: "markdown" }), /# Realtime 94 → 软件园/);
    const withEta = d.buses.filter((b) => b.eta !== null).length;
    assert.match(md, /realData=/);
    return `realData=${d.realData}; ${d.buses.length} buses, ${withEta} with ETA; ` + d.buses.map((b) => `${b.licence}@${b.order}${b.eta ? `=${b.eta.travelTime}s` : "=noETA"}`).join(", ");
  });
  await sleep(250);

  await test("bus_list_line_buses (94 @ 软件园 JSON + Markdown)", async () => {
    const last = detail94.stations.at(-1);
    const args = { city_id: "036", line_id: "0592-94-1", target_order: "33", station_name: last.sn };
    const d = okJson(await call("bus_list_line_buses", { ...args, response_format: "json" }));
    assert.ok(Array.isArray(d.buses));
    for (const b of d.buses) {
      assert.equal(typeof b.nextStop, "string");
      assert.ok(b.eta === null || typeof b.eta.travelTime === "number");
    }
    const md = okMarkdown(await call("bus_list_line_buses", { ...args, response_format: "markdown" }));
    assert.ok(md.includes("# Buses") || md.includes("No buses"));
    return `${d.buses.length} buses: ` + d.buses.map((b) => `${b.licence}→${b.nextStop}${b.eta ? ` ETA ${b.eta.displayTime}` : ""}`).join("; ");
  });
  await sleep(250);

  await test("bus_get_timetable (39 路 both directions JSON + Markdown; nested schedules)", async () => {
    const d0 = okJson(await call("bus_get_timetable", { city_id: "036", line_id: "0592-39-0", line_no: "39", direction: "0", response_format: "json" }));
    assert.equal(d0.mode, "scheduled");
    assert.ok(Array.isArray(d0.timetable) && d0.timetable.length > 0, "timetable must not be null");
    assert.ok(Array.isArray(d0.timetableGroups) && d0.timetableGroups.length === 4);
    assert.equal(d0.timetable.length, d0.timetableGroups.reduce((n, g) => n + g.times.length, 0));
    assert.deepEqual(d0.timetable.slice(0, 3).map((e) => e.time), ["06:25", "06:37", "06:49"]);
    assert.equal(d0.prediction.title, "首站发车预测");
    assert.match(d0.prediction.disclaimer, /仅供参考|谨慎参考/);
    const d1 = okJson(await call("bus_get_timetable", { city_id: "036", line_id: "0592-39-1", line_no: "39", direction: "1", response_format: "json" }));
    assert.equal(d1.timetable.length, d1.timetableGroups.reduce((n, g) => n + g.times.length, 0));
    assert.ok(d1.timetable.length > 0);
    const md = okMarkdown(await call("bus_get_timetable", { city_id: "036", line_id: "0592-39-0", line_no: "39", direction: "0", response_format: "markdown" }), /First-stop departure predictions/);
    assert.match(md, /首站发车预测/);
    assert.match(md, /06:25、06:37、06:49/);
    return `嘉园路→软件园 ${d0.timetable.length} trips / ${d0.timetableGroups.length} groups; 软件园→嘉园路 ${d1.timetable.length} trips; next forecast: ${d0.prediction.nextDepartureForecast}`;
  });
  await sleep(250);

  await test("bus_get_timetable (interval-type lines stay null without error)", async () => {
    const d = okJson(await call("bus_get_timetable", { city_id: "036", line_id: "0592157152763", line_no: "M13", direction: "0", response_format: "json" }));
    assert.equal(d.mode, "interval");
    assert.equal(d.timetable, null);
    assert.match(d.note, /fixed interval/i);
    return "M13 mode=interval, timetable=null, explanatory note present";
  });
  await sleep(250);

  await test("bus_refresh_lines (two (line,stop) pairs JSON + single pair Markdown)", async () => {
    const s9 = detail94.stations.find((s) => s.order === 9);
    const s33 = detail94.stations.find((s) => s.order === 33);
    const pair9 = `0592-94-1,${s9.sId},,9`;
    const pair33 = `0592-94-1,${s33.sId},,33`;
    const d = okJson(await call("bus_refresh_lines", { city_id: "036", line_stn: `${pair9};${pair33}`, response_format: "json" }));
    assert.equal(d.lines.length, 2);
    assert.ok(d.lines.every((li) => li.line.lineId === "0592-94-1" && Array.isArray(li.buses)));
    assert.ok(d.lines.some((li) => li.buses.length > 0), "expected live buses on at least one anchor");
    okMarkdown(await call("bus_refresh_lines", { city_id: "036", line_stn: pair9, response_format: "markdown" }), /# Refresh \(1 lines\)/);
    return d.lines.map((li) => `${li.buses.length} bus(es)`).join(" / ");
  });
  await sleep(250);

  const planArgs = {
    city_id: "036",
    origin_name: "软件园二期", origin_lat: "24.48793", origin_lng: "118.181621",
    dest_name: "厦门北站", dest_lat: "24.636358", dest_lng: "118.074055",
  };
  await test("bus_plan_transit (strategies 0/1/2/3 JSON + Markdown)", async () => {
    const results = {};
    for (const strategy of ["0", "1", "2", "3"]) {
      const d = okJson(await call("bus_plan_transit", { ...planArgs, strategy, response_format: "json" }));
      assert.ok(d.plans.length > 0, `no plans for strategy ${strategy}`);
      for (const p of d.plans) {
        assert.equal(typeof p.transitCount, "number");
        assert.equal(p.transfers, Math.max(0, p.transitCount - 1), "transfers must be rides - 1");
        assert.ok(Array.isArray(p.segments));
      }
      results[strategy] = d;
      await sleep(250);
    }
    assert.deepEqual(results["1"].plans.map((p) => p.transitCount), [...results["1"].plans.map((p) => p.transitCount)].sort((a, b) => a - b));
    assert.deepEqual(results["2"].plans.map((p) => p.walkingDistance), [...results["2"].plans.map((p) => p.walkingDistance)].sort((a, b) => a - b));
    assert.deepEqual(results["3"].plans.map((p) => p.duration), [...results["3"].plans.map((p) => p.duration)].sort((a, b) => a - b));
    assert.ok(results["0"].plans.some((p) => p.segments.some((s) => s.type === "bus" && s.lineType === 1)), "recommended strategy should include a metro plan");
    const md = okMarkdown(await call("bus_plan_transit", { ...planArgs, strategy: "0", response_format: "markdown" }), /# Transit plans/);
    assert.match(md, /rides: \d+, transfers: \d+/);
    const best = results["0"].plans[0];
    return `${results["0"].plans.length} plans; recommended best=${Math.round(best.duration / 60)}min, rides=${best.transitCount}, transfers=${best.transfers}; strategy3 note=${Boolean(results["3"].note)}`;
  });

  const missing = tools.map((t) => t.name).filter((n) => !calledTools.has(n));
  await test("all 15 advertised tools were exercised", async () => {
    assert.deepEqual(missing, []);
    return [...calledTools].join(", ");
  });
} finally {
  await client.close();
}

if (failures > 0) {
  console.error(`\n${failures} live test(s) failed`);
  process.exitCode = 1;
} else {
  console.log(`\nAll live smoke checks passed (${calledTools.size}/15 tools exercised).`);
}
