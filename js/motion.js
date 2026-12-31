// Motion layer: keeps redraws steady (scroll, focus), eases view changes, counts KPI numbers up, calms charts, and provides skeleton loaders.
// Everything is off for people who prefer reduced motion. Loaded after util.js; wraps the global render().
(function () {
  const reduced = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const SCROLLERS = ".table-wrap,.vlist,.kb-body,.kb,.up-list,.sv-pop-box,[data-keep-scroll]";

  // ---- was this redraw caused by switching a tab / view / period? (only those animate) ----
  let switched = false, timer = 0;
  const mark = () => { switched = true; clearTimeout(timer); timer = setTimeout(() => (switched = false), 500); };
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-view],[data-tab],[data-mode],[data-fx-trigger],.pill,.tabs-pill button,.seg button")) mark(); }, true);
  document.addEventListener("change", (e) => { if (e.target.matches && e.target.matches("select")) mark(); }, true);

  // ---- skeletons ----
  const bar = (w, h = 12) => `<span class="skel" style="width:${w};height:${h}px"></span>`;
  window.skelRows = (n = 3) => raw(`<div class="skel-rows" aria-hidden="true">${Array.from({ length: n }, (_, i) => bar([92, 78, 64, 84][i % 4] + "%")).join("")}</div>`);
  window.skeletonPage = () => raw(`<div class="skel-page" role="status" aria-label="Loading"><div class="skel-head">${bar("240px", 28)}${bar("420px", 12)}</div>
    <div class="skel-kpis">${Array.from({ length: 6 }, () => `<div class="skel-kpi"><span class="skel" style="width:34px;height:34px;border-radius:50%"></span><div>${bar("60px", 10)}${bar("44px", 20)}</div></div>`).join("")}</div>
    <div class="skel-grid"><div class="skel-card">${bar("40%", 16)}${Array.from({ length: 6 }, (_, i) => bar([96, 88, 92, 80, 90, 70][i] + "%", 44)).join("")}</div><div class="skel-card">${bar("50%", 16)}${bar("100%", 160)}${bar("80%", 12)}${bar("60%", 12)}</div></div></div>`);

  // ---- number count-up ----
  const prevVals = new Map();
  const COUNT = ".kpi .val,.tile b,.tiles4 b,.kpis .val,.mid b";
  const labelOf = (n) => { const p = n.closest(".kpi,.tile,.mid,div"); const l = p && p.querySelector(".lbl,span,small"); return (l && l !== n ? l.textContent.trim() : "") + "#" + [...document.querySelectorAll(COUNT)].indexOf(n); };
  function parse(txt) {
    const m = /^(\D*?)(-?\d[\d,]*(?:\.\d+)?)(\D*)$/.exec(txt.trim()); if (!m || /\d/.test(m[3]) || /\d/.test(m[1])) return null;
    const dec = (m[2].split(".")[1] || "").length, comma = m[2].includes(",");
    return { pre: m[1], suf: m[3], value: parseFloat(m[2].replace(/,/g, "")), dec, comma };
  }
  const fmt = (p, v) => p.pre + (p.comma ? v.toLocaleString("en-IN", { minimumFractionDigits: p.dec, maximumFractionDigits: p.dec }) : v.toFixed(p.dec)) + p.suf;
  function countUp(root) {
    root.querySelectorAll(COUNT).forEach((n) => {
      if (n.closest("[data-nocount]")) return;
      if (window.MoneyChips && MoneyChips.isHidden() && /₹/.test(n.textContent)) return;     // hidden amounts are not animated (the count-up would show them)
      const txt = n.textContent, p = parse(txt); if (!p) return;
      const key = location.pathname + "|" + labelOf(n), prev = prevVals.get(key); prevVals.set(key, p.value);
      if (reduced() || prev === p.value) return;
      const from = prev === undefined ? 0 : prev, t0 = performance.now(), dur = 600;
      const tick = (t) => { if (!n.isConnected) return; const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); n.textContent = k >= 1 ? txt : fmt(p, from + (p.value - from) * e); if (k < 1) requestAnimationFrame(tick); };
      n.textContent = fmt(p, from); requestAnimationFrame(tick);
    });
  }

  // ---- charts animate once per canvas (not on every redraw) ----
  function wireCharts() {
    if (wireCharts.done || !window.Chart) return; wireCharts.done = true;
    Chart.defaults.animation = { duration: 700, easing: "easeOutQuart" };
    const seen = new Set();
    Chart.register({ id: "animateOnce", beforeInit(c) { const id = c.canvas && c.canvas.id; if (reduced() || (id && seen.has(id))) c.options.animation = false; else if (id) seen.add(id); } });
  }

  // ---- render() wrapper ----
  const base = window.render, drawn = new WeakSet();
  const focusKey = (a) => (!a || a === document.body ? "" : a.id ? "#" + CSS.escape(a.id) : a.dataset && a.dataset.tab ? `[data-tab="${a.dataset.tab}"]` : a.dataset && a.dataset.view ? `[data-view="${a.dataset.view}"]` : a.dataset && a.dataset.vid && a.matches(".vcard,tr") ? `[data-vid="${a.dataset.vid}"]` : "");
  window.render = function (el, tpl) {
    wireCharts();
    const isPage = el && el.id === "page", again = isPage && drawn.has(el);
    let sy = 0, inner = [], fk = "", sel = null;
    if (again) {
      sy = window.scrollY; inner = [...el.querySelectorAll(SCROLLERS)].map((s) => [s.scrollTop, s.scrollLeft]);
      const a = document.activeElement; if (a && el.contains(a)) { fk = focusKey(a); if (a.setSelectionRange && /^(text|search|tel|email|number)?$/.test(a.type || "")) { try { sel = [a.selectionStart, a.selectionEnd]; } catch { /* not selectable */ } } }
    }
    base(el, tpl);
    if (!isPage) return;
    drawn.add(el);
    if (again) {
      if (Math.abs(window.scrollY - sy) > 1) window.scrollTo(0, sy);
      [...el.querySelectorAll(SCROLLERS)].forEach((s, i) => { if (inner[i]) { s.scrollTop = inner[i][0]; s.scrollLeft = inner[i][1]; } });
      if (fk && (document.activeElement === document.body || !el.contains(document.activeElement))) { const t = el.querySelector(fk); if (t) { t.focus({ preventScroll: true }); if (sel && t.setSelectionRange) { try { t.setSelectionRange(sel[0], sel[1]); } catch { /* ignore */ } } } }
    }
    if (switched && !reduced()) el.querySelectorAll("[data-fx]").forEach((n) => { n.classList.remove("fx-in"); void n.offsetWidth; n.classList.add("fx-in"); });
    countUp(el);
  };
  document.addEventListener("DOMContentLoaded", wireCharts);

// ---------- friendly empty states: one look everywhere (icon in a soft disc, a line of what happened, what to do next) ----------
window.emptyState = ({ icon = "inbox", title = "", text = "", action = "" } = {}) => html`<div class="es"><div class="es-i"><i data-lucide="${icon}"></i></div><b>${title}</b>${text ? html`<p>${text}</p>` : raw("")}${action ? raw(action) : raw("")}</div>`;

// ---------- celebration: a short confetti burst (canvas, no library); never blocks clicks, off with reduced motion ----------
window.celebrate = function () {
  if (reduced() || document.getElementById("k99-confetti")) return;
  const c = document.createElement("canvas"); c.id = "k99-confetti"; c.setAttribute("aria-hidden", "true");
  c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:300";
  const dpr = Math.min(window.devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight; c.width = W * dpr; c.height = H * dpr; document.body.appendChild(c);
  const g = c.getContext("2d"); g.scale(dpr, dpr);
  const cols = ["#10b981", "#f59e0b", "#3b82f6", "#a855f7", "#ef4444", "#14b8a6"];
  const ps = Array.from({ length: 90 }, (_, i) => { const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6, v = 7 + Math.random() * 9; return { x: W / 2 + (i % 2 ? -1 : 1) * Math.random() * 60, y: H * 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, h: 3 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, col: cols[i % cols.length] }; });
  const t0 = performance.now(), DUR = 1600;
  (function frame(t) {
    const k = (t - t0) / DUR; g.clearRect(0, 0, W, H);
    if (k >= 1) { c.remove(); return; }
    ps.forEach((p) => { p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; g.save(); g.globalAlpha = Math.min(1, (1 - k) * 2); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.col; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore(); });
    requestAnimationFrame(frame);
  })(t0);
};
})();
