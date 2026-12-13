// Le son de Rupture, tout en synthèse WebAudio (aucun fichier) : la pierre qui craque, l'or qui chante, le souffle du glaive,
// une salle qui résonne (réverbération calculée), et une musique de chœurs et de cordes qui s'épaissit pendant le combat.
export function makeAudio() {
  let ac = null, out, fx, mus, rev, noiseBuf, pan = 0, on = false, musT = 0, musTimer = 0, combat = 0, combatT = 0;
  const vol = { music: 0.55, fx: 0.9 };
  function init() {
    if (ac) return;
    ac = new AudioContext();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ac.destination);
    out = ac.createGain(); out.gain.value = 0.9; out.connect(comp);
    fx = ac.createGain(); fx.gain.value = vol.fx; fx.connect(out);
    mus = ac.createGain(); mus.gain.value = vol.music * 0.5; mus.connect(out);
    // la réverbération du temple : un bruit qui décroît en 2,8 s, un peu plus long à gauche qu'à droite
    const L = Math.floor(ac.sampleRate * 2.8), ir = ac.createBuffer(2, L, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.6 + c * 0.3); }
    rev = ac.createConvolver(); rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = 0.32; rev.connect(rg); rg.connect(out);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }
  const now = () => ac.currentTime, R = (a, b) => a + Math.random() * (b - a);
  // le côté d'où vient le son (at(dx) avant l'appel, remis au centre après) : un panoramique par voix, seulement pour les bruitages
  function place(dest) { if (dest !== fx || !pan) return dest; const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(fx); return p; }
  // une corde pincée (Karplus-Strong) : la lyre des menus et des récompenses, calculée une fois par note
  const plucks = new Map();
  function pluck(t, f, dur, g0, bright = 0.5, wet = 0.5) {
    const key = Math.round(f) + ':' + bright + ':' + dur; let b = plucks.get(key);
    if (!b) {
      const sr = ac.sampleRate, n = Math.floor(sr * dur), P = Math.max(2, Math.round(sr / f)), d = new Float32Array(P); b = ac.createBuffer(1, n, sr); const o = b.getChannelData(0);
      for (let i = 0; i < P; i++) d[i] = Math.random() * 2 - 1;
      const k = 0.4 + bright * 0.5;   // plus clair : la corde garde ses aigus plus longtemps
      for (let i = 0; i < n; i++) { const j = i % P, nx = d[(j + 1) % P]; o[i] = d[j]; d[j] = (d[j] * k + nx * (1 - k)) * 0.996; }
      plucks.set(key, b); if (plucks.size > 80) plucks.delete(plucks.keys().next().value);
    }
    const s = ac.createBufferSource(); s.buffer = b; const g = ac.createGain(); g.gain.value = g0; s.connect(g); g.connect(place(fx));
    if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(rev); } s.start(t);
  }
  // une voix brève (le souffle d'un héros de marbre) : une dent de scie passée dans deux formants
  function grunt(t, f, dur, g0, [f1, f2]) {
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.72, t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [ff, q, a] of [[f1, 6, 1], [f2, 8, 0.6]]) { const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; const ga = ac.createGain(); ga.gain.value = a; o.connect(bp); bp.connect(ga); ga.connect(g); }
    g.connect(place(fx)); o.start(t); o.stop(t + dur + 0.05);
  }
  const coins = (t, n, g = 0.05) => { for (let i = 0; i < n; i++) { const d = i * R(0.035, 0.07) + R(0, 0.02); bell(t + d, R(2400, 3600), 0.35, g * (1 - i / (n + 2)), 0.3); } };
  function noise(t, dur, f0, f1, q, g0, type = 'bandpass', dest = fx, wet = 0.25) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = R(0.8, 1.2);
    const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(place(dest)); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(rev); }
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  function tone(t, f0, f1, dur, g0, type = 'sine', dest = fx, wet = 0.2) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(place(dest)); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(rev); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  // un métal frappé : des partiels qui ne sont pas des harmoniques (c'est ce qui fait « cloche »)
  function bell(t, f, dur, g0, wet = 0.5) { [[1, 1], [2.76, 0.5], [5.4, 0.28], [8.93, 0.14]].forEach(([k, a]) => tone(t, f * k, f * k * 0.998, dur / Math.sqrt(k), g0 * a, 'sine', fx, wet)); }

  const S = {
    // la pierre qui craque. mat : 'marbre' | 'noir' | 'bronze' ; heavy : le coup lourd
    hit(mat, heavy, crit, w = 1) {   // w : le poids de l'arme (0.6 lame fine … 1.8 marteau)
      if (!on) return; const t = now(), k = (heavy ? 1.4 : 1) * (0.75 + w * 0.25);
      if (w < 0.85) noise(t, 0.05, 7000, 3500, 4, 0.18, 'bandpass', fx, 0.1);   // la lame fine : un sifflement clair
      if (w > 1.3) tone(t, 75, 32, 0.32 * w, 0.35 * w, 'sine', fx, 0.15);   // l'arme lourde : un coup sourd dans le ventre
      noise(t, 0.012, 9000, 5000, 0.7, 0.22 * k, 'highpass', fx, 0.05);   // le claquement de l'impact
      const f0 = { marbre: 1900, noir: 1300, bronze: 700, glace: 2600 }[mat] || 1700;
      for (const [m, a] of [[1, 1], [2.32, 0.5], [3.9, 0.3]]) noise(t, 0.09 * k / m, f0 * m * R(0.95, 1.05), f0 * m * 0.9, 14, 0.16 * a * k, 'bandpass', fx, 0.15);
      if (crit) { bell(t, R(1500, 1700), 0.7, 0.06, 0.5); bell(t + 0.04, R(2250, 2400), 0.5, 0.04, 0.5); }
      if (mat === 'bronze') { bell(t, R(310, 360), 0.5, 0.16 * k, 0.3); noise(t, 0.08, 3500, 1200, 1.2, 0.35 * k); }
      else { noise(t, 0.12 * k, R(2600, 3400), 700, 0.9, 0.6 * k); for (let i = 0; i < 4; i++) noise(t + R(0.005, 0.07), 0.025, R(3000, 6000), 2000, 2, 0.25); }
      tone(t, 140 * (mat === 'noir' ? 0.7 : 1), 45, 0.18 * k, 0.42 * k, 'sine', fx, 0.1);
      noise(t, 0.05, 900, 300, 0.7, 0.4 * k, 'lowpass');
    },
    // la statue qui se brise : un craquement, un grondement, puis les éclats qui tintent en retombant
    shatter(mat, big) {
      if (!on) return; const t = now(), k = big ? 1.5 : 1;
      noise(t, 0.35 * k, 2400, 300, 0.6, 0.7, 'bandpass', fx, 0.4);
      tone(t, 110 * (big ? 0.6 : 1), 30, 0.6 * k, 0.7, 'sine', fx, 0.2);
      noise(t, 0.6 * k, 400, 60, 0.5, 0.45, 'lowpass', fx, 0.3);
      for (let i = 0; i < 16 * k; i++) { const d = R(0.08, 0.9) * k; noise(t + d, 0.02, R(2500, 7000), 1500, 3, R(0.06, 0.22) * (1 - d / (1.2 * k)), 'bandpass', fx, 0.35); }
      if (mat === 'noir' || mat === 'bronze') bell(t + 0.02, R(180, 220), 1.4, 0.1);
      for (let i = 0; i < 5 * k; i++) noise(t + R(0.25, 0.8) * k, R(0.06, 0.14), R(500, 1100), 250, 1.4, R(0.05, 0.1), 'bandpass', fx, 0.3);   // les gros morceaux qui roulent au sol
    },
    swing(k, heavy, w) {
      if (!on) return; const t = now(), h = heavy ? 1.3 : 1, v = R(0.92, 1.08);
      if (w === 'marteau' || w === 'labrys') { noise(t, 0.34 * h, 160 * v, 900, 1.1, 0.5 * h, 'bandpass', fx, 0.15); tone(t + 0.12, 90, 50, 0.25, 0.25 * h, 'sine', fx, 0.1); if (w === 'labrys') for (let i = 0; i < 3; i++) bell(t + 0.05 + i * 0.04, R(3200, 4200), 0.12, 0.025); }
      else if (w === 'dagues') { for (let i = 0; i < 2; i++) noise(t + i * 0.06, 0.09, 1400 * v, 5200, 2.4, 0.5, 'bandpass', fx, 0.1); bell(t + 0.07, R(4200, 4800), 0.18, 0.025, 0.2); }
      else if (w === 'fouet') { noise(t, 0.16, 500, 2400, 1.2, 0.22, 'bandpass', fx, 0.1); noise(t + 0.15, 0.025, 6000, 3000, 0.8, 0.7 * h, 'highpass', fx, 0.35); }
      else if (w === 'arc') { pluck(t, R(98, 112), 0.6, 0.35, 0.2, 0.2); noise(t + 0.02, 0.18, 1200, 4000, 2, 0.12); }
      else if (w === 'cestes') { noise(t, 0.1, 500 * v, 1600, 1.6, 0.6 * h, 'bandpass', fx, 0.08); noise(t, 0.05, 220, 120, 2, 0.12, 'bandpass', fx, 0); }
      else { noise(t, 0.2 * h, (heavy ? 320 : 520 + k * 110) * v, heavy ? 2200 : 2900, 1.7, 0.55 * h, 'bandpass', fx, 0.15); bell(t + 0.05, R(2900, 3300) * (w === 'trident' ? 0.8 : 1), 0.22, 0.022, 0.3); }   // une lame : le souffle et un fil de métal qui chante
    },
    parry() { if (!on) return; const t = now(); bell(t, 1180, 2.2, 0.32, 0.7); bell(t, 1770, 1.5, 0.14, 0.7); noise(t, 0.04, 7000, 3000, 1, 0.6); tone(t, 220, 60, 0.25, 0.4); },
    block() { if (!on) return; const t = now(); bell(t, 420, 0.5, 0.18, 0.3); noise(t, 0.08, 1500, 400, 1, 0.5); },
    dodge() { if (!on) return; const t = now(); noise(t, 0.2, 300, 1400, 1.4, 0.5, 'bandpass', fx, 0.1); noise(t + 0.05, 0.18, 1800, 600, 2.2, 0.12, 'bandpass', fx, 0.05); noise(t + 0.17, 0.08, 2600, 900, 1.2, 0.1, 'bandpass', fx, 0.05); },   // l'étoffe qui claque, la sandale qui glisse
    perfect() { if (!on) return; const t = now(); tone(t, 880, 440, 0.9, 0.12, 'triangle', fx, 0.8); tone(t, 1320, 660, 0.9, 0.08, 'triangle', fx, 0.8); noise(t, 0.6, 6000, 800, 0.4, 0.15, 'highpass', fx, 0.6); },
    hurt() { if (!on) return; const t = now(); tone(t, 150, 45, 0.3, 0.6, 'sine', fx, 0.2); noise(t, 0.12, 1800, 400, 1, 0.45, 'bandpass'); for (let i = 0; i < 3; i++) noise(t + R(0.01, 0.06), 0.02, R(3500, 6000), 2000, 3, 0.15); grunt(t + 0.01, R(115, 150), 0.22, 0.2, [[650, 1080], [500, 950], [720, 1200]][Math.floor(Math.random() * 3)]); },
    tele(kind) { if (!on) return; const t = now(); if (kind === 'javelot') tone(t, 1600, 2400, 0.35, 0.05, 'sine', fx, 0.6); else tone(t, 520, 780, 0.4, 0.05, 'triangle', fx, 0.6); },
    slam() { if (!on) return; const t = now(); tone(t, 90, 28, 0.8, 0.9, 'sine', fx, 0.4); noise(t, 0.5, 600, 60, 0.5, 0.8, 'lowpass', fx, 0.5); for (let i = 0; i < 8; i++) noise(t + R(0.05, 0.5), 0.02, R(2000, 5000), 1500, 3, 0.15); },
    throwS() { if (!on) return; const t = now(); noise(t, 0.3, 800, 2400, 2, 0.25); },
    bounce() { if (!on) return; bell(now(), R(560, 640), 0.6, 0.16, 0.4); },
    catchS() { if (!on) return; bell(now(), 700, 0.4, 0.1, 0.3); },
    proj() { if (!on) return; const t = now(); noise(t, 0.25, 1200, 4000, 3, 0.18); },
    breakS() { if (!on) return; const t = now(); bell(t, R(900, 1100), 0.3, 0.08, 0.3); noise(t, 0.05, 4000, 2000, 2, 0.2); },
    spawn() { if (!on) return; const t = now(); tone(t, 55, 70, 1.2, 0.3, 'sine', fx, 0.5); for (let i = 0; i < 6; i++) noise(t + i * 0.13 + R(0, 0.05), 0.16, R(250, 450), 600, 2.5, 0.12, 'bandpass', fx, 0.4); noise(t, 1.0, 200, 500, 0.6, 0.18, 'lowpass', fx, 0.6); },   // la pierre qui racle en s'éveillant
    wave() { if (!on) return; const t = now(); [392, 466, 587].forEach((f, i) => tone(t + i * 0.12, f, f, 1.6, 0.06, 'triangle', fx, 0.8)); },
    won() { if (!on) return; const t = now(); [294, 370, 440, 587, 740].forEach((f, i) => tone(t + i * 0.16, f, f, 2.6, 0.08, 'triangle', fx, 0.9)); bell(t + 0.8, 587, 3, 0.12, 0.9); },
    death() { if (!on) return; const t = now(); tone(t, 220, 55, 2.2, 0.3, 'triangle', fx, 0.8); noise(t, 1.2, 1200, 100, 0.5, 0.4, 'lowpass', fx, 0.6); },
    step() { if (!on) return; const t = now(); noise(t, 0.03, R(1800, 2400), 900, 1.2, 0.05, 'bandpass', fx, 0.04); noise(t + 0.02, 0.06, R(500, 700), 300, 1, 0.04, 'bandpass', fx, 0.02); },
    // la foudre : un claquement sec, puis le grésillement
    bolt(big) { if (!on) return; const t = now(); noise(t, 0.05, 8000, 3000, 0.7, big ? 0.7 : 0.4, 'highpass', fx, 0.4); for (let i = 0; i < 6; i++) noise(t + R(0, 0.18), 0.02, R(3000, 9000), 2000, 2, 0.18); if (big) tone(t + 0.03, 70, 30, 0.6, 0.5, 'sine', fx, 0.6); },
    // le givre : un tintement de verre, la glace qui se referme
    freeze() { if (!on) return; const t = now(); [2093, 2637, 3136].forEach((f, i) => tone(t + i * 0.03, f, f * 0.99, 0.6, 0.05, 'sine', fx, 0.7)); noise(t, 0.3, 5000, 9000, 4, 0.12, 'bandpass', fx, 0.5); },
    iceburst() { if (!on) return; const t = now(); noise(t, 0.25, 6000, 1500, 1, 0.5, 'bandpass', fx, 0.5); bell(t, 1600, 0.6, 0.1, 0.6); },
    // une bénédiction choisie : un accord du chœur, une cloche
    bless(god) { if (!on) return; const t = now(); const base = { morvane: 587, aurane: 440, keos: 659, thalassa: 392, ghera: 330, haima: 494, chronia: 698 }[god] || 523; [1, 1.25, 1.5, 2].forEach((k, i) => tone(t + i * 0.05, base * k, base * k, 1.8, 0.06, 'triangle', fx, 0.9)); bell(t + 0.1, base * 2, 2.5, 0.1, 0.9); },
    reward() { if (!on) return; const t = now(); [659, 784, 988].forEach((f, i) => pluck(t + i * 0.08, f, 1.4, 0.18, 0.7)); bell(t + 0.24, 1976, 1, 0.03, 0.7); },
    door() { if (!on) return; const t = now(); tone(t, 60, 45, 2.2, 0.35, 'sine', fx, 0.6); noise(t, 2.0, 300, 120, 0.8, 0.25, 'lowpass', fx, 0.6); },
    room() { if (!on) return; const t = now(); noise(t, 0.9, 200, 1400, 0.8, 0.2, 'bandpass', fx, 0.7); },
    roar() { if (!on) return; const t = now(); for (const f of [70, 105, 140]) tone(t, f, f * 0.6, 2.2, 0.25, 'sawtooth', fx, 0.8); noise(t, 2.0, 600, 150, 0.6, 0.4, 'lowpass', fx, 0.8); },
    fall() { if (!on) return; const t = now(); noise(t, 0.5, 1200, 200, 0.5, 0.15, 'bandpass', fx, 0.5); },
    buy() { if (!on) return; const t = now(); coins(t, 8, 0.07); pluck(t + 0.12, 784, 1.2, 0.16, 0.7); pluck(t + 0.18, 1175, 1.2, 0.12, 0.7); },
    fire() { if (!on) return; const t = now(); noise(t, 0.6, 300, 1800, 0.6, 0.35, 'bandpass', fx, 0.4); tone(t, 80, 50, 0.5, 0.3, 'sine', fx, 0.4); },
    gust() { if (!on) return; const t = now(); noise(t, 0.5, 400, 2600, 0.8, 0.4, 'bandpass', fx, 0.5); },
    elan() { if (!on) return; const t = now(); noise(t, 0.12, 2500, 5000, 2, 0.2, 'bandpass', fx, 0.2); },
    ui(k) { if (!on) return; const t = now(); if (k) { pluck(t, 587, 1.2, 0.28, 0.7); pluck(t + 0.06, 880, 1.2, 0.2, 0.7); } else { noise(t, 0.02, 3200, 2200, 6, 0.06, 'bandpass', fx, 0.1); pluck(t, [1175, 1319, 1480][Math.floor(Math.random() * 3)], 0.4, 0.06, 0.8, 0.3); } },
    // 0.10, les cartes : chacune glisse sur la table et se retourne (souffle de papier, petit bois), le survol tinte à peine
    deal(i) { if (!on) return; const t = now() + i * 0.09; noise(t, 0.14, 700, 3200, 0.8, 0.07, 'bandpass', fx, 0.2); noise(t + 0.1, 0.04, 2400, 1400, 1.5, 0.06, 'bandpass', fx, 0.15); pluck(t + 0.11, [784, 880, 988, 1175][i % 4], 0.6, 0.06, 0.6, 0.4); },
    hover() { if (!on) return; const t = now(); pluck(t, R(1500, 1700), 0.25, 0.035, 0.9, 0.3); },
    fly() { if (!on) return; const t = now(); noise(t, 0.35, 600, 4000, 0.7, 0.06, 'bandpass', fx, 0.35); bell(t + 0.18, 1568, 1.2, 0.05, 0.6); },
    tab() { if (!on) return; const t = now(); noise(t, 0.16, 900, 3800, 0.9, 0.08, 'bandpass', fx, 0.15); noise(t + 0.08, 0.06, 2600, 1200, 1.2, 0.05); },   // une page de parchemin qu'on tourne
    locked() { if (!on) return; const t = now(); tone(t, 140, 90, 0.18, 0.25, 'sine', fx, 0.1); noise(t, 0.06, 700, 300, 2, 0.2, 'bandpass', fx, 0.1); },
    key() { if (!on) return; const t = now(); for (let i = 0; i < 4; i++) bell(t + i * 0.05, R(2600, 3400), 0.3, 0.05, 0.4); pluck(t + 0.1, 1568, 0.8, 0.12, 0.8); },
    heart() { if (!on) return; const t = now(); [392, 494, 587].forEach((f, i) => pluck(t + i * 0.04, f, 1.4, 0.18, 0.5)); tone(t, 196, 196, 0.9, 0.06, 'sine', fx, 0.6); },
    chest(gold) { if (!on) return; const t = now(); const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(60, t); o.frequency.linearRampToValueAtTime(95, t + 0.45); f.type = 'bandpass'; f.Q.value = 9; f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(900, t + 0.45); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(f); f.connect(g); g.connect(place(fx)); o.start(t); o.stop(t + 0.55); noise(t + 0.48, 0.12, 300, 120, 1, 0.3, 'lowpass', fx, 0.3); coins(t + 0.55, gold ? 14 : 7, 0.06); if (gold) [523, 659, 784, 1047].forEach((n, i) => pluck(t + 0.6 + i * 0.07, n, 1.6, 0.16, 0.7)); },   // le couvercle qui grince, retombe, et l'or qui roule
    relicGet() { if (!on) return; const t = now(); [523, 659, 784, 988, 1175].forEach((n, i) => pluck(t + i * 0.06, n, 2, 0.15, 0.7, 0.7)); [262, 392].forEach(n => tone(t, n, n, 2.4, 0.05, 'triangle', fx, 0.9)); },
    at(dx) { pan = Math.max(-0.8, Math.min(0.8, (dx || 0) / 9)); },
    floor() { if (!on) return; const t = now(); [196, 247, 294, 392].forEach((f, i) => tone(t + i * 0.22, f, f, 3, 0.07, 'triangle', fx, 0.9)); tone(t, 49, 45, 3, 0.3, 'sine', fx, 0.6); },
    revive() { if (!on) return; const t = now(); [294, 440, 587, 880].forEach((f, i) => tone(t + i * 0.08, f, f, 1.5, 0.07, 'triangle', fx, 0.9)); },
  };

  // ---- la musique : un petit compositeur. Chaque morceau a sa tonalité, son mode, son tempo, sa mesure, deux sections (A puis B, 16 mesures chacune)
  // et ses propres motifs tirés d'une graine. Au calme : cloches, harpe, célesta, flûte, nappes. Au combat, l'orchestre épique entre :
  // cuivres, cordes, timbales, chœur, tambours. Toutes les 4 mesures la phrase répond, toutes les 8 une relance, toutes les 16 la section change.
  const MODES = { ionien: [0, 2, 4, 5, 7, 9, 11], dorien: [0, 2, 3, 5, 7, 9, 10], phrygien: [0, 1, 3, 5, 7, 8, 10], lydien: [0, 2, 4, 6, 7, 9, 11],
    mixo: [0, 2, 4, 5, 7, 9, 10], eolien: [0, 2, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11], ton: [0, 2, 4, 6, 8, 10] };
  const TR = {
    menu: { root: 62, mode: 'lydien', bpm: 72, beats: 4, A: [0, 4, 5, 3, 0, 4, 1, 4], B: [5, 3, 1, 4, 5, 6, 3, 4], calm: ['cloches', 'nappe', 'celesta', 'harpe'], fight: [], seed: 3 },
    temple: { root: 64, mode: 'dorien', bpm: 92, beats: 4, A: [0, 0, 3, 4, 0, 5, 3, 4], B: [5, 3, 6, 4, 5, 3, 4, 4], lift: 5, calm: ['cloches', 'harpe', 'nappe'], fight: ['cordes', 'cuivres', 'timbales'], seed: 11 },
    thermes: { root: 65, mode: 'lydien', bpm: 84, beats: 3, A: [0, 1, 0, 4, 5, 1, 4, 4], B: [3, 4, 5, 2, 3, 1, 4, 4], lift: 2, calm: ['celesta', 'harpe', 'nappe', 'cloches'], fight: ['cordes', 'timbales', 'cuivres'], seed: 23 },
    crypte: { root: 61, mode: 'phrygien', bpm: 80, beats: 4, A: [0, 1, 0, 6, 0, 1, 5, 6], B: [3, 1, 0, 6, 5, 6, 1, 0], lift: 3, calm: ['bourdon', 'choeur', 'cloches'], fight: ['cordes', 'timbales', 'choeur', 'cuivres'], seed: 37 },
    forge: { root: 57, mode: 'harm', bpm: 104, beats: 4, A: [0, 0, 5, 4, 0, 0, 3, 4], B: [5, 3, 4, 0, 5, 6, 4, 4], lift: 5, calm: ['bourdon', 'enclume', 'cloches'], fight: ['tambours', 'cuivres', 'timbales', 'cordes'], seed: 41 },
    jardins: { root: 67, mode: 'dorien', bpm: 96, beats: 3, A: [0, 3, 0, 4, 0, 3, 6, 4], B: [2, 3, 4, 0, 2, 5, 3, 4], lift: 2, calm: ['flute', 'harpe', 'cloches'], fight: ['cordes', 'cuivres', 'timbales'], seed: 53 },
    labyrinthe: { root: 59, mode: 'phrygien', bpm: 110, beats: 4, A: [0, 1, 0, 1, 5, 6, 5, 1], B: [3, 4, 3, 1, 5, 6, 0, 1], lift: 1, calm: ['bourdon', 'flute'], fight: ['tambours', 'cordes', 'cuivres'], seed: 67, sync: true },
    sommet: { root: 62, mode: 'ionien', bpm: 100, beats: 4, A: [0, 4, 5, 3, 0, 4, 3, 4], B: [5, 2, 3, 0, 5, 3, 1, 4], lift: 5, calm: ['cloches', 'choeur', 'nappe'], fight: ['cuivres', 'cordes', 'timbales', 'choeur'], seed: 71 },
    bibliotheque: { root: 63, mode: 'lydien', bpm: 88, beats: 3, A: [0, 1, 4, 5, 0, 1, 3, 4], B: [5, 6, 4, 1, 3, 1, 4, 4], lift: 4, calm: ['celesta', 'cloches', 'nappe'], fight: ['cordes', 'choeur', 'timbales'], seed: 83 },
    abysses: { root: 60, mode: 'harm', bpm: 118, beats: 4, A: [0, 0, 5, 6, 0, 0, 3, 4], B: [5, 3, 1, 4, 5, 6, 4, 4], lift: 1, calm: ['bourdon', 'choeur'], fight: ['tambours', 'cuivres', 'timbales', 'cordes', 'choeur'], seed: 97 },
    ciel: { root: 66, mode: 'lydien', bpm: 108, beats: 4, A: [0, 1, 4, 5, 3, 1, 4, 4], B: [5, 1, 3, 4, 5, 6, 1, 4], lift: 2, calm: ['cloches', 'celesta', 'choeur'], fight: ['cuivres', 'cordes', 'timbales', 'choeur'], seed: 101 },
    faille: { root: 58, mode: 'ton', bpm: 76, beats: 4, A: [0, 1, 0, 3, 0, 4, 2, 3], B: [2, 3, 4, 1, 0, 5, 1, 0], lift: 1, calm: ['bourdon', 'celesta'], fight: ['choeur', 'cordes', 'tambours'], seed: 109 },
    agora: { root: 65, mode: 'ionien', bpm: 98, beats: 4, A: [0, 1, 0, 3, 0, 4, 2, 3], B: [2, 3, 4, 1, 0, 5, 1, 0], lift: 1, calm: ['bourdon', 'celesta'], fight: ['choeur', 'cordes', 'tambours'], seed: 141 },
    laurion: { root: 56, mode: 'phrygien', bpm: 86, beats: 4, A: [0, 1, 0, 3, 0, 4, 2, 3], B: [2, 3, 4, 1, 0, 5, 1, 0], lift: 1, calm: ['bourdon', 'celesta'], fight: ['choeur', 'cordes', 'tambours'], seed: 151 },
    arene: { root: 62, mode: 'harm', bpm: 116, beats: 4, A: [0, 1, 0, 3, 0, 4, 2, 3], B: [2, 3, 4, 1, 0, 5, 1, 0], lift: 1, calm: ['bourdon', 'celesta'], fight: ['choeur', 'cordes', 'tambours'], seed: 161 },
    necropole: { root: 59, mode: 'dorien', bpm: 82, beats: 4, A: [0, 1, 0, 3, 0, 4, 2, 3], B: [2, 3, 4, 1, 0, 5, 1, 0], lift: 1, calm: ['bourdon', 'celesta'], fight: ['choeur', 'cordes', 'tambours'], seed: 171 },
    sanctuaire: { root: 64, mode: 'lydien', bpm: 84, beats: 4, A: [0, 1, 0, 3, 0, 4, 2, 3], B: [2, 3, 4, 1, 0, 5, 1, 0], lift: 1, calm: ['bourdon', 'celesta'], fight: ['choeur', 'cordes', 'tambours'], seed: 131 },
    boss: { root: 62, mode: 'harm', bpm: 134, beats: 4, A: [0, 0, 5, 4, 0, 0, 6, 4], B: [5, 3, 1, 4, 5, 6, 4, 4], lift: 1, calm: ['bourdon'], fight: ['cuivres', 'timbales', 'cordes', 'choeur', 'tambours'], seed: 127, always: true },
    final: { root: 61, mode: 'phrygien', bpm: 142, beats: 4, A: [0, 1, 0, 6, 0, 1, 5, 6], B: [3, 1, 4, 6, 5, 6, 1, 0], lift: 3, calm: ['bourdon', 'cloches'], fight: ['cuivres', 'timbales', 'cordes', 'choeur', 'tambours'], seed: 131, always: true },
    ange: { root: 60, mode: 'ionien', bpm: 72, beats: 3, A: [0, 3, 4, 0, 5, 3, 4, 4], B: [3, 4, 2, 5, 3, 1, 4, 4], calm: ['harpe', 'celesta', 'choeur', 'cloches'], fight: [], seed: 139 },
    diable: { root: 58, mode: 'phrygien', bpm: 70, beats: 4, A: [0, 1, 0, 1, 6, 5, 6, 1], B: [3, 1, 6, 0, 5, 6, 1, 0], calm: ['bourdon', 'choeur', 'enclume'], fight: [], seed: 149 },
  };
  let cur = 'menu', next = 'menu', barN = 0, mot = null;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  let mbus = null;   // le bus de la musique : un peu plus fort que les sons du jeu
  function send(g, wet) { if (!mbus) { mbus = ac.createGain(); mbus.gain.value = 2.6; mbus.connect(mus); } g.connect(mbus); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(rev); } }
  function env(g, t, a, d, v, sus) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); if (sus) { g.gain.setValueAtTime(v, t + a + d * 0.6); } g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function osc(type, f, t, end, g, det = 0) { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(g); o.start(t); o.stop(end); return o; }
  const I = {
    cloches(t, m, v) { for (const [k, a, d] of [[1, 1, 3.2], [2.76, 0.45, 1.8], [5.4, 0.22, 1], [8.93, 0.1, 0.6]]) { const g = ac.createGain(); env(g, t, 0.003, d, v * a); osc('sine', mtof(m) * k, t, t + d + 0.1, g); send(g, 0.6); } },
    celesta(t, m, v) { const g = ac.createGain(); env(g, t, 0.003, 1.3, v); osc('sine', mtof(m), t, t + 1.4, g); osc('sine', mtof(m) * 2, t, t + 0.5, g); send(g, 0.55); },
    harpe(t, m, v) { const g = ac.createGain(); env(g, t, 0.004, 1.8, v); osc('triangle', mtof(m), t, t + 1.9, g); osc('sine', mtof(m) * 2, t, t + 0.6, g); send(g, 0.45); },
    flute(t, m, v, d) { const g = ac.createGain(); env(g, t, 0.08, d, v, true); const o = osc('sine', mtof(m), t, t + d + 0.1, g); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.2; lg.gain.value = mtof(m) * 0.008; l.connect(lg); lg.connect(o.frequency); l.start(t + 0.2); l.stop(t + d + 0.1); send(g, 0.5); },
    nappe(t, ch, v, d) { const g = ac.createGain(); env(g, t, d * 0.4, d * 0.75, v, true); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(g); for (const m of ch) for (const det of [-9, 9]) osc('sawtooth', mtof(m), t, t + d * 1.2, lp, det); send(g, 0.6); },
    bourdon(t, m, v, d) { const g = ac.createGain(); env(g, t, 1.2, d, v, true); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.connect(g); osc('sawtooth', mtof(m), t, t + d + 1.3, lp, -6); osc('sawtooth', mtof(m + 7), t, t + d + 1.3, lp, 6); send(g, 0.4); },
    choeur(t, m, v, d) {
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + d); const mix = ac.createGain(); mix.gain.value = 0.5;
      osc('sawtooth', mtof(m), t, t + d + 0.1, mix); osc('sawtooth', mtof(m), t, t + d + 0.1, mix, 7);
      for (const [ff, q, a] of [[800, 8, 1], [1150, 9, 0.6], [2900, 12, 0.25]]) { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = ff; b.Q.value = q; const ga = ac.createGain(); ga.gain.value = a; mix.connect(b); b.connect(ga); ga.connect(g); }
      send(g, 0.55);
    },
    cuivres(t, m, v, d) { const g = ac.createGain(); env(g, t, 0.04, d, v, true); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(2400, t + 0.07); lp.frequency.exponentialRampToValueAtTime(900, t + 0.07 + d * 0.6); lp.connect(g); osc('sawtooth', mtof(m), t, t + d + 0.1, lp, -5); osc('sawtooth', mtof(m), t, t + d + 0.1, lp, 5); send(g, 0.3); },
    cordes(t, ch, v, d, trem) { const g = ac.createGain(); env(g, t, 0.15, d, v, true); const am = ac.createGain(); am.connect(g); if (trem) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 9; lg.gain.value = 0.5; am.gain.value = 0.5; l.connect(lg); lg.connect(am.gain); l.start(t); l.stop(t + d + 0.2); } const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.connect(am); for (const m of ch) osc('sawtooth', mtof(m), t, t + d + 0.2, lp, (m % 3 - 1) * 6); send(g, 0.4); },
    timbales(t, m, v) { const g = ac.createGain(); env(g, t, 0.003, 0.9, v); const o = osc('sine', mtof(m) * 1.5, t, t + 1, g); o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.06); send(g, 0.3); noise(t, 0.12, 900, 200, 0.7, v * 0.35, 'lowpass', mus, 0.2); },
    tambours(t, v) { const g = ac.createGain(); env(g, t, 0.002, 0.7, v); const o = osc('sine', 75, t, t + 0.8, g); o.frequency.exponentialRampToValueAtTime(38, t + 0.35); send(g, 0.35); noise(t, 0.09, 1600, 400, 1, v * 0.3, 'bandpass', mus, 0.2); },
    enclume(t, m, v) { I.cloches(t, m, v * 0.7); noise(t, 0.05, 6000, 3000, 3, v * 0.4, 'bandpass', mus, 0.3); },
    souffle(t, d, v) { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.setValueAtTime(2000, t); f.frequency.linearRampToValueAtTime(7000, t + d); const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25); s.connect(f); f.connect(g); send(g, 0.6); s.start(t); s.stop(t + d + 0.3); },
  };
  // les motifs d'un morceau : une graine donne la mélodie (deux mesures), l'arpège, le rythme des cuivres et celui des tambours
  function motifs(T) {
    let x = T.seed * 9301 + 49297; const r = () => (x = (x * 16807) % 2147483647) / 2147483647, n = T.beats * 2;
    const mel = (len) => { const L = []; let at = 0, d = 0; while (at < len) { const du = [1, 1, 2, 2, 3, 4][Math.floor(r() * 6)]; d += [-2, -1, -1, 1, 1, 2, 0, 3][Math.floor(r() * 8)]; d = Math.max(-2, Math.min(7, d)); L.push([at, Math.min(du, len - at), d, r() < 0.15]); at += du; } return L; };
    return { a: mel(n * 2), b: mel(n * 2), arp: Array.from({ length: n }, () => Math.floor(r() * 4)), br: Array.from({ length: n }, (_, i) => i === 0 || r() < 0.4), dr: Array.from({ length: n }, (_, i) => i % T.beats === 0 ? 2 : r() < (T.sync ? 0.5 : 0.25) ? 1 : 0) };
  }
  function bar(t) {
    if (next !== cur) { cur = next; barN = 0; mot = null; }
    const T = TR[cur], M = mot || (mot = motifs(T)), beat = 60 / T.bpm, e = beat / 2, n = T.beats * 2, len = beat * T.beats;
    const B = Math.floor(barN / 16) % 2 === 1, prog = B ? T.B : T.A, deg = prog[barN % 8], sc = MODES[T.mode], L = sc.length, tr = B ? T.lift || 0 : 0;
    const note = (d, o = 0) => T.root + tr + sc[((d % L) + L) % L] + 12 * (Math.floor(d / L) + o);
    const ch = [note(deg, -1), note(deg + 2, -1), note(deg + 4, -1)], fight = T.always || combat > 0.5, k = fight ? 0.55 : 1, ph = barN % 4;
    const C = T.calm, F = fight ? T.fight : [];
    // le calme
    if (C.includes('nappe')) I.nappe(t, ch, 0.018 * k, len * 1.05);
    if (C.includes('bourdon')) I.bourdon(t, note(0, -2), 0.05 * k, len);
    if (C.includes('choeur') && !F.includes('choeur') && ph % 2 === 0) ch.forEach((m, i) => I.choeur(t, m + 12, i ? 0.03 : 0.04, len * 2));
    const arpI = C.includes('harpe') ? 'harpe' : C.includes('celesta') ? 'celesta' : null;
    if (arpI && ph !== 3) for (let i = 0; i < n; i++) if (!fight || i % 2 === 0) I[arpI](t + i * e, ch[M.arp[i] % 3] + 12 * (M.arp[i] === 3 ? 2 : 1), 0.05 * k);
    // la mélodie : deux mesures de motif, la réponse un ton plus haut, puis une note tenue ; jouée par les cloches au calme, par les cuivres (ou les cordes) au combat
    const lead = fight ? (B ? 'cuivres' : F.includes('cordes') ? 'cordesL' : 'cuivres') : C.includes('cloches') ? 'cloches' : C.includes('flute') ? 'flute' : C.includes('celesta') ? 'celesta' : 'choeur';
    const mel = B ? M.b : M.a, half = ph % 2, up = ph >= 2 ? 2 : 0;
    if (ph < 3 || barN % 16 >= 12) for (const [at, du, d, rest] of mel) {
      if (rest || Math.floor(at / n) !== half) continue;
      const tt = t + (at - half * n) * e, m = note(deg + d + up, 1), dd = du * e;
      if (lead === 'cloches') I.cloches(tt, m, 0.07); else if (lead === 'flute') I.flute(tt, m, 0.05, dd); else if (lead === 'celesta') I.celesta(tt, m, 0.08);
      else if (lead === 'cuivres') I.cuivres(tt, m - 12, 0.05, dd); else if (lead === 'cordesL') I.cordes(tt, [m], 0.035, dd); else I.choeur(tt, m, 0.05, dd * 1.4);
    } else if (!fight && C.includes('cloches')) I.cloches(t, note(deg, 1), 0.06);
    // le combat : l'orchestre
    if (F.includes('cordes')) I.cordes(t, ch.map(m => m + 12), 0.016, len, true);
    if (F.includes('choeur') && ph % 2 === 0) ch.forEach((m, i) => I.choeur(t, m + 12, i ? 0.035 : 0.045, len * 2));
    if (F.includes('cuivres')) for (let i = 0; i < n; i++) if (M.br[i]) I.cuivres(t + i * e, note(deg, -2) + (i % 4 === 3 ? 7 : 0), 0.05, e * 0.8);
    for (let i = 0; i < n; i++) {
      const dr = M.dr[i]; if (!dr) continue;
      if (F.includes('timbales')) I.timbales(t + i * e, note(0, -2) + (dr === 2 ? 0 : 7), dr === 2 ? 0.3 : 0.16);
      if (F.includes('tambours')) I.tambours(t + i * e, dr === 2 ? 0.45 : 0.22);
    }
    // la pulsation : même au calme, une basse en croches et un battement sourd font avancer la musique (sauf menu, ange, diable)
    if (T.fight.length) {
      const pz = fight ? 0.05 : 0.03;
      for (let i = 0; i < n; i++) if (fight || i % 2 === 0) I.cordes(t + i * e, [note(deg, -2) + (i % 4 === 2 ? 7 : 0)], pz, e * 0.6);
      for (let b = 0; b < T.beats; b++) if (fight ? !M.dr[b * 2] : b % 2 === 0) I.tambours(t + b * beat, fight ? 0.3 : 0.12);
      if (fight && ph === 0) I.cuivres(t, note(deg, -1), 0.06, beat * 0.9);   // un coup de cuivres à chaque phrase
    }
    if (C.includes('enclume') && barN % 2 === 0) I.enclume(t + beat * (T.beats - 1), note(deg, 1), 0.08);
    // les relances
    if (barN % 8 === 7) { if (fight && (F.includes('timbales') || F.includes('tambours'))) for (let i = 0; i < 6; i++) I.timbales(t + len - beat + i * beat / 6, note(0, -2), 0.08 + i * 0.03); else if (C.includes('cloches') || C.includes('celesta')) for (let i = 0; i < 5; i++) I.celesta(t + len - beat + i * beat / 5, note(deg + 6 - i, 2), 0.04); }
    if (barN % 16 === 15) I.souffle(t + len - beat * 1.5, beat * 1.5, fight ? 0.06 : 0.03);
    barN++; return len;
  }
  function schedule() {
    if (!on || !ac) return;
    combat += ((combatT ? 1 : 0) - combat) * 0.15;
    while (musT < ac.currentTime + 0.8) musT += bar(musT);
  }
  return {
    ...S,
    start() { init(); if (ac.state === 'suspended') ac.resume(); if (!on) { on = true; musT = ac.currentTime + 0.1; clearInterval(musTimer); musTimer = setInterval(schedule, 200); } },
    stop() { on = false; clearInterval(musTimer); if (ac && ac.state === 'running') ac.suspend(); },
    setCombat(v) { combatT = v; },
    setTrack(id) { if (TR[id]) next = id; },
    setVol(m, f) { vol.music = m; vol.fx = f; if (ac) { mus.gain.value = m * 0.5; fx.gain.value = f; } },
    get on() { return on; },
    vol,
  };
}
