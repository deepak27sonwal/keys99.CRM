// Click any money chip (the KPI tiles and amount boxes) to hide or show every amount on the page. Amounts start hidden; the choice is remembered in this browser.
// One shared script masks the tiles after each page draws, so every page's own renderer stays untouched.
(function () {
  "use strict";
  if (window.MoneyChips) return;
  var KEY = "k99.hideMoney", MASK = "₹ ••••";
  var SEL = ".kpi .val, .kpi .sub-l, .bc .box b, .tm-target b, .pp-val b, .legend-l b, .pc-sum dd";
  var HOST = ".kpi, .box, .pp-val, .tm-target > div, .legend-l li, .pc-sum dl > *";
  var hidden = true; try { hidden = localStorage.getItem(KEY) !== "0"; } catch (e) { /* storage unavailable: stay hidden */ }
  var busy = false, queued = false, obs = null;

  function apply(el) {
    if (el.dataset.money == null) { if (!/₹/.test(el.textContent)) return; el.dataset.money = el.innerHTML; }
    var host = el.closest(HOST) || el;
    if (!host.classList.contains("money-host")) { host.classList.add("money-host"); host.setAttribute("role", "button"); host.setAttribute("tabindex", "0"); host.setAttribute("title", "Click to show / hide amounts"); }
    host.setAttribute("aria-pressed", hidden ? "true" : "false"); host.dataset.hidden = hidden ? "1" : "0";
    if (hidden) { if (el.textContent !== MASK) el.textContent = MASK; } else if (el.innerHTML !== el.dataset.money) el.innerHTML = el.dataset.money;
  }
  function sweep() {
    queued = false; var page = document.getElementById("page"); if (!page) return;
    busy = true; try { page.querySelectorAll(SEL).forEach(apply); } finally { busy = false; if (obs) obs.takeRecords(); }
  }
  function schedule() { if (busy || queued) return; queued = true; requestAnimationFrame(sweep); }
  function toggle() { hidden = !hidden; try { localStorage.setItem(KEY, hidden ? "1" : "0"); } catch (e) { /* not remembered */ } sweep(); }

  document.addEventListener("click", function (e) { var h = e.target.closest && e.target.closest(".money-host"); if (!h || e.target.closest("a,button,input,select,textarea")) return; toggle(); });
  document.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("money-host")) { e.preventDefault(); toggle(); } });

  function start() {
    var page = document.getElementById("page"); if (!page) { setTimeout(start, 100); return; }
    obs = new MutationObserver(schedule); obs.observe(page, { childList: true, subtree: true }); sweep();
  }
  window.MoneyChips = { toggle: toggle, isHidden: function () { return hidden; } };
  start();
})();
