import assert from "node:assert/strict";
import { reshape, renderPlan } from "../server/dist/tools/transit.js";

const bus = (name) => ({ bus: { buslines: [{ name, lineType: 0 }] } });
const raw = {
  route: {
    origin: "o",
    destination: "d",
    distance: 1000,
    transits: [
      // Upstream `cc` = number of transit rides, not the number of transfers.
      { duration: 3600, walking_distance: 900, distance: 1000, cc: 3, tag: "", segments: [bus("A"), bus("B"), bus("C")] },
      { duration: 4000, walking_distance: 700, distance: 1100, cc: 2, tag: "", segments: [bus("D"), bus("E")] },
      { duration: 3000, walking_distance: 1200, distance: 1200, cc: 1, tag: "直达", segments: [bus("F")] },
    ],
  },
};

const recommended = reshape(raw, "0");
assert.deepEqual(recommended.plans.map((p) => p.transitCount), [3, 2, 1], "strategy 0 keeps upstream order");
assert.deepEqual(recommended.plans.map((p) => p.transfers), [2, 1, 0], "transfers = rides - 1, direct trip = 0 transfers");

const fewest = reshape(raw, "1");
assert.deepEqual(fewest.plans.map((p) => p.transitCount), [1, 2, 3], "strategy 1 sorted by fewest rides/transfers");
const leastWalk = reshape(raw, "2");
assert.deepEqual(leastWalk.plans.map((p) => p.walkingDistance), [700, 900, 1200], "strategy 2 sorted by least walking");
const fastest = reshape(raw, "3");
assert.deepEqual(fastest.plans.map((p) => p.duration), [3000, 3600, 4000], "strategy 3 sorted by shortest duration");

const md = renderPlan(fewest);
assert.match(md, /rides: 1, transfers: 0/);
assert.match(md, /直达/);
assert.doesNotMatch(md, /transfers: 1\b[^\n]*\n[^\n]*## Plan 2[^\n]*\n[^\n]*rides: 1/);

console.log("transit regression tests passed");
