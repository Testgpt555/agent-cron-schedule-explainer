(function () {
  "use strict";
  var L = window.CronLogic;
  var $ = function (id) { return document.getElementById(id); };

  var state = { parsed: null, runs: [] };

  function show(id, on) { $(id).hidden = !on; }

  function renderFields(parsed) {
    var body = $("fieldsBody");
    body.innerHTML = "";
    parsed.fields.forEach(function (f) {
      var tr = document.createElement("tr");
      var badgeClass = f.status === "ok" ? "ok" : (f.status === "warn" ? "warn" : "err");
      tr.innerHTML = "<td>" + f.label + "</td><td><code>" + escapeHtml(f.raw) + "</code></td>" +
        "<td><span class='badge " + badgeClass + "'>" + f.status + "</span></td>" +
        "<td>" + escapeHtml(f.detail) + "</td>";
      body.appendChild(tr);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function renderRuns(runs) {
    var list = $("nextList");
    list.innerHTML = "";
    if (!runs.length) {
      var li = document.createElement("li");
      li.textContent = "No upcoming runs found within 5 years.";
      list.appendChild(li);
      return;
    }
    runs.forEach(function (d) {
      var li = document.createElement("li");
      li.textContent = d.toLocaleString();
      list.appendChild(li);
    });
  }

  function parse() {
    var expr = $("expr").value;
    var parsed = L.parseCron(expr);
    state.parsed = parsed;
    var errEl = $("error");
    if (!parsed.ok) {
      errEl.textContent = parsed.error;
      errEl.hidden = false;
      show("descCard", false);
      show("fieldsCard", parsed.fields.length > 0);
      if (parsed.fields.length) renderFields(parsed);
      show("nextCard", false);
      show("targetCard", false);
      return;
    }
    errEl.hidden = true;
    $("description").textContent = L.describe(parsed);
    show("descCard", true);
    renderFields(parsed);
    show("fieldsCard", true);
    var now = new Date();
    state.runs = L.nextRuns(parsed, now, 10);
    $("tzLabel").textContent = "(" + (Intl.DateTimeFormat().resolvedOptions().timeZone || "local") + ")";
    renderRuns(state.runs);
    show("nextCard", true);
    show("targetCard", true);
    $("targetResult").textContent = "";
    $("targetResult").className = "target-result";
  }

  function checkTarget() {
    var val = $("target").value;
    var out = $("targetResult");
    if (!val) {
      out.textContent = "Pick a target date and time first.";
      out.className = "target-result";
      return;
    }
    var d = new Date(val);
    if (isNaN(d.getTime())) {
      out.textContent = "That date could not be parsed.";
      out.className = "target-result";
      return;
    }
    var hit = L.matchesDate(state.parsed, d);
    out.textContent = hit
      ? "Yes — the job would run at " + d.toLocaleString() + "."
      : "No — the job would not run at " + d.toLocaleString() + ".";
    out.className = "target-result " + (hit ? "yes" : "no");
  }

  function exportCSV() {
    if (!state.runs.length) return;
    var csv = L.toCSV(state.runs);
    var blob = new Blob([csv], { type: "text/csv" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "cron-next-runs.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  $("parseBtn").addEventListener("click", parse);
  $("expr").addEventListener("keydown", function (e) { if (e.key === "Enter") parse(); });
  $("checkBtn").addEventListener("click", checkTarget);
  $("csvBtn").addEventListener("click", exportCSV);

  parse();
})();
