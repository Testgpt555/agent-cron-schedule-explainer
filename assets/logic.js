/* Pure cron parsing + scheduling logic. No DOM, no network. */
(function (root) {
  "use strict";

  var MONTH_NAMES = {JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUL:7,AUG:8,SEP:9,OCT:10,NOV:11,DEC:12};
  var DOW_NAMES = {SUN:0,MON:1,TUE:2,WED:3,THU:4,FRI:5,SAT:6};

  var FIELD_DEFS = [
    {name:"minute", min:0, max:59},
    {name:"hour", min:0, max:23},
    {name:"day-of-month", min:1, max:31},
    {name:"month", min:1, max:12, names:MONTH_NAMES},
    {name:"day-of-week", min:0, max:6, names:DOW_NAMES, dow:true},
    {name:"year", min:1970, max:2199, optional:true}
  ];

  function tokenize(expr) {
    if (typeof expr !== "string") return {error:"Expression must be a string."};
    var trimmed = expr.trim();
    if (!trimmed) return {error:"Expression is empty."};
    var parts = trimmed.split(/\s+/);
    if (parts.length !== 5 && parts.length !== 6) {
      return {error:"Expected 5 or 6 fields, got " + parts.length + "."};
    }
    return {fields: parts};
  }

  function parseValue(raw, def) {
    var s = raw;
    if (def.names) {
      var up = s.toUpperCase();
      if (Object.prototype.hasOwnProperty.call(def.names, up)) return def.names[up];
    }
    if (!/^\d+$/.test(s)) return null;
    var n = parseInt(s, 10);
    if (n < def.min || n > def.max) return null;
    return n;
  }

  // Parse one field into {values:Set, kind, error}
  function parseField(raw, def) {
    var kind = "single";
    var values = {};
    var pieces = raw.split(",");
    if (pieces.length > 1) kind = "list";

    for (var i = 0; i < pieces.length; i++) {
      var piece = pieces[i];
      if (piece === "") return {error:"Empty list item in " + def.name + "."};

      var step = null;
      var base = piece;
      var slash = piece.indexOf("/");
      if (slash !== -1) {
        base = piece.slice(0, slash);
        var stepStr = piece.slice(slash + 1);
        if (!/^\d+$/.test(stepStr)) return {error:"Invalid step in " + def.name + ": " + piece};
        step = parseInt(stepStr, 10);
        if (step <= 0) return {error:"Step must be positive in " + def.name + ": " + piece};
        if (kind === "single") kind = "step";
      }

      var lo, hi;
      if (base === "*" || base === "?") {
        lo = def.min; hi = def.max;
        if (kind === "single") kind = base === "?" ? "wild" : "wild";
      } else if (base.indexOf("-") !== -1) {
        var rp = base.split("-");
        if (rp.length !== 2) return {error:"Invalid range in " + def.name + ": " + piece};
        lo = parseValue(rp[0], def);
        hi = parseValue(rp[1], def);
        if (lo === null || hi === null) return {error:"Invalid range value in " + def.name + ": " + piece};
        if (lo > hi) return {error:"Range start greater than end in " + def.name + ": " + piece};
        if (kind === "single") kind = "range";
      } else {
        var v = parseValue(base, def);
        if (v === null) return {error:"Invalid value in " + def.name + ": " + piece};
        lo = v; hi = v;
      }

      var stride = step === null ? 1 : step;
      for (var x = lo; x <= hi; x += stride) values[x] = true;
    }

    return {values: values, kind: kind};
  }

  function parse(expr) {
    var tok = tokenize(expr);
    if (tok.error) return {ok:false, error:tok.error};
    var fields = tok.fields;
    var parsed = {};
    var count = fields.length;
    for (var i = 0; i < 6; i++) {
      var def = FIELD_DEFS[i];
      if (i >= count) { parsed[def.name] = null; continue; }
      var res = parseField(fields[i], def);
      if (res.error) return {ok:false, error:res.error};
      res.raw = fields[i];
      res.def = def;
      parsed[def.name] = res;
    }
    return {ok:true, fields:parsed, hasYear: count === 6};
  }

  function sortedKeys(obj) {
    return Object.keys(obj).map(Number).sort(function (a, b) { return a - b; });
  }

  function describe(parsed) {
    var f = parsed.fields;
    var parts = [];
    parts.push("At minute " + describeField(f.minute, "minute"));
    parts.push("past hour " + describeField(f.hour, "hour"));
    parts.push("on day-of-month " + describeField(f["day-of-month"], "dom"));
    parts.push("in month " + describeField(f.month, "month"));
    parts.push("on day-of-week " + describeField(f["day-of-week"], "dow"));
    if (parsed.hasYear && f.year) parts.push("in year " + describeField(f.year, "year"));
    return parts.join(", ") + ".";
  }

  function describeField(field, kind) {
    if (!field) return "every";
    var vals = sortedKeys(field.values);
    if (field.kind === "wild") return "every";
    if (field.kind === "step") {
      var step = detectStep(field);
      return "every " + step + (kind === "minute" ? " minutes" : kind === "hour" ? " hours" : "");
    }
    if (vals.length === 1) return String(vals[0]);
    return vals.join(",");
  }

  function detectStep(field) {
    var vals = sortedKeys(field.values);
    if (vals.length < 2) return 1;
    return vals[1] - vals[0];
  }

  function warnings(parsed) {
    var out = [];
    var f = parsed.fields;
    var dom = f["day-of-month"];
    var dow = f["day-of-week"];
    var domSet = dom && dom.kind !== "wild";
    var dowSet = dow && dow.kind !== "wild";
    if (domSet && dowSet) {
      out.push("Both day-of-month and day-of-week are restricted. Standard cron ORs them, so the schedule fires on either match — often not what you want.");
    }
    if (dom && dom.kind === "single" && sortedKeys(dom.values).length === 1) {
      var d = sortedKeys(dom.values)[0];
      if (d > 29) out.push("Day-of-month " + d + " does not exist in every month; some months will be skipped.");
    }
    if (parsed.hasYear && f.year) {
      var years = sortedKeys(f.year.values);
      if (years.length === 0) out.push("Year field matches no years; this expression will never fire.");
    }
    return out;
  }

  function matches(parsed, date) {
    var f = parsed.fields;
    if (!f.minute.values[date.getMinutes()]) return false;
    if (!f.hour.values[date.getHours()]) return false;
    if (!f.month.values[date.getMonth() + 1]) return false;
    var dom = f["day-of-month"];
    var dow = f["day-of-week"];
    var domMatch = !!dom.values[date.getDate()];
    var dowMatch = !!dow.values[date.getDay()];
    var domWild = dom.kind === "wild";
    var dowWild = dow.kind === "wild";
    var dayOk;
    if (domWild && dowWild) dayOk = true;
    else if (domWild) dayOk = dowMatch;
    else if (dowWild) dayOk = domMatch;
    else dayOk = domMatch || dowMatch;
    if (!dayOk) return false;
    if (parsed.hasYear && f.year) {
      if (!f.year.values[date.getFullYear()]) return false;
    }
    return true;
  }

  // Find next N fire times starting strictly after `from` (a Date).
  // Scans minute by minute up to a cap to avoid infinite loops.
  function nextRuns(parsed, from, count) {
    var results = [];
    var d = new Date(from.getTime());
    d.setSeconds(0, 0);
    d.setMinutes(d.getMinutes() + 1);
    var cap = 60 * 24 * 366 * 5; // 5 years of minutes
    var steps = 0;
    while (results.length < count && steps < cap) {
      if (matches(parsed, d)) results.push(new Date(d.getTime()));
      d.setMinutes(d.getMinutes() + 1);
      steps++;
    }
    return results;
  }

  function toCSV(dates) {
    var lines = ["index,iso_local,epoch_ms"];
    for (var i = 0; i < dates.length; i++) {
      var d = dates[i];
      lines.push((i + 1) + "," + isoLocal(d) + "," + d.getTime());
    }
    return lines.join("\n");
  }

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function isoLocal(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  var api = {
    parse: parse,
    describe: describe,
    warnings: warnings,
    matches: matches,
    nextRuns: nextRuns,
    toCSV: toCSV,
    isoLocal: isoLocal,
    FIELD_DEFS: FIELD_DEFS
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.CronLogic = api;
})(typeof window !== "undefined" ? window : this);
