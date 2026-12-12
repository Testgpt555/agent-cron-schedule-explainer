"use strict";
var assert = require("assert");
var L = require("../assets/logic.js");

var checks = 0;
function ok(name, fn) {
  try {
    fn();
    checks++;
  } catch (e) {
    console.error("FAIL - " + name);
    console.error(e && e.stack ? e.stack : e);
    process.exit(1);
  }
}

// --- Adversarial parser fixtures first ---
ok("empty expression rejected", function () {
  var r = L.parseCron("");
  assert.strictEqual(r.ok, false);
  assert.ok(r.error);
});

ok("whitespace-only rejected", function () {
  var r = L.parseCron("   \t  ");
  assert.strictEqual(r.ok, false);
});

ok("wrong field count rejected", function () {
  var r = L.parseCron("* * * *");
  assert.strictEqual(r.ok, false);
  assert.ok(/5 fields/.test(r.error));
});

ok("too many fields rejected", function () {
  var r = L.parseCron("* * * * * *");
  assert.strictEqual(r.ok, false);
});

ok("out-of-range minute rejected", function () {
  var r = L.parseCron("60 * * * *");
  assert.strictEqual(r.ok, false);
});

ok("out-of-range hour rejected", function () {
  var r = L.parseCron("* 24 * * *");
  assert.strictEqual(r.ok, false);
});

ok("day-of-month 0 rejected", function () {
  var r = L.parseCron("* * 0 * *");
  assert.strictEqual(r.ok, false);
});

ok("month 13 rejected", function () {
  var r = L.parseCron("* * * 13 *");
  assert.strictEqual(r.ok, false);
});

ok("day-of-week 7 rejected", function () {
  var r = L.parseCron("* * * * 7");
  assert.strictEqual(r.ok, false);
});

ok("reversed range rejected", function () {
  var r = L.parseCron("10-5 * * * *");
  assert.strictEqual(r.ok, false);
});

ok("zero step rejected", function () {
  var r = L.parseCron("*/0 * * * *");
  assert.strictEqual(r.ok, false);
});

ok("non-numeric step rejected", function () {
  var r = L.parseCron("*/x * * * *");
  assert.strictEqual(r.ok, false);
});

ok("double slash rejected", function () {
  var r = L.parseCron("*/5/2 * * * *");
  assert.strictEqual(r.ok, false);
});

ok("empty list item rejected", function () {
  var r = L.parseCron("1,,2 * * * *");
  assert.strictEqual(r.ok, false);
});

ok("garbage token rejected", function () {
  var r = L.parseCron("abc * * * *");
  assert.strictEqual(r.ok, false);
});

ok("unknown month name rejected", function () {
  var r = L.parseCron("* * * foo *");
  assert.strictEqual(r.ok, false);
});

// --- Valid parsing ---
ok("basic every-minute parses", function () {
  var r = L.parseCron("* * * * *");
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.fields.length, 5);
});

ok("step expands correctly", function () {
  var r = L.parseCron("*/15 * * * *");
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.fields[0].values, [0, 15, 30, 45]);
});

ok("range parses", function () {
  var r = L.parseCron("0 9-11 * * *");
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.fields[1].values, [9, 10, 11]);
});

ok("list parses", function () {
  var r = L.parseCron("0 0 1,15 * *");
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.fields[2].values, [1, 15]);
});

ok("month names parse", function () {
  var r = L.parseCron("0 0 1 jan,jul *");
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.fields[3].values, [1, 7]);
});

ok("day names parse", function () {
  var r = L.parseCron("0 0 * * mon-fri");
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.fields[4].values, [1, 2, 3, 4, 5]);
});

// --- Matching ---
ok("matchesDate respects minute/hour", function () {
  var r = L.parseCron("30 14 * * *");
  var d = new Date(2024, 0, 15, 14, 30, 0);
  assert.strictEqual(L.matchesDate(r, d), true);
  var d2 = new Date(2024, 0, 15, 14, 31, 0);
  assert.strictEqual(L.matchesDate(r, d2), false);
});

ok("matchesDate weekday restriction", function () {
  var r = L.parseCron("0 0 * * 1");
  // 2024-01-15 is a Monday
  assert.strictEqual(L.matchesDate(r, new Date(2024, 0, 15, 0, 0, 0)), true);
  assert.strictEqual(L.matchesDate(r, new Date(2024, 0, 16, 0, 0, 0)), false);
});

ok("DOM or DOW semantics when both restricted", function () {
  var r = L.parseCron("0 0 1 * 1");
  // 2024-01-01 is a Monday (both match)
  assert.strictEqual(L.matchesDate(r, new Date(2024, 0, 1, 0, 0, 0)), true);
  // 2024-01-08 is a Monday (DOW matches, DOM does not)
  assert.strictEqual(L.matchesDate(r, new Date(2024, 0, 8, 0, 0, 0)), true);
  // 2024-02-01 is a Thursday (DOM matches, DOW does not)
  assert.strictEqual(L.matchesDate(r, new Date(2024, 1, 1, 0, 0, 0)), true);
  // 2024-02-02 is a Friday (neither)
  assert.strictEqual(L.matchesDate(r, new Date(2024, 1, 2, 0, 0, 0)), false);
});

// --- nextRuns ---
ok("nextRuns returns requested count", function () {
  var r = L.parseCron("*/15 * * * *");
  var runs = L.nextRuns(r, new Date(2024, 0, 1, 0, 0, 0), 10);
  assert.strictEqual(runs.length, 10);
  assert.strictEqual(runs[0].getMinutes(), 15);
  assert.strictEqual(runs[1].getMinutes(), 30);
});

ok("nextRuns is strictly increasing", function () {
  var r = L.parseCron("0 9 * * *");
  var runs = L.nextRuns(r, new Date(2024, 0, 1, 0, 0, 0), 5);
  for (var i = 1; i < runs.length; i++) {
    assert.ok(runs[i].getTime() > runs[i - 1].getTime());
  }
});

ok("nextRuns empty for invalid", function () {
  var r = L.parseCron("bad");
  assert.deepStrictEqual(L.nextRuns(r, new Date(), 10), []);
});

// --- describe ---
ok("describe returns a string", function () {
  var r = L.parseCron("*/15 9-17 * * 1-5");
  var s = L.describe(r);
  assert.strictEqual(typeof s, "string");
  assert.ok(s.length > 0);
  assert.ok(/every day|Monday|day/.test(s));
});

ok("describe invalid", function () {
  assert.strictEqual(L.describe(L.parseCron("nope")), "Invalid expression.");
});

// --- CSV ---
ok("toCSV has header and rows", function () {
  var r = L.parseCron("0 0 * * *");
  var runs = L.nextRuns(r, new Date(2024, 0, 1, 0, 0, 0), 3);
  var csv = L.toCSV(runs);
  var lines = csv.split("\n");
  assert.strictEqual(lines[0], "index,iso_local,epoch_ms");
  assert.strictEqual(lines.length, 4);
});

console.log("ok - " + checks + " checks passed");
