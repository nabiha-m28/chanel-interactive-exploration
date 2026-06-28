new p5(function (p) {
  let cx, cy;
  let bloomProgress = 0;
  let bloomDone = false;
  let introHidden = false;
  let started = false;
  let hoveredId = -1;
  let selectedId = -1;
  let petalBloom = [];
  let petalLift = [];
  let particles = [];
  let frame = 0;
  let R = 0, innerR = 0;
  let bloomRaw = 0;
  let quiltCanvas = null;

  const NUM_OUTER = 8;
  const NUM_MID = 7;
  const NUM_INNER = 5;
  const BLOOM_SPEED = 0.004;

  const LIGHT_X = -0.55;
  const LIGHT_Y = -0.65;

  p.setup = function () {
    const wrap = document.getElementById('canvas-wrap');
    const cnv = p.createCanvas(wrap.offsetWidth, wrap.offsetHeight);
    cnv.parent('canvas-wrap');
    computeSizes();
    for (let i = 0; i < NUM_OUTER; i++) { petalBloom[i] = 0; petalLift[i] = 0; }
    for (let i = 0; i < 50; i++) spawnParticle(true);
    document.getElementById('close-btn').addEventListener('click', closePanel);
    document.getElementById('backdrop').addEventListener('click', closePanel);
    document.getElementById('intro-overlay').addEventListener('click', startBloom);
    if (localStorage.getItem('camellia_selectedId') !== null) {
      startBloom();
      bloomRaw = 1;
      bloomProgress = 1;
    }
  };

  function computeSizes() {
    const m = Math.min(p.width, p.height);
    R = m * 0.30;
    innerR = m * 0.055;
    cx = p.width / 2;
    cy = p.height / 2 + 6;
  }

  p.draw = function () {
    p.clear();
    p.background(6, 6, 6);
    drawQuiltBackground();
    frame++;
    if (started) {
      bloomRaw = Math.min(1, bloomRaw + BLOOM_SPEED);
      bloomProgress = 1 - Math.pow(1 - bloomRaw, 3);
    }
    if (started && !introHidden) {
      introHidden = true;
      document.getElementById('intro-overlay').classList.add('hidden');
    }
    const outerExt = p.constrain(p.map(bloomProgress, 0.52, 0.52 + 0.5, 0, 1), 0, 1);
    if (outerExt > 0.5 && !document.getElementById('hint-text').classList.contains('visible')) {
      document.getElementById('hint-text').classList.add('visible');
    }
    if (bloomProgress >= 1 && !bloomDone) {
      bloomDone = true;
      const saved = localStorage.getItem('camellia_selectedId');
      if (saved !== null) {
        const idx = parseInt(saved, 10);
        if (!isNaN(idx) && idx >= 0 && idx < NUM_OUTER && PETALS[idx]) {
          openPanel(idx);
        }
      }
    }

    drawFloorGlow();
    drawVignette();
    updateParticles();
    drawParticles();
    drawRing(NUM_OUTER, R * 0.62, R * 0.58, 0, 0.52, true);
    drawRing(NUM_MID, R * 0.36, R * 0.40, Math.PI / NUM_MID, 0.28, false);
    drawRing(NUM_INNER, R * 0.16, R * 0.22, Math.PI / NUM_INNER * 0.6, 0.00, false);
    drawCenterBud();
    animateLerps();
  };

  function drawQuiltBackground() {
    if (!quiltCanvas || quiltCanvas.width !== p.width || quiltCanvas.height !== p.height) {
      quiltCanvas = document.createElement('canvas');
      quiltCanvas.width = p.width;
      quiltCanvas.height = p.height;
      const qctx = quiltCanvas.getContext('2d');

      qctx.fillStyle = 'rgb(6,6,6)';
      qctx.fillRect(0, 0, p.width, p.height);

      const diamondSize = 140;
      const diag = Math.sqrt(p.width * p.width + p.height * p.height);
      const cx2 = p.width / 2, cy2 = p.height / 2;

      function drawStitchSet(angleRad, color, dashOffset) {
        qctx.save();
        qctx.translate(cx2, cy2);
        qctx.rotate(angleRad);
        qctx.strokeStyle = color;
        qctx.lineWidth = 1.4;
        qctx.setLineDash([5, 4]);
        qctx.lineDashOffset = dashOffset;
        for (let off = -diag; off < diag; off += diamondSize) {
          qctx.beginPath();
          qctx.moveTo(off, -diag);
          qctx.lineTo(off, diag);
          qctx.stroke();
        }
        qctx.restore();
      }

      drawStitchSet(Math.PI / 4, 'rgba(235, 225, 205, 0.15)', 2);
      drawStitchSet(-Math.PI / 4, 'rgba(235, 225, 205, 0.15)', 2);
      drawStitchSet(Math.PI / 4, 'rgba(0,0,0,0.22)', 1.5);
      drawStitchSet(-Math.PI / 4, 'rgba(0,0,0,0.22)', 3.5);
    }

    p.drawingContext.drawImage(quiltCanvas, 0, 0);
  }
  function drawRing(count, ringDist, petalRadius, angleOffset, bloomDelay, interactive) {
    let ring = [];
    for (let i = 0; i < count; i++) {
      const angle = p.map(i, 0, count, 0, p.TWO_PI) + angleOffset - p.HALF_PI;
      const ext = p.constrain(p.map(bloomProgress, bloomDelay, bloomDelay + 0.5, 0, 1), 0, 1);
      if (interactive) petalBloom[i] = ext;
      if (ext < 0.01) continue;

      const lift = interactive ? petalLift[i] * 16 : 0;
      const px = cx + Math.cos(angle) * ringDist * ext;
      const py = cy + Math.sin(angle) * ringDist * ext - lift;
      const pr = petalRadius * ext * (interactive && petalLift[i] > 0.1 ? 1 + petalLift[i] * 0.2 : 1);

      const tintSeed = Math.sin(i * 12.9898 + count * 78.233) * 0.5 + 0.5;
      ring.push({ i, angle, px, py, pr, ext, interactive, tintSeed });
    }
    ring.sort((a, b) => {
      if (interactive) {
        const aIsZero = a.i === 0;
        const bIsZero = b.i === 0;
        if (aIsZero && !bIsZero) return 1;
        if (bIsZero && !aIsZero) return -1;
      }
      return a.py - b.py;
    });
    ring.forEach(({ i, angle, px, py, pr, ext, interactive: inter, tintSeed }) => {
      const isHov = inter && hoveredId === i;
      const isSel = inter && selectedId === i;
      drawRealisticPetal(px, py, pr, angle, ext, isHov, isSel, inter ? i : -1, tintSeed);
    });
  }

  function petalPath(ctx, rX, rY) {
    ctx.beginPath();
    ctx.moveTo(0, -rY * 0.85);
    ctx.bezierCurveTo(rX * 1.05, -rY * 0.95, rX * 1.15, rY * 0.25, rX * 0.6, rY * 0.85);
    ctx.bezierCurveTo(rX * 0.3, rY * 1.1, -rX * 0.3, rY * 1.1, -rX * 0.6, rY * 0.85);
    ctx.bezierCurveTo(-rX * 1.15, rY * 0.25, -rX * 1.05, -rY * 0.95, 0, -rY * 0.85);
    ctx.closePath();
  }

  function drawRealisticPetal(px, py, pr, angle, ext, isHov, isSel, petalIdx, tintSeed = 0.5) {
    const ctx = p.drawingContext;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
    ctx.shadowBlur = pr * 0.7;
    ctx.shadowOffsetX = pr * 0.05;
    ctx.shadowOffsetY = pr * 0.14;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle + Math.PI * 0.5);

    const rX = pr * 1.05;
    const rY = pr * 0.92;

    const lightInLocal_x = LIGHT_X * Math.cos(-(angle + Math.PI * 0.5)) - LIGHT_Y * Math.sin(-(angle + Math.PI * 0.5));
    const lightInLocal_y = LIGHT_X * Math.sin(-(angle + Math.PI * 0.5)) + LIGHT_Y * Math.cos(-(angle + Math.PI * 0.5));

    const hx = lightInLocal_x * rX * 0.38;
    const hy = lightInLocal_y * rY * 0.38;

    const baseGrad = ctx.createRadialGradient(hx, hy, 0, hx * 0.3, hy * 0.3, pr * 1.25);
    const t = (tintSeed - 0.5) * 6;
    baseGrad.addColorStop(0.00, `rgb(255, 255, 255)`);
    baseGrad.addColorStop(0.18, `rgb(${252 + t}, ${251 + t * 0.8}, ${250 + t * 0.6})`);
    baseGrad.addColorStop(0.42, `rgb(${238 + t}, ${235 + t * 0.8}, ${230 + t * 0.6})`);
    baseGrad.addColorStop(0.68, `rgb(${210 + t}, ${205 + t * 0.8}, ${198 + t * 0.6})`);
    baseGrad.addColorStop(0.85, `rgb(${185 + t}, ${178 + t * 0.8}, ${169 + t * 0.6})`);
    baseGrad.addColorStop(1.00, `rgb(${155 + t}, ${147 + t * 0.8}, ${138 + t * 0.6})`);

    ctx.fillStyle = baseGrad;
    petalPath(ctx, rX, rY);
    ctx.fill();

    const curlGrad = ctx.createLinearGradient(0, -rY, 0, rY);
    curlGrad.addColorStop(0, 'rgba(0,0,0,0.12)');
    curlGrad.addColorStop(0.4, 'rgba(255,255,255,0.05)');
    curlGrad.addColorStop(0.75, 'rgba(255,255,255,0.15)');
    curlGrad.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = curlGrad;
    petalPath(ctx, rX, rY);
    ctx.fill();

    const baseShadow = ctx.createRadialGradient(0, -rY * 0.5, 0, 0, -rY * 0.5, rY * 0.6);
    baseShadow.addColorStop(0, 'rgba(0,0,0,0.25)');
    baseShadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = baseShadow;
    petalPath(ctx, rX, rY);
    ctx.fill();

    ctx.restore();
    ctx.restore();
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle + Math.PI * 0.5);

    const sx = LIGHT_X * pr * 0.30;
    const sy = LIGHT_Y * pr * 0.28;
    const specR = pr * 0.28;

    const specGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, specR);
    specGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
    specGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.45)');
    specGrad.addColorStop(0.7, 'rgba(255, 255, 255, 0.12)');
    specGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.00)');

    ctx.fillStyle = specGrad;
    petalPath(ctx, pr * 1.02, pr * 0.80);
    ctx.clip();
    ctx.beginPath();
    ctx.arc(sx, sy, specR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle + Math.PI * 0.5);
    ctx.strokeStyle = 'rgba(130, 122, 113, 0.30)';
    ctx.lineWidth = 0.8;
    petalPath(ctx, pr * 1.02, pr * 0.80);
    ctx.stroke();

    ctx.save();
    ctx.globalCompositeOperation = 'lighten';
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = pr * 0.05;
    petalPath(ctx, pr * 0.96, pr * 0.75);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(-pr * 0.55, -pr * 0.28);
    ctx.bezierCurveTo(
      -pr * 0.1, pr * 0.05,
      pr * 0.05, pr * 0.15,
      -pr * 0.2, pr * 0.58
    );
    ctx.strokeStyle = 'rgba(160, 152, 142, 0.22)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pr * 0.2, -pr * 0.55);
    ctx.quadraticCurveTo(pr * 0.35, 0, pr * 0.15, pr * 0.45);
    ctx.strokeStyle = 'rgba(160, 152, 142, 0.12)';
    ctx.lineWidth = 0.6;
    ctx.stroke();

    ctx.restore();

    if (isHov || isSel) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle + Math.PI * 0.5);
      ctx.strokeStyle = isSel
        ? 'rgba(201, 169, 110, 0.7)'
        : 'rgba(201, 169, 110, 0.4)';
      ctx.lineWidth = 1.2;
      petalPath(ctx, pr * 1.02, pr * 0.80);
      ctx.stroke();
      ctx.restore();
    }

    if (petalIdx >= 0 && ext > 0.5 && PETALS[petalIdx]) {
      const data = PETALS[petalIdx];
      const alpha = p.map(ext, 0.5, 0.85, 0, 1, true);
      const lx = px + Math.cos(angle) * pr * 1.35;
      const ly = py + Math.sin(angle) * pr * 1.35;

      p.push();
      p.translate(lx, ly);
      p.textAlign(p.CENTER, p.CENTER);
      p.textFont('Montserrat, Helvetica Neue, sans-serif');

      if (isHov || isSel) {
        p.textSize(16);
        p.fill(222, 196, 150, 255 * alpha);
      } else {
        p.textSize(14);
        p.fill(235, 230, 220, 200 * alpha);
      }

      p.text(data.label, 0, 0);
      p.pop();
    }
  }

  function drawCenterBud() {
    const ctx = p.drawingContext;
    const ba = p.constrain(p.map(bloomProgress, 0.00, 0.00 + 0.5, 0, 1), 0, 1);

    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, innerR * 5);
    halo.addColorStop(0, `rgba(255,255,255,${0.10 * ba})`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR * 5, 0, Math.PI * 2);
    ctx.fill();

    const layers = [
      { r: innerR * 0.42, hx: -0.20, hy: -0.25 },
    ];
    layers.forEach(({ r, hx, hy }) => {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = r * 0.6;
      ctx.shadowOffsetY = r * 0.1;

      const g = ctx.createRadialGradient(
        cx + hx * r, cy + hy * r, 0,
        cx, cy, r * 1.1
      );
      g.addColorStop(0.00, `rgba(255,255,255,${ba})`);
      g.addColorStop(0.30, `rgba(248,246,242,${ba})`);
      g.addColorStop(0.60, `rgba(220,215,208,${ba})`);
      g.addColorStop(0.82, `rgba(188,182,173,${ba})`);
      g.addColorStop(1.00, `rgba(150,143,134,${ba})`);

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const specG = ctx.createRadialGradient(
        cx + hx * r * 0.7, cy + hy * r * 0.7, 0,
        cx + hx * r * 0.7, cy + hy * r * 0.7, r * 0.5
      );
      specG.addColorStop(0, `rgba(255,255,255,${0.85 * ba})`);
      specG.addColorStop(0.5, `rgba(255,255,255,${0.25 * ba})`);
      specG.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = specG;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(cx + hx * r * 0.7, cy + hy * r * 0.7, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    const pulse = Math.sin(frame * 0.03) * 0.5 + 0.5;
    p.noFill();
    p.stroke(255, 255, 255, 10 * pulse * ba);
    p.strokeWeight(0.5);
    p.ellipse(cx, cy, innerR * 6 + pulse * 4);
  }

  function drawFloorGlow() {
    const gR = R * 3.2 * bloomProgress;
    const g = p.drawingContext.createRadialGradient(cx, cy, 0, cx, cy, gR);
    g.addColorStop(0, 'rgba(255,248,235,0.12)');
    g.addColorStop(0.35, 'rgba(230,210,170,0.05)');
    g.addColorStop(0.7, 'rgba(180,160,120,0.018)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    p.drawingContext.fillStyle = g;
    p.drawingContext.beginPath();
    p.drawingContext.arc(cx, cy, gR, 0, Math.PI * 2);
    p.drawingContext.fill();
  }

  function drawVignette() {
    const ctx = p.drawingContext;
    const g = ctx.createRadialGradient(
      p.width / 2, p.height / 2, p.height * 0.35,
      p.width / 2, p.height / 2, p.height * 0.75
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, p.width, p.height);
  }

  function spawnParticle(randomY = false) {
    const a = p.random(p.TWO_PI), d = p.random(R * 0.4, R * 1.8);
    particles.push({
      x: cx + Math.cos(a) * d,
      y: randomY ? p.random(p.height) : cy + Math.sin(a) * d,
      vx: p.random(-0.1, 0.1), vy: p.random(-0.3, -0.07),
      life: 1, decay: p.random(0.003, 0.007),
      size: p.random(0.5, 1.5), alpha: p.random(6, 22),
    });
  }
  function updateParticles() {
    if (bloomProgress > 0.3 && p.random() < 0.18) spawnParticle();
    particles = particles.filter(pt => pt.life > 0);
    particles.forEach(pt => { pt.x += pt.vx; pt.y += pt.vy; pt.life -= pt.decay; });
  }
  function drawParticles() {
    p.noStroke();
    particles.forEach(pt => {
      p.fill(240, 235, 225, pt.alpha * pt.life * bloomProgress);
      p.ellipse(pt.x, pt.y, pt.size);
    });
  }

  function animateLerps() {
    for (let i = 0; i < NUM_OUTER; i++) {
      const t = selectedId === i ? 1 : hoveredId === i ? 0.85 : 0;
      petalLift[i] += (t - petalLift[i]) * 0.18;
    }
  }

  function getHitPetal(mx, my) {
    for (let i = 0; i < NUM_OUTER; i++) {
      if (petalBloom[i] < 0.5) continue;
      const angle = p.map(i, 0, NUM_OUTER, 0, p.TWO_PI) - p.HALF_PI;
      const px = cx + Math.cos(angle) * R * 0.72 * petalBloom[i];
      const py = cy + Math.sin(angle) * R * 0.72 * petalBloom[i];
      const pr = R * 0.50 * petalBloom[i];
      if (Math.hypot(mx - px, my - py) <= pr) return i;
    }
    return -1;
  }

  p.mouseMoved = function () {
    hoveredId = getHitPetal(p.mouseX, p.mouseY);
    document.getElementById('canvas-wrap').style.cursor = hoveredId >= 0 ? 'pointer' : 'default';
  };

  p.mousePressed = function () {
    const hit = getHitPetal(p.mouseX, p.mouseY);
    if (hit >= 0) openPanel(hit);
  };

  p.touchStarted = function () {
    const hit = getHitPetal(p.touches[0]?.x ?? p.mouseX, p.touches[0]?.y ?? p.mouseY);
    if (hit >= 0) openPanel(hit);
    return false;
  };

  p.windowResized = function () {
    const wrap = document.getElementById('canvas-wrap');
    p.resizeCanvas(wrap.offsetWidth, wrap.offsetHeight);
    computeSizes();
  };

  function openPanel(idx) {
    selectedId = idx;
    localStorage.setItem('camellia_selectedId', idx);
    document.getElementById('hint-text').classList.add('hidden-hint');
    const d = PETALS[idx];
    document.getElementById('panel-eyebrow').textContent = d.eyebrow;
    document.getElementById('panel-title').textContent = d.label;
    document.getElementById('panel-year').textContent = d.year;
    document.getElementById('panel-body').textContent = d.body;
    document.getElementById('panel-quote').textContent = '\u201C' + d.quote + '\u201D';

    const img = document.getElementById('panel-image');
    img.classList.remove('loaded');
    if (d.image) {
      img.src = d.image;
      img.alt = d.label;
      img.style.display = 'block';
      img.onload = () => img.classList.add('loaded');
    } else {
      img.style.display = 'none';
    }
    document.getElementById('detail-panel').classList.add('open');
    document.getElementById('detail-panel').setAttribute('aria-hidden', 'false');
    document.getElementById('backdrop').classList.add('visible');
  }

  function closePanel() {
    selectedId = -1;
    localStorage.removeItem('camellia_selectedId');
    document.getElementById('detail-panel').classList.remove('open');
    document.getElementById('detail-panel').setAttribute('aria-hidden', 'true');
    document.getElementById('backdrop').classList.remove('visible');
  }

  function startBloom() {
    if (started) return;
    started = true;
    console.log('startBloom fired, started =', started);
    document.getElementById('intro-overlay').classList.add('fade-out');
  }

}, document.body);
