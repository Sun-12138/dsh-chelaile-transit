import assert from "node:assert/strict";
import { reshapeLineRealtime, renderLineRealtime } from "../server/dist/tools/lines.js";

const raw = {
  line: { lineId: "0592-94-1", name: "94", direction: 1, endSn: "软件园" },
  targetOrder: 33,
  realData: true,
  buses: [
    {
      busId: "闽D07160D", order: 13, lat: 24.516, lng: 118.12, speed: 5, capacity: 0,
      distanceToWaitStn: 11338,
      travels: [{ travelTime: 2389, arrivalTime: 1798017000000, recommTip: "17:12" }],
    },
    {
      busId: "闽D06007D", order: 28, lat: 24.489, lng: 118.153, speed: 11, capacity: 1,
      distanceToWaitStn: 3246,
      travels: [{ travelTime: 674, arrivalTime: 1798015600000, recommTip: "16:44" }],
    },
    {
      busId: "闽D00000D", order: 5, lat: 24.52, lng: 118.1, speed: 2, capacity: 0,
      travels: [{ travelTime: -1, arrivalTime: -1 }],
    },
  ],
};

const d = reshapeLineRealtime(raw);
assert.equal(d.buses.length, 3);
assert.equal(d.buses[0].eta.displayTime, "17:12");
assert.equal(d.buses[1].eta.travelTime, 674, "a second approaching bus can also carry an ETA");
assert.equal(d.buses[2].eta, null, "a bus without an upstream travel prediction keeps null ETA");
assert.match(d.note, /Multiple approaching buses/);

const md = renderLineRealtime(d);
assert.match(md, /闽D07160D[^\n]*ETA 40min \(17:12\)/);
assert.match(md, /闽D06007D[^\n]*ETA 11min \(16:44\)/);
assert.match(md, /闽D00000D[^\n]*ETA —/);

console.log("line realtime regression tests passed");
