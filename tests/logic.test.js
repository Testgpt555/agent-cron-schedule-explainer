"use strict";
var assert = require("assert");
var L = require("../assets/logic.js");

var checks = 0;
function ok(cond, msg) { assert.ok(cond, msg); checks++; }
function eq(a, b, msg) { assert.strictEqual(a, b, msg); checks++; }

// --- Adversarial fixtures first ---

// Empty / whitespace
ok(!L.parse("").ok, "empty expression rejected");
ok(!L.parse("   ").ok, "whitespace expression rejected");

// Wrong field count
ok(!L.parse("* * * *").ok, "4 fields rejected");
ok(!L.parse("* * * * * * *").ok, "7 fields rejected");

// Invalid values
ok(!L.parse("60 * * * *").ok, "minute 60 rejected");
ok(!L.parse("* 24 * * *").ok, "hour 24 rejected");
ok(!L.parse("* * 0 * *").ok, "day-of-month 0 rejected");
ok(!L.parse("* * * 13 *").ok, "month 13 rejected");
ok(!L.parse("* * * * 7").ok, "day-of-week 7 rejected");

// Invalid ranges
ok(!L.parse("10-5 * * * *").ok, "reversed range rejected");
ok(!L.parse("*/0 * * * *").ok, "zero step rejected");
ok(!L.parse("*/x * * * *").ok, "non-numeric step rejected");

// --- Basic parsing ---
var p = L.parse("*/15 9-17 * * 1-5");
ok(p.ok, "valid 5-field parses");
eq(p.hasYear, false, "5-field has no year");
ok(p.fields.minute.values[0], "minute 0 included");
ok(p.fields.minute.values[15], "minute 15 included");
ok(p.fields.minute.values[30], "minute 30 included");
ok(p.fields.minute.values[45], "minute 45 included");
ok(!p.fields.minute.values[1], "minute 1 excluded");
ok(p.fields.hour.values[9], "hour 9 included");
ok(p.fields.hour.values[17], "hour 17 included");
ok(!p.fields.hour.values[18], "hour 18 excluded");
ok(p.fields["day-of-week"].values[1], "Monday included");
ok(p.fields["day-of-week"].values[5], "Friday included");
ok(!p.fields["day-of-week"].values[6], "Saturday excluded");

// 6-field with year
var p6 = L.parse("0 0 1 1 * 2030");
ok(p6.ok, "valid 6-field parses");
eq(p6.hasYear, true, "6-field has year");
ok(p6.fields.year.values[2030], "year 2030 included");

// Names
var pn = L.parse("0 0 * JAN-MAR MON");
ok(pn.ok, "names parse");
ok(pn.fields.month.values[1], "JAN -> 1");
ok(pn.fields.month.values[3], "MAR -> 3");
ok(pn.fields["day-of-week"].values[1], "MON -> 1");

// Lists
var pl = L.parse("1,2,3 * * * *");
ok(pl.ok, "list parses");
ok(pl.fields.minute.values[1] && pl.fields.minute.values[2] && pl.fields.minute.values[3], "list values present");
eq(pl.fields.minute.kind, "list", "list kind");

// --- Description ---
var d = L.describe(L.parse("0 9 * * 1-5"));
ok(typeof d === "string" && d.length > 0, "description non-empty");
ok(d.indexOf("minute 0") !== -1, "description mentions minute");

// --- Warnings ---
var w = L.warnings(L.parse("0 0 1 * 1"));
ok(w.length >= 1, "dom+dow both set warns");
var w2 = L.warnings(L.parse("0 0 * * *"));
eq(w2.length, 0, "plain schedule has no warnings");

// --- matches ---
var pm = L.parse("30 12 * * *");
var dt = new Date(2024, 0, 15, 12, 30, 0);
ok(L.matches(pm, dt), "matches noon:30");
var dt2 = new Date(2024, 0, 15, 12, 31, 0);
ok(!L.matches(pm, dt2), "does not match noon:31");

// --- nextRuns ---
var pn2 = L.parse("0 0 * * *");
var from = new Date(2024, 0, 1, 0, 0, 0);
var runs = L.nextRuns(pn2, from, 3);
eq(runs.length, 3, "three next runs found");
eq(runs[0].getDate(), 2, "first run is next day");
eq(runs[0].getHours(), 0, "first run at midnight");

// --- CSV ---
var csv = L.toCSV(runs);
ok(csv.indexOf("index,iso_local,epoch_ms") === 0, "csv header");
eq(csv.split("\n").length, 4, "csv has header + 3 rows");

// --- isoLocal ---
eq(L.isoLocal(new Date(2024, 0, 5, 3, 4, 5)), "2024-01-05T03:04:05", "isoLocal format");

console.log("ok - " + checks + " checks passed");
