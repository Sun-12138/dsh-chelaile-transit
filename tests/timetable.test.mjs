import assert from "node:assert/strict";
import { reshapeTimetable, renderTimetable } from "../server/dist/tools/lines.js";

const line = { lineId: "demo-1", name: "D1", direction: 1, startSn: "首站", endSn: "末站" };

// Regression: upstream 1.1.0 returns a nested object here, not an array.
const nested = {
  line,
  timeTableType: 1,
  timetable: {
    depTitle: "首站发车预测",
    depDesc: "发车预测仅供参考，请注意提前候车",
    nearDepTime: "0",
    timetable: [
      {
        fTime: "06:25",
        eTime: "10:00",
        depInterval: 12,
        depIntervalTips: "12分钟/班",
        // schedules[].time must win over the parallel times[] array.
        schedules: [{ time: "06:25" }, { time: "06:37" }, { time: "06:49" }],
        times: ["99:99"],
      },
      {
        fTime: "10:00",
        eTime: "16:00",
        depInterval: 8,
        depIntervalTips: "8分钟/班",
        forecastDesc: "下一班预计15:38从首站发车",
        schedules: [{ time: "10:05" }, { time: "10:13" }],
        times: ["10:05", "10:13"],
      },
    ],
  },
};

const result = reshapeTimetable(nested);
assert.equal(result.mode, "scheduled");
assert.deepEqual(
  result.timetable.map((entry) => entry.time),
  ["06:25", "06:37", "06:49", "10:05", "10:13"],
);
assert.equal(result.timetable.length, 5, "must flatten schedules[].time without inventing trips");
assert.equal(result.timetable[0].from, "06:25");
assert.equal(result.timetable[3].forecastDesc, "下一班预计15:38从首站发车");
assert.equal(result.timetableGroups.length, 2);
assert.deepEqual(result.timetableGroups[0].times, ["06:25", "06:37", "06:49"]);
assert.equal(result.prediction.title, "首站发车预测");
assert.equal(result.prediction.disclaimer, "发车预测仅供参考，请注意提前候车");
assert.equal(result.prediction.nextDepartureForecast, "下一班预计15:38从首站发车");
assert.match(result.note, /never interpolated/i);

const markdown = renderTimetable(result);
assert.match(markdown, /首站发车预测/);
assert.match(markdown, /发车预测仅供参考，请注意提前候车/);
assert.match(markdown, /06:25、06:37、06:49/);
assert.match(markdown, /10:05、10:13/);
assert.doesNotMatch(markdown, /99:99/);

// The pre-existing array shape stays accepted.
const legacy = reshapeTimetable({ line, timeTableType: 1, timetable: [{ time: "07:00" }] });
assert.deepEqual(legacy.timetable, [{ time: "07:00" }]);
assert.equal(legacy.timetableGroups, undefined);
assert.equal(legacy.prediction, undefined);

// Missing timetable stays null.
assert.equal(reshapeTimetable({ line, timeTableType: 2, timetable: null }).timetable, null);

console.log("timetable regression tests passed");
