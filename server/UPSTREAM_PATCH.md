# Local patch to chelaile-mcp-server 1.1.0

Upstream: `chelaile-mcp-server@1.1.0` (MIT, Copyright (c) 2026 Jan Liu),
<https://www.npmjs.com/package/chelaile-mcp-server>.

This directory is a vendored copy of the package's `dist/` files. The
following files were edited for the DSH plugin:

```text
dist/tools/lines.js   reshapeTimetable(), renderTimetable()
                      ETA note / realtime and bus-list descriptions
dist/tools/lines.d.ts optional type fields for timetable metadata
dist/tools/transit.js rides/transfers semantics, strategy ordering, docs
dist/types.d.ts       optional TransitPlan.transfers declaration
```

## Defect

The upstream H5 endpoint `bus/line!preStartTimetableNew.action` returns the
departure prediction as a nested object:

```json
{
  "timeTableType": 1,
  "timetable": {
    "depTitle": "首站发车预测",
    "depDesc": "...预测仅供参考...",
    "timetable": [
      {
        "fTime": "06:25",
        "eTime": "10:00",
        "depIntervalTips": "11分钟/班",
        "schedules": [{ "time": "06:25" }, { "time": "06:37" }],
        "times": ["06:25", "06:37"],
        "forecastDesc": "下一班预计15:38从首站发车"
      }
    ]
  }
}
```

Original 1.1.0 `reshapeTimetable()` did
`Array.isArray(raw.timetable) ? raw.timetable : null`, so it discarded the
whole object and advertised `mode: "scheduled"` with `timetable: null`.

## Fix

- Accept the legacy array shape unchanged.
- When `raw.timetable` is an object with a nested `timetable[]`, read each
  group's `schedules[].time` values verbatim (falling back to `times[]` only
  when `schedules` is absent). Never interpolate from `depInterval`.
- Expose the flattened per-trip array as `timetable[]` (`{time, from, to,
  depIntervalTips?, forecastDesc?}`) so the original count/renderer contract
  works and consumers can enumerate departures directly.
- Preserve `timetableGroups[]` (time bands plus exact times) and `prediction`
  (`title`, `disclaimer`, `nearDepTime`, `nextDepartureForecast`).
- Render the upstream prediction label and grouped times in Markdown mode.

Regression coverage: `tests/timetable.test.mjs` (run `npm test` from the
plugin root). Live verification on 2026-12-23 returned 71 predicted departures
for 39 路 嘉园路→软件园 and 72 for 软件园→嘉园路, with the same times as the
raw upstream response.

To rebase on a newer upstream release, copy its `dist/` here and reapply the
same semantics to `reshapeTimetable()` and `renderTimetable()`.

## Transit plan fixes (2026-12-23 live QA)

1. `plan.cc` is the number of transit rides (bus/metro legs), not the number
   of transfers. The original Markdown renderer printed it as `transfers`,
   so a direct trip (`cc=1`) was shown as one transfer. `reshape()` now emits
   `transitCount` (rides, unchanged) plus `transfers = max(0, transitCount - 1)`;
   `renderPlan()` prints both.
2. The upstream `strategy=1|2|3` flag did not return candidates in the
   documented ranking order. `reshape()` now sorts:
   - strategy 1: `transitCount` asc, then duration, then walking distance
   - strategy 2: `walkingDistance` asc, then duration, then transitCount
   - strategy 3: `duration` asc, then walking distance, then transitCount
   Strategy 0 keeps the upstream recommendation order.

Regression: `tests/transit.test.mjs`.

## Realtime ETA wording fix (2026-12-23 live QA)

Live checks at target orders 16/20/28/33 showed that several buses still
approaching the target can each carry a non-null `eta`; buses that already
passed the target (or are dwelling at it) may have `eta: null`. The original
note/description incorrectly said only the nearest bus ever receives an ETA
and that every farther bus is null. Updated `reshapeLineRealtime().note`, the
`bus_get_line_realtime` description/example, and the `bus_list_line_buses`
title/description. No data-shape change.

Regression: `tests/lines.test.mjs`.

## Upstream data limitations observed (not patched)

- `line!lineRoute.action` for 94路 returns 32 `stopOrder` markers while line
  detail has 33 stations. Raw `route` itself stops marker numbering at 32;
  the final coordinate is present without `stopOrder`, and raw `stations`
  is a separate BD-09 list. The adapter keeps raw markers only.
- Interval lines (e.g. B1, M13) return `timeTableType: 2`, no per-trip times;
  `bus_get_timetable` returns `mode: "interval"`, `timetable: null`.
- The upstream strategy flag ordering issue is normalized locally as above;
  recommended strategy 0 still keeps upstream ordering.
