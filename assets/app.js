/* UI glue. No arithmetic here — all math lives in logic.js. */
(function () {
  "use strict";
  var L = window.CronLogic;

  var exprEl = document.getElementById("expr");
  var explainBtn = document.getElementById("explain");
  var errorEl = document.getElementById("error");
  var resultEl = document.getElementById("result");
  var descEl = document.getElementById("description");
  var breakdownBody = document.querySelector("#breakdown tbody");
  var warningsEl = document.getElementById("warnings");
  var nextEl = document.getElementById("next");
  var tzEl = document.getElementById("tz");
  var csvBtn = document.getElementById("csv");

  var lastRuns = [];

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.hidden = false;
    resultEl.hidden = true;
  }

  function clearError() {
    errorEl.hidden = true;
    errorEl.textContent = "";
  }

  function kindTag(kind) {
    var map = {wild:"wild", step:"step", list:"list", range:"range", single:"single"};
    var label = map[kind] || kind;
    return '<span class="tag ' + label + '">' + label + '</span>';
  }

  function renderBreakdown(parsed) {
    breakdownBody.innerHTML = "";
    var defs = L.FIELD_DEFS;
    for (var i = 0; i < defs.length; i++) {
      var def = defs[i];
      var field = parsed.fields[def.name];
      if (!field) continue;
      var tr = document.createElement("tr");
      var vals = Object.keys(field.values).map(Number).sort(function (a, b) { return a - b; });
      var shown = vals.length > 12 ? vals.slice(0, 12).join(",") + " … (" + vals.length + ")" : vals.join(",");
      tr.innerHTML =
        "<td>" + def.name + "</td>" +
        "<td class=\"mono\">" + escapeHtml(field.raw) + "</td>" +
        "<td>" + kindTag(field.kind) + "</td>" +
        "<td class=\"mono\">" + escapeHtml(shown) + "</td>";
      breakdownBody.appendChild(tr);
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }

  function renderWarnings(list) {
    warningsEl.innerHTML = "";
    if (!list.length) {
      var li = document.createElement("li");
      li.className = "none";
      li.textContent = "No warnings.";
      warningsEl.appendChild(li);
      return;
    }
    for (var i = 0; i < list.length; i++) {
      var item = document.createElement("li");
      item.textContent = list[i];
      warningsEl.appendChild(item);
    }
  }

  function renderNext(runs) {
    nextEl.innerHTML = "";
    if (!runs.length) {
      var li = document.createElement("li");
      li.textContent = "No upcoming runs found within the search window.";
      nextEl.appendChild(li);
      return;
    }
    for (var i = 0; i < runs.length; i++) {
      var item = document.createElement("li");
      item.textContent = L.isoLocal(runs[i]);
      nextEl.appendChild(item);
    }
  }

  function explain() {
    clearError();
    var parsed = L.parse(exprEl.value);
    if (!parsed.ok) { showError(parsed.error); return; }

    descEl.textContent = L.describe(parsed);
    renderBreakdown(parsed);
    renderWarnings(L.warnings(parsed));

    var now = new Date();
    lastRuns = L.nextRuns(parsed, now, 10);
    renderNext(lastRuns);

    tzEl.textContent = "(" + (Intl.DateTimeFormat().resolvedOptions().timeZone || "local") + ")";
    resultEl.hidden = false;
  }

  function downloadCSV() {
    if (!lastRuns.length) return;
    var csv = L.toCSV(lastRuns);
    var blob = new Blob([csv], {type:"text/csv"});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "cron-next-runs.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  explainBtn.addEventListener("click", explain);
  exprEl.addEventListener("keydown", function (e) { if (e.key === "Enter") explain(); });
  csvBtn.addEventListener("click", downloadCSV);

  explain();
})();
