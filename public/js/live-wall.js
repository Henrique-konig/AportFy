// =========================================================
// AportFy — live-wall.js
// Fundos animados ("fx-") desenhados num <canvas> atrás do app, reagindo ao mouse
// (e ao toque). Sem mouse por perto, um "cursor fantasma" passeia para o fundo seguir vivo.
// Para sozinho com a aba escondida e quando o fundo não é animado.
// =========================================================

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const CYAN = [34, 211, 238], VIOLET = [168, 85, 247], PINK = [236, 72, 153];

let canvas, ctx, raf = 0, fx = null, s = null, W = 0, H = 0, dpr = 1, last = 0, currentId = null;
const mouse = { x: 0, y: 0, sx: 0, sy: 0, speed: 0, at: -1e9, clicks: [] };

function accent() {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--accent-500").trim().split(/\s+/).map(Number);
  return v.length === 3 && v.every(Number.isFinite) ? v : [25, 245, 138];
}

/** Brilho redondo pré-desenhado (desenhar gradiente por partícula pesaria). */
function glow(c, r) {
  const g = Object.assign(document.createElement("canvas"), { width: r * 2, height: r * 2 });
  const x = g.getContext("2d");
  const grad = x.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, rgba(c, 1));
  grad.addColorStop(0.25, rgba(c, 0.45));
  grad.addColorStop(1, rgba(c, 0));
  x.fillStyle = grad;
  x.fillRect(0, 0, r * 2, r * 2);
  return g;
}

/** Fundo parado pré-desenhado (degradês), copiado a cada quadro. */
function backdrop(paint) {
  const b = Object.assign(document.createElement("canvas"), { width: Math.ceil(W), height: Math.ceil(H) });
  paint(b.getContext("2d"));
  return b;
}
const radial = (c, x, y, r, stops) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  return g;
};

/* ---------------- Efeitos: init(s) prepara, draw(s, t, dt, p) desenha um quadro ---------------- */
const EFFECTS = {
  "fx-aurora": {
    init(s) {
      s.acc = accent();
      s.blobs = [s.acc, CYAN, VIOLET, PINK].map((c, i) => ({ c, ph: i * 1.7, sp: 0.00011 + i * 0.00003 }));
    },
    draw(s, t, dt, p) {
      ctx.fillStyle = "#04050b";
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      const R = Math.max(W, H) * 0.55;
      s.blobs.forEach((b) => {
        const x = W * (0.5 + 0.38 * Math.sin(t * b.sp + b.ph)), y = H * (0.5 + 0.34 * Math.cos(t * b.sp * 1.3 + b.ph * 2));
        ctx.fillStyle = radial(ctx, x, y, R, [[0, rgba(b.c, 0.32)], [1, rgba(b.c, 0)]]);
        ctx.fillRect(0, 0, W, H);
      });
      ctx.fillStyle = radial(ctx, p.x, p.y, R * 0.6, [[0, rgba(s.acc, 0.35)], [1, rgba(s.acc, 0)]]);
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
    },
  },

  "fx-constelacao": {
    init(s) {
      s.acc = accent();
      s.pts = Array.from({ length: Math.min(170, (W * H) / 8000) | 0 }, () => {
        const vx = rand(-0.3, 0.3), vy = rand(-0.3, 0.3);
        return { x: rand(0, W), y: rand(0, H), vx, vy, bx: vx, by: vy };
      });
    },
    draw(s, t, dt, p) {
      ctx.fillStyle = "#05060d";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = radial(ctx, p.x, p.y, 420, [[0, rgba(s.acc, 0.16)], [1, rgba(s.acc, 0)]]);
      ctx.fillRect(0, 0, W, H);
      const k = dt / 16;
      for (const a of s.pts) {
        const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy);
        if (d < 220 && d > 1) (a.vx += (dx / d) * 0.035 * k), (a.vy += (dy / d) * 0.035 * k);
        a.vx += (a.bx - a.vx) * 0.02;
        a.vy += (a.by - a.vy) * 0.02;
        a.x = (a.x + a.vx * k + W) % W;
        a.y = (a.y + a.vy * k + H) % H;
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < s.pts.length; i++) {
        const a = s.pts[i];
        for (let j = i + 1; j < s.pts.length; j++) {
          const b = s.pts[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 > 14400) continue;
          ctx.strokeStyle = rgba(s.acc, (1 - Math.sqrt(d2) / 120) * 0.55);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        const d = Math.hypot(a.x - p.x, a.y - p.y);
        if (d < 200) {
          ctx.strokeStyle = `rgba(255,255,255,${(1 - d / 200) * 0.6})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
      }
      ctx.fillStyle = rgba(s.acc, 0.9);
      for (const a of s.pts) ctx.fillRect(a.x - 1.6, a.y - 1.6, 3.2, 3.2);
    },
  },

  "fx-estrelas": {
    init(s) {
      s.stars = Array.from({ length: 1000 }, () => ({ x: rand(-1, 1), y: rand(-1, 1), z: rand(0.05, 1) }));
    },
    draw(s, t, dt, p) {
      ctx.fillStyle = "rgba(2,3,10,0.55)";
      ctx.fillRect(0, 0, W, H);
      const cx = W / 2 + (p.x - W / 2) * 0.4, cy = H / 2 + (p.y - H / 2) * 0.4;
      const v = (0.0022 + Math.min(p.speed, 60) * 0.00025) * (dt / 16);
      const scale = Math.max(W, H) * 0.5;
      for (const st of s.stars) {
        const pz = st.z;
        st.z -= v;
        if (st.z <= 0.03) Object.assign(st, { x: rand(-1, 1), y: rand(-1, 1), z: 1 });
        else {
          const x1 = cx + (st.x / pz) * scale, y1 = cy + (st.y / pz) * scale;
          const x2 = cx + (st.x / st.z) * scale, y2 = cy + (st.y / st.z) * scale;
          ctx.strokeStyle = `rgba(${200 + st.z * 55 | 0},${215 + st.z * 40 | 0},255,${1 - st.z})`;
          ctx.lineWidth = 0.6 + (1 - st.z) * 2.8;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }
    },
  },

  "fx-ondas": {
    init(s) {
      s.acc = accent();
    },
    draw(s, t, dt, p) {
      ctx.fillStyle = "#05040c";
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      const n = 22;
      const grad = ctx.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, rgba(s.acc, 0.5));
      grad.addColorStop(0.5, rgba(CYAN, 0.45));
      grad.addColorStop(1, rgba(VIOLET, 0.5));
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < n; i++) {
        const base = (H * (i + 1)) / (n + 1);
        const gy = Math.exp(-((base - p.y) ** 2) / (2 * 170 ** 2));
        ctx.beginPath();
        for (let x = 0; x <= W + 12; x += 12) {
          const g = gy * Math.exp(-((x - p.x) ** 2) / (2 * 160 ** 2));
          const y = base + Math.sin(x * 0.006 + t * 0.0009 + i * 0.45) * 16 + Math.sin(x * 0.017 - t * 0.0016) * 5 + g * 70 * Math.sign(base - p.y || 1);
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
    },
  },

  "fx-grade": {
    init(s) {
      s.acc = accent();
      const gap = 30;
      s.dots = [];
      for (let y = gap / 2; y < H; y += gap) for (let x = gap / 2; x < W; x += gap) s.dots.push({ x, y, ox: 0, oy: 0, vx: 0, vy: 0 });
      s.rings = [];
    },
    draw(s, t, dt, p) {
      ctx.fillStyle = "#06070b";
      ctx.fillRect(0, 0, W, H);
      mouse.clicks.splice(0).forEach((c) => s.rings.push({ x: c.x, y: c.y, r: 0 }));
      s.rings = s.rings.filter((r) => (r.r += dt * 0.6) < Math.max(W, H));
      const R = 170;
      for (const d of s.dots) {
        const px = d.x + d.ox, py = d.y + d.oy, dx = px - p.x, dy = py - p.y, dist = Math.hypot(dx, dy) || 1;
        if (dist < R) {
          const f = (1 - dist / R) ** 2 * 3.2;
          d.vx += (dx / dist) * f;
          d.vy += (dy / dist) * f;
        }
        for (const r of s.rings) {
          const rx = d.x - r.x, ry = d.y - r.y, rd = Math.hypot(rx, ry) || 1, gap = Math.abs(rd - r.r);
          if (gap < 26) (d.vx += (rx / rd) * (1 - gap / 26) * 2.5), (d.vy += (ry / rd) * (1 - gap / 26) * 2.5);
        }
        d.vx = (d.vx - d.ox * 0.08) * 0.8;
        d.vy = (d.vy - d.oy * 0.08) * 0.8;
        d.ox += d.vx;
        d.oy += d.vy;
        const boost = Math.max(0, 1 - dist / R) + Math.min(1, Math.hypot(d.ox, d.oy) / 25);
        const b = Math.min(1, boost);
        ctx.fillStyle = b > 0.02 ? rgba(s.acc, 0.25 + 0.75 * b) : "rgba(148,163,184,0.38)";
        const r = 1.1 + b * 2.4;
        ctx.fillRect(d.x + d.ox - r, d.y + d.oy - r, r * 2, r * 2);
      }
    },
  },

  "fx-vagalumes": {
    init(s) {
      s.bg = backdrop((c) => {
        c.fillStyle = "#020805";
        c.fillRect(0, 0, W, H);
        c.fillStyle = radial(c, W * 0.5, H * 1.1, H, [[0, "rgba(21,128,61,0.45)"], [1, "rgba(21,128,61,0)"]]);
        c.fillRect(0, 0, W, H);
        c.fillStyle = radial(c, W * 0.15, H * 0.1, H * 0.7, [[0, "rgba(6,78,59,0.5)"], [1, "rgba(6,78,59,0)"]]);
        c.fillRect(0, 0, W, H);
      });
      s.sprite = [glow([253, 224, 71], 16), glow([190, 242, 100], 14)];
      s.flies = Array.from({ length: Math.min(110, (W * H) / 14000) | 0 }, (_, i) => ({ x: rand(0, W), y: rand(0, H), a: rand(0, TAU), ph: rand(0, TAU), sp: rand(0.3, 0.8), k: i % 2 }));
    },
    draw(s, t, dt, p) {
      ctx.drawImage(s.bg, 0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      const k = dt / 16;
      for (const f of s.flies) {
        f.a += Math.sin(t * 0.0011 + f.ph) * 0.04;
        let vx = Math.cos(f.a) * f.sp, vy = Math.sin(f.a) * f.sp;
        const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1;
        if (d < 240) (vx += (-dy / d) * 1.4 * (1 - d / 240) + (dx / d) * 0.35), (vy += (dx / d) * 1.4 * (1 - d / 240) + (dy / d) * 0.35);
        f.x = (f.x + vx * k + W) % W;
        f.y = (f.y + vy * k + H) % H;
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.0022 + f.ph));
        const img = s.sprite[f.k];
        ctx.drawImage(img, f.x - img.width / 2, f.y - img.height / 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    },
  },

  "fx-fluxo": {
    init(s) {
      ctx.fillStyle = "#04040a";
      ctx.fillRect(0, 0, W, H);
      s.ps = Array.from({ length: Math.min(1400, (W * H) / 1600) | 0 }, () => ({ x: rand(0, W), y: rand(0, H), life: rand(50, 300) }));
    },
    draw(s, t, dt, p) {
      ctx.fillStyle = "rgba(4,4,10,0.07)";
      ctx.fillRect(0, 0, W, H);
      ctx.lineWidth = 1.2;
      const k = dt / 16;
      for (const q of s.ps) {
        let a = (Math.sin(q.x * 0.0032 + t * 0.00016) + Math.cos(q.y * 0.0041 - t * 0.00011)) * Math.PI;
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
        if (d < 240) {
          const w = 1 - d / 240;
          const swirl = Math.atan2(dy, dx) + Math.PI / 2;
          a = a * (1 - w) + swirl * w;
        }
        const nx = q.x + Math.cos(a) * 1.6 * k, ny = q.y + Math.sin(a) * 1.6 * k;
        ctx.strokeStyle = `hsla(${(a * 40 + t * 0.012) % 360},90%,62%,0.55)`;
        ctx.beginPath();
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(nx, ny);
        ctx.stroke();
        q.x = nx;
        q.y = ny;
        if ((q.life -= k) < 0 || nx < 0 || ny < 0 || nx > W || ny > H) Object.assign(q, { x: rand(0, W), y: rand(0, H), life: rand(80, 300) });
      }
    },
  },

  "fx-bolhas": {
    init(s) {
      s.bg = backdrop((c) => {
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#020617");
        g.addColorStop(1, "#0c2a4a");
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
        c.fillStyle = radial(c, W * 0.5, H * 1.05, W * 0.7, [[0, "rgba(14,165,233,0.35)"], [1, "rgba(14,165,233,0)"]]);
        c.fillRect(0, 0, W, H);
      });
      const n = Math.min(60, (W * H) / 30000) | 0;
      s.bs = Array.from({ length: n }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(5, 26), sp: rand(0.3, 1), ph: rand(0, TAU), vx: 0 }));
      s.sparks = [];
    },
    draw(s, t, dt, p) {
      ctx.drawImage(s.bg, 0, 0, W, H);
      const k = dt / 16;
      const clicks = mouse.clicks.splice(0);
      for (const b of s.bs) {
        const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1;
        if (d < b.r + 110) b.vx += (dx / d) * 0.5 * (1 - d / (b.r + 110));
        b.vx *= 0.94;
        b.x += b.vx * k + Math.sin(t * 0.0012 + b.ph) * 0.35;
        b.y -= b.sp * k * (1 + (26 - b.r) / 26);
        const popped = clicks.some((c) => Math.hypot(b.x - c.x, b.y - c.y) < b.r + 40);
        if (popped) for (let i = 0; i < 8; i++) s.sparks.push({ x: b.x, y: b.y, vx: Math.cos((i / 8) * TAU) * 2, vy: Math.sin((i / 8) * TAU) * 2, life: 30 });
        if (popped || b.y < -b.r) Object.assign(b, { y: H + b.r + rand(0, 80), x: rand(0, W), vx: 0 });
        ctx.fillStyle = radial(ctx, b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 1.2, [[0, "rgba(224,242,254,0.35)"], [0.6, "rgba(125,211,252,0.08)"], [1, "rgba(125,211,252,0.02)"]]);
        ctx.strokeStyle = "rgba(186,230,253,0.5)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(224,242,254,0.8)";
      s.sparks = s.sparks.filter((q) => {
        q.x += q.vx * k;
        q.y += q.vy * k;
        ctx.fillRect(q.x - 1, q.y - 1, 2, 2);
        return (q.life -= k) > 0;
      });
    },
  },

  "fx-matrix": {
    init(s) {
      s.fs = 16;
      s.cols = Math.ceil(W / s.fs);
      s.drops = Array.from({ length: s.cols }, () => rand(-H / s.fs, 0));
      s.acc = Array(s.cols).fill(0);
      s.chars = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホ0123456789$R";
      ctx.fillStyle = "#010805";
      ctx.fillRect(0, 0, W, H);
    },
    draw(s, t, dt, p) {
      ctx.fillStyle = "rgba(1,8,5,0.14)";
      ctx.fillRect(0, 0, W, H);
      ctx.font = `${s.fs}px monospace`;
      for (let c = 0; c < s.cols; c++) {
        const x = c * s.fs, near = Math.abs(x - p.x) < 130 ? 1 - Math.abs(x - p.x) / 130 : 0;
        s.acc[c] += dt * (1 + near * 2.5);
        if (s.acc[c] < 55) continue;
        s.acc[c] = 0;
        const y = s.drops[c] * s.fs;
        ctx.fillStyle = near > 0.1 ? `rgba(220,255,230,${0.6 + near * 0.4})` : "rgba(74,222,128,0.85)";
        ctx.fillText(s.chars[(Math.random() * s.chars.length) | 0], x, y);
        if (y > H && Math.random() > 0.975) s.drops[c] = 0;
        else s.drops[c]++;
      }
    },
  },

  "fx-synthwave": {
    init(s) {
      s.sky = backdrop((c) => {
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#0b0221");
        g.addColorStop(0.6, "#3b0764");
        g.addColorStop(1, "#0b0221");
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
        c.fillStyle = "rgba(255,255,255,0.7)";
        for (let i = 0; i < 160; i++) c.fillRect(rand(0, W), rand(0, H * 0.5), rand(0.6, 1.6), rand(0.6, 1.6));
      });
    },
    draw(s, t, dt, p) {
      ctx.drawImage(s.sky, 0, 0, W, H);
      const vx = W / 2 + (p.x - W / 2) * 0.18, hy = H * 0.56 + (p.y - H / 2) * 0.06;
      // Sol listrado
      const R = Math.min(W, H) * 0.2, sy = hy - R * 0.55;
      ctx.save();
      ctx.beginPath();
      ctx.arc(vx, sy, R, 0, TAU);
      ctx.clip();
      const g = ctx.createLinearGradient(0, sy - R, 0, sy + R);
      g.addColorStop(0, "#fde047");
      g.addColorStop(1, "#ec4899");
      ctx.fillStyle = g;
      ctx.fillRect(vx - R, sy - R, R * 2, R * 2);
      ctx.fillStyle = "#3b0764";
      for (let i = 0; i < 7; i++) {
        const y = sy + (i / 7) * R + ((t * 0.01) % (R / 7));
        ctx.fillRect(vx - R, y, R * 2, 2 + i * 1.3);
      }
      ctx.restore();
      ctx.fillStyle = radial(ctx, vx, sy, R * 2.2, [[0, "rgba(236,72,153,0.25)"], [1, "rgba(236,72,153,0)"]]);
      ctx.fillRect(0, 0, W, hy);
      // Chão em grade
      ctx.fillStyle = "#0b0221";
      ctx.fillRect(0, hy, W, H - hy);
      ctx.strokeStyle = "rgba(236,72,153,0.85)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = -24; i <= 24; i++) {
        ctx.moveTo(vx + i * 14, hy);
        ctx.lineTo(vx + i * W * 0.09, H);
      }
      const N = 16, off = (t * 0.0005) % 1;
      for (let k = 0; k < N; k++) {
        const f = (k + off) / N, y = hy + (H - hy) * f * f;
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
      ctx.fillStyle = radial(ctx, vx, hy, W * 0.5, [[0, "rgba(236,72,153,0.35)"], [1, "rgba(236,72,153,0)"]]);
      ctx.fillRect(0, hy - 40, W, 80);
    },
  },

  "fx-galaxia": {
    init(s) {
      const acc = accent();
      s.R = Math.max(W, H) * 0.42;
      s.core = glow([255, 237, 213], 190);
      s.neb = [glow(acc, 90), glow(VIOLET, 90), glow(CYAN, 90)];
      s.ps = Array.from({ length: 2800 }, (_, i) => {
        const dist = Math.pow(Math.random(), 0.75) * s.R;
        const c = dist < s.R * 0.15 ? [255, 228, 196] : [acc, CYAN, VIOLET, [147, 197, 253]][i % 4];
        return { dist, a: (i % 3) * (TAU / 3) + dist * 0.011 + rand(-0.35, 0.35), size: rand(0.9, 2.5), c: `rgba(${c[0]},${c[1]},${c[2]},${rand(0.4, 0.95)})` };
      });
    },
    draw(s, t, dt, p) {
      ctx.fillStyle = "#03030a";
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      const cx = W / 2 + (p.x - W / 2) * 0.12, cy = H / 2 + (p.y - H / 2) * 0.12;
      const tilt = 0.45 + (p.y / H) * 0.3, spin = t * 0.00005 + (p.x / W - 0.5) * 0.6;
      for (const q of s.ps) {
        const a = q.a + spin * (1.6 - q.dist / s.R);
        ctx.fillStyle = q.c;
        ctx.fillRect(cx + Math.cos(a) * q.dist, cy + Math.sin(a) * q.dist * tilt, q.size, q.size);
      }
      ctx.globalAlpha = 0.16;
      for (let i = 0; i < s.ps.length; i += 23) {
        const q = s.ps[i], a = q.a + spin * (1.6 - q.dist / s.R), img = s.neb[i % 3];
        ctx.drawImage(img, cx + Math.cos(a) * q.dist - 90, cy + Math.sin(a) * q.dist * tilt - 90);
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(s.core, cx - 190, cy - 190);
      ctx.globalCompositeOperation = "source-over";
    },
  },

  "fx-ondulacao": {
    init(s) {
      s.acc = accent();
      s.rings = [];
      s.next = 0;
      s.bg = backdrop((c) => {
        c.fillStyle = "#03080c";
        c.fillRect(0, 0, W, H);
        c.fillStyle = radial(c, W * 0.5, H * 0.5, Math.max(W, H) * 0.7, [[0, "rgba(8,47,73,0.6)"], [1, "rgba(8,47,73,0)"]]);
        c.fillRect(0, 0, W, H);
      });
    },
    draw(s, t, dt, p) {
      ctx.drawImage(s.bg, 0, 0, W, H);
      mouse.clicks.splice(0).forEach((c) => s.rings.push({ x: c.x, y: c.y, r: 0, life: 1, big: 1 }));
      if (t > s.next) {
        const moving = p.speed > 2;
        s.rings.push(moving ? { x: p.x, y: p.y, r: 0, life: 1 } : { x: rand(0, W), y: rand(0, H), r: 0, life: 1 });
        s.next = t + (moving ? 70 : 700);
      }
      ctx.lineWidth = 1.6;
      s.rings = s.rings.filter((r) => {
        r.r += dt * (r.big ? 0.45 : 0.12);
        r.life -= dt / (r.big ? 2600 : 2200);
        ctx.strokeStyle = rgba(s.acc, Math.max(0, r.life) * 0.7);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, TAU);
        ctx.stroke();
        return r.life > 0;
      });
    },
  },
};

/* ---------------- Motor ---------------- */
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (fx) fx.init((s = {}));
}

function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(50, now - (last || now)) || 16;
  last = now;
  // Mouse parado há um tempo: um cursor fantasma passeia para o fundo não congelar.
  const idle = now - mouse.at > 3500;
  const gx = W / 2 + Math.cos(now * 0.00031) * W * 0.32, gy = H / 2 + Math.sin(now * 0.00043) * H * 0.28;
  const tx = idle ? gx : mouse.x, ty = idle ? gy : mouse.y;
  const ease = idle ? 0.02 : 0.18;
  const px = mouse.sx, py = mouse.sy;
  mouse.sx += (tx - mouse.sx) * ease;
  mouse.sy += (ty - mouse.sy) * ease;
  mouse.speed = mouse.speed * 0.85 + Math.hypot(mouse.sx - px, mouse.sy - py) * 0.15;
  fx.draw(s, now, dt, { x: mouse.sx, y: mouse.sy, speed: mouse.speed });
}

const start = () => !raf && fx && !document.hidden && ((last = 0), (raf = requestAnimationFrame(frame)));
const stop = () => (cancelAnimationFrame(raf), (raf = 0));

function setup() {
  canvas = document.createElement("canvas");
  canvas.id = "wall-canvas";
  document.getElementById("app-wallpaper")?.appendChild(canvas);
  ctx = canvas.getContext("2d");
  mouse.sx = mouse.x = window.innerWidth / 2;
  mouse.sy = mouse.y = window.innerHeight / 2;
  const move = (e) => ((mouse.x = e.clientX), (mouse.y = e.clientY), (mouse.at = performance.now()));
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerdown", (e) => (move(e), mouse.clicks.push({ x: e.clientX, y: e.clientY }), mouse.clicks.splice(0, mouse.clicks.length - 5)), { passive: true });
  window.addEventListener("resize", () => fx && resize(), { passive: true });
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
}

/** Liga o fundo animado `id` (ou desliga, se não for um dos animados). */
export function setLiveWallpaper(id) {
  if (id === currentId) return;
  currentId = id;
  const next = EFFECTS[id] || null;
  stop();
  fx = next;
  if (!fx) return canvas && ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!canvas) setup();
  mouse.clicks.length = 0;
  resize();
  start();
}

/** Cor de destaque mudou: refaz o efeito com a nova cor. */
export function refreshLiveWallpaper() {
  if (fx) resize();
}

export const LIVE_IDS = Object.keys(EFFECTS);
