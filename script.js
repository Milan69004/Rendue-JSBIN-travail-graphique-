document.addEventListener("DOMContentLoaded", () => {
  const COUNTRIES = [
    { name: "Canada",   pct: 78, info: "Hiver long, vastes zones enneigées." },
    { name: "Russie",   pct: 74, info: "Sibérie : enneigement étendu et durable." },
    { name: "Norvège",  pct: 62, info: "Latitude + relief : neige fréquente." },
    { name: "Suède",    pct: 58, info: "Nord très enneigé." },
    { name: "Finlande", pct: 56, info: "Hiver stable, neige régulière." },
    { name: "Islande",  pct: 48, info: "Climat froid, neige + glaciers." }
  ];

  const canvas = document.getElementById("chartCanvas");
  const frame  = document.getElementById("chartFrame");
  const grid   = document.getElementById("countryGrid");
  const instructionsText = document.getElementById("instructionsText");

  if (!canvas || !frame || !grid || !instructionsText) {
    console.error("Éléments manquants (chartCanvas, chartFrame, countryGrid, instructionsText).");
    return;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  let W = 0, H = 0;

  let activeIndex = -1;
  let isHoveringCard = false;

  let animStart = performance.now();

  // Un peu plus de marge + espace pour labels
  const pad = { l: 85, r: 70, t: 80, b: 110 };
  let pts = [];

  // NEIGE PLUS AGRESSIVE
  const SNOW_PER_COUNTRY = 140; //  beaucoup plus de flocons
  const localSnow = COUNTRIES.map(() => []);

  function rand(min, max) { return min + Math.random() * (max - min); }

  function resize() {
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    W = frame.clientWidth;
    H = frame.clientHeight;

    canvas.width  = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    buildPoints();
    initLocalSnow();
  }
  window.addEventListener("resize", resize);

  function buildPoints() {
    const innerH = H - pad.t - pad.b;
    const yFromPct = (pct) => pad.t + innerH * (1 - pct / 100);

    const maxUsableW = W - pad.l - pad.r;
    const step = maxUsableW / (COUNTRIES.length - 1);

    pts = COUNTRIES.map((c, i) => {
      const x = pad.l + step * i;
      const y = yFromPct(c.pct);
      return { x, y };
    });
  }

  function roundedClip(radius) {
    ctx.beginPath();
    const r = radius;
    ctx.moveTo(r, 0);
    ctx.arcTo(W, 0, W, H, r);
    ctx.arcTo(W, H, 0, H, r);
    ctx.arcTo(0, H, 0, 0, r);
    ctx.arcTo(0, 0, W, 0, r);
    ctx.closePath();
    ctx.clip();
  }

  function drawGrid() {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);

    const cols = 8;
    const rows = 10;
    ctx.lineWidth = 1;

    for (let i = 0; i <= cols; i++) {
      const x = pad.l + (W - pad.l - pad.r) * (i / cols);
      ctx.strokeStyle = i % 2 === 0 ? "rgba(255,255,255,.06)" : "rgba(255,255,255,.04)";
      ctx.beginPath(); ctx.moveTo(x, pad.t - 50); ctx.lineTo(x, H - pad.b + 70); ctx.stroke();
    }
    for (let j = 0; j <= rows; j++) {
      const y = pad.t + (H - pad.t - pad.b) * (j / rows);
      ctx.strokeStyle = j % 2 === 0 ? "rgba(255,255,255,.06)" : "rgba(255,255,255,.04)";
      ctx.beginPath(); ctx.moveTo(pad.l - 60, y); ctx.lineTo(W - pad.r + 60, y); ctx.stroke();
    }
  }

  // Neige : plus dense, plus rapide, zone un peu plus large sous le point
  function initLocalSnow() {
    for (let i = 0; i < COUNTRIES.length; i++) {
      localSnow[i] = [];
      for (let k = 0; k < SNOW_PER_COUNTRY; k++) {
        localSnow[i].push(makeSnowParticle(i, true));
      }
    }
  }

  function makeSnowParticle(i, spawnNearPoint) {
    const p = pts[i] || { x: W / 2, y: H / 2 };

    const zoneW = 110;        // plus large qu’avant
    const startY = p.y + 10;  // juste sous le point

    return {
      x: p.x + rand(-zoneW / 2, zoneW / 2),
      y: spawnNearPoint ? startY + rand(0, 30) : rand(p.y, H),
      r: rand(0.9, 2.6),      //  flocons légèrement plus gros
      vy: rand(2.2, 5.2),     //  plus rapide (agressif)
      vx: rand(-0.35, 0.35),  //  plus de “vent”
      drift: rand(0.0, Math.PI * 2),
      zoneW
    };
  }

  function drawLocalSnow(i, tNow) {
    const p = pts[i];
    if (!p) return;

    const t = tNow * 0.001;
    const half = 55; // zoneW/2 cohérent avec 110
    const left = p.x - half;
    const right = p.x + half;

    for (const s of localSnow[i]) {
      s.y += s.vy;
      s.x += s.vx + Math.sin(t * 1.2 + s.drift) * 0.25; // ↑ plus mouvement

      if (s.x < left) s.x = right;
      if (s.x > right) s.x = left;

      // respawn quand sort en bas
      if (s.y > H - pad.b + 30) {
        const ns = makeSnowParticle(i, true);
        s.x = ns.x; s.y = ns.y; s.r = ns.r; s.vy = ns.vy; s.vx = ns.vx; s.drift = ns.drift;
      }

      ctx.beginPath();
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function getHoverPoint(mx, my) {
    for (let i = 0; i < pts.length; i++) {
      const dx = mx - pts[i].x;
      const dy = my - pts[i].y;
      if (dx * dx + dy * dy < 18 * 18) return i;
    }
    return -1;
  }

  canvas.addEventListener("mousemove", (e) => {
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;

    const idx = getHoverPoint(mx, my);

    if (idx !== -1) {
      activeIndex = idx;
      instructionsText.textContent = `${COUNTRIES[idx].name} — ${COUNTRIES[idx].pct}% : ${COUNTRIES[idx].info}`;
      dimCards(idx);
    } else if (!isHoveringCard) {
      activeIndex = -1;
      undimCards();
      resetInstructions();
    }
  });

  canvas.addEventListener("mouseleave", () => {
    if (!isHoveringCard) {
      activeIndex = -1;
      undimCards();
      resetInstructions();
    }
  });

  function easeOutCubic(x){ return 1 - Math.pow(1 - x, 3); }

  function drawChart(tNow) {
    const p = Math.min(1, (tNow - animStart) / 900);
    const progress = easeOutCubic(p);
    const baseline = H - pad.b;

    // reveal
    ctx.save();
    ctx.beginPath();
    const revealRight = pad.l + (W - pad.l - pad.r) * progress;
    ctx.rect(0, 0, revealRight, H);
    ctx.clip();

    // area
    ctx.beginPath();
    ctx.moveTo(pts[0].x, baseline);
    ctx.lineTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[pts.length - 1].x, baseline);
    ctx.closePath();
    ctx.fillStyle = "rgba(20, 70, 110, 0.55)";
    ctx.fill();

    // line
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.restore();

    // points + labels
    for (let i = 0; i < pts.length; i++) {
      const isActive = (activeIndex === i);
      const hasActive = (activeIndex !== -1);
      const a = !hasActive ? 1 : (isActive ? 1 : 0.35);

      // point
      ctx.save();
      ctx.globalAlpha = a;
      const pulse = isActive ? (1.8 + Math.sin(tNow * 0.012) * 1.1) : 0;
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, 6.8 + pulse, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.fill();
      ctx.restore();

      //  label plus haut (plus d’espace avec la courbe)
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.font = "800 14px Montserrat, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";

      const minX = pad.l + 12;
      const maxX = W - pad.r - 12;
      const lx = Math.max(minX, Math.min(maxX, pts[i].x));

      const LABEL_OFFSET_Y = 26; // ↑ avant ~14 : on éloigne plus
      ctx.fillText(COUNTRIES[i].name, lx, pts[i].y - LABEL_OFFSET_Y);
      ctx.restore();
    }
  }

  function loop(tNow) {
    ctx.save();
    roundedClip(26);

    drawGrid();
    drawChart(tNow);

    // neige uniquement sous le point survolé
    if (activeIndex !== -1) {
      drawLocalSnow(activeIndex, tNow);
    }

    ctx.restore();
    requestAnimationFrame(loop);
  }

  // cards
  function renderCards() {
    grid.innerHTML = "";

    COUNTRIES.forEach((c, i) => {
      const card = document.createElement("div");
      card.className = "countryCard" + (i % 2 ? " isBlack" : "");
      card.innerHTML = `
        <div class="cardTop">
          <div class="cardPercent">${c.pct}%</div>
          <div class="cardUnit">NEIGE</div>
        </div>
        <div class="cardCountry">${c.name}</div>
        <div class="cardNote">${c.info}</div>
      `;

      card.addEventListener("mouseenter", () => {
        isHoveringCard = true;
        activeIndex = i;
        instructionsText.textContent = `${c.name} — ${c.pct}% : ${c.info}`;
        dimCards(i);
      });

      card.addEventListener("mouseleave", () => {
        isHoveringCard = false;
        activeIndex = -1;
        undimCards();
        resetInstructions();
      });

      grid.appendChild(card);
    });
  }

  function dimCards(i){
    [...grid.children].forEach((el, idx) => el.classList.toggle("dim", idx !== i));
  }
  function undimCards(){
    [...grid.children].forEach((el) => el.classList.remove("dim"));
  }
  function resetInstructions(){
    instructionsText.textContent =
      "Survole un pays : la neige (plus dense) apparaît juste sous son point et le pays est mis en avant.";
  }

  renderCards();
  resize();
  requestAnimationFrame(loop);
});
