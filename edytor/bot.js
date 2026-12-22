// GALAXY – bot edytora poziomów (wersja krokowa: nie blokuje strony). Działa wewnątrz ramki z grą.
window.BOT = (() => {
  const PROF = {
    slaby:  { react: 0.34, look: 0.55, ignore: 0.15, margin: 0.10, caps: 0.7 },   // v0.124.1: kapsuły 70% (było 30%)
    sredni: { react: 0.22, look: 0.80, ignore: 0.06, margin: 0.18, caps: 0.9 },   // v0.124.1: 90% (było 60%)
    dobry:  { react: 0.13, look: 1.10, ignore: 0.02, margin: 0.25, caps: 1.0 }    // v0.124.1: 100% (było 90%)
  };
  let seen = new WeakMap(), prev = new WeakMap(), ign = new WeakMap(), capW = new WeakMap(), T = 0;
  const G = () => window.__galaxy.g, A = () => window.__galaxy.botApi;
  function threats(p) {
    const g = G(), out = [];
    for (const s of g.shots) {
      if (s.owner !== 'enemy' || s.dead) continue;
      if (!seen.has(s)) { seen.set(s, T); ign.set(s, Math.random() < p.ignore); }
      if (T - seen.get(s) < p.react || ign.get(s)) continue;
      const [w, h] = A().shotSize(s);
      out.push({ x: s.x, y: s.y + h / 2, vx: s.vx || 0, vy: s.vy || 0, hw: w / 2, hh: h / 2 });
    }
    for (const f of g.fighters) {
      const fall = f.state === 'formation' && f.grp && f.grp.k === 'K' && !f.hidden && f.y > g.FH * 0.3;   // v0.121.0: Kampania 2 – opadająca kolumna
      if (!(fall || f.state === 'diving' || (f.state === 'entering' && !f.hidden && f.y > g.FH * 0.3))) { prev.delete(f); continue; }
      const q = prev.get(f); prev.set(f, [f.x, f.y]);
      if (!q) continue;
      out.push({ x: f.x, y: f.y, vx: (f.x - q[0]) * 60, vy: (f.y - q[1]) * 60, hw: g.fw / 2, hh: g.fh / 2 });
    }
    const B = g.boss;
    if (B && B.laser && (B.laser.phase === 'fire' || B.laser.phase === 'charge')) {
      const lz = A().laserFighter();
      if (lz) out.push({ x: lz.x, y: g.shipY, vx: 0, vy: 0, hw: g.shotW * 2 + g.fw * 0.3, hh: g.FH, beam: true });
    }
    return out;
  }
  function danger(x, th, p) {
    const g = G(), vmax = window.__galaxy.CFG.shipMaxSpeed * g.FW, sw = A().SW(), sh = A().SH(), m = sw * p.margin;
    const shipAt = tau => g.shipX + Math.sign(x - g.shipX) * Math.min(Math.abs(x - g.shipX), vmax * tau);
    let d = 0;
    for (const t of th) {
      let t0, t1;
      const dy = g.shipY - t.y, band = sh / 2 + t.hh;
      if (Math.abs(t.vy) < 1e-3) { if (Math.abs(dy) > band) continue; t0 = 0; t1 = p.look; }
      else { const a = (dy - band) / t.vy, b = (dy + band) / t.vy; t0 = Math.max(0, Math.min(a, b)); t1 = Math.min(p.look, Math.max(a, b)); }
      if (t1 < t0) continue;
      for (let k = 0; k <= 4; k++) {
        const tau = t0 + (t1 - t0) * k / 4, px = t.x + t.vx * tau;
        if (Math.abs(px - shipAt(tau)) < sw / 2 + t.hw + m) { d += 1 / (t0 + 0.15); break; }
      }
    }
    return d;
  }
  function step(p) {
    const g = G(); T += 1 / 60;
    if (!g || g.player.state !== 'alive') return;
    const th = threats(p);
    let pref = g.FW / 2, best = Infinity;
    for (const f of g.fighters) if (f.state === 'formation') { const c = Math.abs(f.x - g.shipX) - f.y * 0.15; if (c < best) { best = c; pref = f.x; } }
    if (g.boss && g.boss.state === 'alive') pref = g.boss.model === 'H' ? g.boss.x : g.formX + g.boss.cx;   // v0.121.0: boss Kampanii 2 (sześciokąt)
    for (const c of g.capsules || []) { if (!capW.has(c)) capW.set(c, Math.random() < p.caps); if (c.y > g.FH * 0.45 && capW.get(c)) { pref = c.x; break; } }   // v0.124.1: decyzja raz na kapsułę (wcześniej losowanie co klatkę – w praktyce prawie zawsze po nią leciał)
    const N = 48, lo = A().shipMinX(), hi = A().shipMaxX(); let bx = g.shipX, bs = Infinity;
    for (let i = 0; i <= N; i++) {
      const x = lo + (hi - lo) * i / N;
      const s = danger(x, th, p) * 50 + Math.abs(x - pref) / g.FW + Math.abs(x - g.shipX) / g.FW * 0.3;
      if (s < bs) { bs = s; bx = x; }
    }
    g.targetX = bx;
    // bomba zagłady: gdy w promieniu wybuchu nad statkiem są co najmniej 4 myśliwce (albo boss)
    const GG = window.__galaxy, C = GG.CFG;
    if (GG.upgrades.bomb && (g.bombCharge || 0) >= 1 && !g.bombFx) {
      const R = (C.bombRadiusShips || 2) * g.FW * C.shipWidthPct, y = g.FH * (1 - C.bombHeightPct);   // v0.90.0: stały zasięg
      const n = g.fighters.filter(f => f.state !== 'dead' && f.state !== 'dying' && !f.hidden && Math.hypot(f.x - g.shipX, f.y - y) < R).length;
      if (n >= 4 || (g.boss && g.boss.state === 'alive' && Math.abs(g.formX + g.boss.cx - g.shipX) < R)) GG.bombLaunch();
    }
    // aura ochronna: gdy z żadnego miejsca nie da się uniknąć zagrożenia (najmniejsze ryzyko wciąż wysokie)
    if (GG.upgrades.aura && (g.pAuraCharge || 0) >= 1 && !GG.pAuraOn() && !g.player.invuln) {
      let dmin = Infinity; for (let i = 0; i <= 16; i++) dmin = Math.min(dmin, danger(lo + (hi - lo) * i / 16, th, p));
      if (dmin >= 2) GG.pAuraLaunch();
    }
  }
  // oddanie sterowania przez MessageChannel – działa także w karcie w tle (setTimeout jest tam mocno spowalniany)
  const mc = new MessageChannel(), waiting = [];
  mc.port1.onmessage = () => { const r = waiting.shift(); if (r) r(); };
  const yieldNow = () => new Promise(r => { waiting.push(r); mc.port2.postMessage(0); });
  // jedno podejście do poziomu N (nieograniczone statki, koniec po zaliczeniu albo po limicie czasu gry);
  // co `chunk` klatek oddaje sterowanie stronie
  async function run(N, profName, limit = 240, chunk = 240, dl = 2) {   // v0.127.0: dl – poziom trudności (0 Kadet … 3 Legenda)
    const p = PROF[profName], GG = window.__galaxy; seen = new WeakMap(); prev = new WeakMap(); ign = new WeakMap(); capW = new WeakMap();
    GG.ext = true; if (GG.k2Bot) GG.k2Start(N, dl); else GG.startGame(N, null, !!GG.infMode, false, GG.infMode ? 2 : dl); const g = G();   // v0.121.0: Kampania 2 – N = poziom gry (1–55)   // v0.89.0: tryb Nieskończoność
    g.bombCharge = 1; g.pAuraCharge = 1;   let deaths = 0, t = 0, k = 0; const causes = {};   // bomba i aura naładowane na starcie poziomu (w grze ładunek przechodzi z poprzednich poziomów); wyłączone ulepszenie – nieużywane
    while (t < limit) {
      g.reserve = 5; step(p);
      const before = g.player.state, near = [];
      if (before === 'alive') {
        for (const s of g.shots) if (s.owner === 'enemy' && Math.abs(s.x - g.shipX) < A().SW() * 1.5 && Math.abs(s.y - g.shipY) < A().SH() * 2.5) near.push([Math.hypot(s.x - g.shipX, s.y - g.shipY), 'pocisk:' + (s.kind || 'zwykły')]);
        for (const f of g.fighters) if ((f.state === 'diving' || f.state === 'entering') && Math.abs(f.x - g.shipX) < A().SW() * 2 && Math.abs(f.y - g.shipY) < A().SH() * 3) near.push([Math.hypot(f.x - g.shipX, f.y - g.shipY), f.dive && f.dive.variant === 'C' ? 'kamikaze' : 'nurkowiec']);
        if (g.boss && g.boss.laser && g.boss.laser.phase === 'fire') near.push([1e6, 'laser']);
      }
      GG.update(1 / 60); t += 1 / 60;
      if (before === 'alive' && g.player.state === 'dying') { deaths++; near.sort((a, b) => a[0] - b[0]); const c = near.length ? near[0][1] : 'inne'; causes[c] = (causes[c] || 0) + 1; }
      if (g.transition || g.complete || GG.state !== 'playing') break;
      if (++k % chunk === 0) await yieldNow();
    }
    const done = !!(g.transition || g.complete), alive = g.fighters.filter(f => f.state !== 'dead' && f.state !== 'dying').length, tot = g.fighters.length || 1;   // v0.97.0 (edytor): ile poziomu zrobiono – do oceny trudności
    const cleared = done ? 1 : g.boss ? Math.max(0, 1 - g.boss.hp / (g.boss.maxHp || 1)) * 0.7 + (1 - alive / tot) * 0.3 : 1 - alive / tot;
    return { N, prof: profName, done, deaths, time: Math.round(t), causes, cleared: +cleared.toFixed(3) };
  }
  return { run, PROF };
})();
