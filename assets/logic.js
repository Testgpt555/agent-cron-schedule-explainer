/* Pure cron logic. No DOM, no timers, no I/O. */
(function (root) {
  "use strict";

  var MONTH_NAMES = { jan:1, feb:2, mar:3, apr:4, may:5, jun:6, jul:7, aug:8, sep:9, oct:10, nov:11, dec:12 };
  var DOW_NAMES = { sun:0, mon:1, tue:2, wed:3, thu:4, fri:5, sat:6 };

  var FIELDS = [
    { key: "minute", label: "Minute", min: 0, max: 59, names: null },
    { key: "hour", label: "Hour", min: 0, max: 23, names: null },
    { key: "dom", label: "Day of month", min: 1, max: 31, names: null },
    { key: "month", label: "Month", min: 1, max: 12, names: MONTH_NAMES },
    { key: "dow", label: "Day of week", min: 0, max: 6, names: DOW_NAMES }
  ];

  function resolveName(token, names) {
    if (!names) return null;
    var lower = token.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(names, lower)) return names[lower];
    return null;
  }

  function parseNumber(token, field) {
    var named = resolveName(token, field.names);
    if (named !== null) return named;
    if (!/^\d+$/.test(token)) return null;
    var n = parseInt(token, 10);
    if (n < field.min || n > field.max) return null;
    return n;
  }

  // Parse one field into { values:Set, status, detail, raw }
  function parseField(raw, field) {
    var result = { key: field.key, label: field.label, raw: raw, values: [], status: "ok", detail: "" };
    if (raw === undefined || raw === null || raw === "") {
      result.status = "err";
      result.detail = "Missing field.";
      return result;
    }
    var parts = raw.split(",");
    var set = {};
    var warnings = [];
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i].trim();
      if (part === "") {
        result.status = "err";
        result.detail = "Empty list item.";
        return result;
      }
      var stepSplit = part.split("/");
      if (stepSplit.length > 2) {
        result.status = "err";
        result.detail = "Too many '/' in \"" + part + "\".";
        return result;
      }
      var base = stepSplit[0];
      var step = null;
      if (stepSplit.length === 2) {
        if (!/^\d+$/.test(stepSplit[1])) {
          result.status = "err";
          result.detail = "Bad step in \"" + part + "\".";
          return result;
        }
        step = parseInt(stepSplit[1], 10);
        if (step === 0) {
          result.status = "err";
          result.detail = "Step cannot be 0 in \"" + part + "\".";
          return result;
        }
      }
      var lo, hi;
      if (base === "*") {
        lo = field.min; hi = field.max;
      } else if (base.indexOf("-") !== -1) {
        var rangeParts = base.split("-");
        if (rangeParts.length !== 2) {
          result.status = "err";
          result.detail = "Bad range in \"" + part + "\".";
          return result;
        }
        lo = parseNumber(rangeParts[0], field);
        hi = parseNumber(rangeParts[1], field);
        if (lo === null || hi === null) {
          result.status = "err";
          result.detail = "Range out of bounds in \"" + part + "\".";
          return result;
        }
        if (lo > hi) {
          result.status = "err";
          result.detail = "Range start > end in \"" + part + "\".";
          return result;
        }
      } else {
        lo = parseNumber(base, field);
        if (lo === null) {
          result.status = "err";
          result.detail = "Invalid value \"" + base + "\".";
          return result;
        }
        hi = step !== null ? field.max : lo;
      }
      var stride = step !== null ? step : 1;
      for (var v = lo; v <= hi; v += stride) {
        set[v] = true;
      }
    }
    var values = Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
    if (values.length === 0) {
      result.status = "err";
      result.detail = "No values produced.";
      return result;
    }
    result.values = values;
    if (warnings.length) {
      result.status = "warn";
      result.detail = warnings.join(" ");
    } else {
      result.detail = values.length + " value" + (values.length === 1 ? "" : "s") + ": " + summarize(values);
    }
    return result;
  }

  function summarize(values) {
    if (values.length <= 8) return values.join(", ");
    return values.slice(0, 8).join(", ") + ", …";
  }

  function parseCron(expr) {
    var out = { ok: false, error: null, fields: [], expr: expr };
    if (typeof expr !== "string" || expr.trim() === "") {
      out.error = "Expression is empty.";
      return out;
    }
    var tokens = expr.trim().split(/\s+/);
    if (tokens.length !== 5) {
      out.error = "Expected 5 fields, got " + tokens.length + ".";
      return out;
    }
    var parsed = [];
    for (var i = 0; i < FIELDS.length; i++) {
      var f = parseField(tokens[i], FIELDS[i]);
      parsed.push(f);
      if (f.status === "err") {
        out.fields = parsed;
        out.error = f.label + ": " + f.detail;
        return out;
      }
    }
    out.fields = parsed;
    out.ok = true;
    return out;
  }

  function fieldMap(parsed) {
    var m = {};
    for (var i = 0; i < parsed.fields.length; i++) m[parsed.fields[i].key] = parsed.fields[i];
    return m;
  }

  function matchesDate(parsed, date) {
    if (!parsed || !parsed.ok) return false;
    var m = fieldMap(parsed);
    var minute = date.getMinutes();
    var hour = date.getHours();
    var dom = date.getDate();
    var month = date.getMonth() + 1;
    var dow = date.getDay();
    if (m.minute.values.indexOf(minute) === -1) return false;
    if (m.hour.values.indexOf(hour) === -1) return false;
    if (m.month.values.indexOf(month) === -1) return false;
    // Standard cron: if both DOM and DOW are restricted, either may match.
    var domRestricted = m.dom.raw !== "*";
    var dowRestricted = m.dow.raw !== "*";
    var domMatch = m.dom.values.indexOf(dom) !== -1;
    var dowMatch = m.dow.values.indexOf(dow) !== -1;
    if (domRestricted && dowRestricted) {
      if (!domMatch && !dowMatch) return false;
    } else {
      if (!domMatch || !dowMatch) return false;
    }
    return true;
  }

  function nextRuns(parsed, fromDate, count) {
    var results = [];
    if (!parsed || !parsed.ok) return results;
    var d = new Date(fromDate.getTime());
    d.setSeconds(0, 0);
    d.setMinutes(d.getMinutes() + 1);
    var guard = 0;
    var limit = 60 * 24 * 366 * 5; // 5 years of minutes
    while (results.length < count && guard < limit) {
      if (matchesDate(parsed, d)) results.push(new Date(d.getTime()));
      d.setMinutes(d.getMinutes() + 1);
      guard++;
    }
    return results;
  }

  function describe(parsed) {
    if (!parsed || !parsed.ok) return "Invalid expression.";
    var m = fieldMap(parsed);
    var parts = [];
    parts.push("At " + describeTime(m.minute, m.hour));
    parts.push(describeDay(m.dom, m.dow));
    parts.push(describeMonth(m.month));
    return parts.join(", ") + ".";
  }

  function describeTime(minute, hour) {
    var minStr;
    if (minute.raw === "*") minStr = "every minute";
    else if (minute.values.length === 1) minStr = "minute " + minute.values[0];
    else minStr = "minutes " + summarize(minute.values);
    var hourStr;
    if (hour.raw === "*") hourStr = "every hour";
    else if (hour.values.length === 1) hourStr = "hour " + hour.values[0];
    else hourStr = "hours " + summarize(hour.values);
    return minStr + " of " + hourStr;
  }

  function describeDay(dom, dow) {
    var domAll = dom.raw === "*";
    var dowAll = dow.raw === "*";
    if (domAll && dowAll) return "every day";
    if (!domAll && dowAll) return "on day(s) " + summarize(dom.values) + " of the month";
    if (domAll && !dowAll) return "on " + dow.values.map(function (d) { return ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d]; }).join(", ");
    return "on day(s) " + summarize(dom.values) + " of the month or " + dow.values.map(function (d) { return ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d]; }).join(", ");
  }

  function describeMonth(month) {
    if (month.raw === "*") return "every month";
    var names = ["","January","February","March","April","May","June","July","August","September","October","November","December"];
    return "in " + month.values.map(function (v) { return names[v]; }).join(", ");
  }

  function toCSV(runs) {
    var lines = ["index,iso_local,epoch_ms"];
    for (var i = 0; i < runs.length; i++) {
      var d = runs[i];
      var pad = function (n) { return (n < 10 ? "0" : "") + n; };
      var iso = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":00";
      lines.push((i + 1) + "," + iso + "," + d.getTime());
    }
    return lines.join("\n");
  }

  var api = {
    parseCron: parseCron,
    parseField: parseField,
    matchesDate: matchesDate,
    nextRuns: nextRuns,
    describe: describe,
    toCSV: toCSV,
    FIELDS: FIELDS
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CronLogic = api;
  }
})(typeof window !== "undefined" ? window : null);
