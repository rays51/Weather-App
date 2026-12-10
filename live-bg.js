/* =========================================================
   Weatherly - live, data-driven background
   Draws the searched city's weather on a full-screen canvas:
   sun/moon moving with the real time of day, clouds scaled
   to cloud cover, rain/snow scaled to the real amounts, and
   everything drifting with the real wind speed and direction.
   Plain JavaScript, no libraries.
   ========================================================= */

(function () {
  const canvas = document.getElementById("live-bg");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");

  const reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let W = 0;
  let H = 0;
  let isMobile = false;
  let scene = null; // what to draw, built from the weather data
  let rafId = null;
  let lastTs = 0;

  /* ---------- Helpers ---------- */

  const rand = (min, max) => min + Math.random() * (max - min);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    isMobile = W < 640;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (scene) buildParticles(scene);
  }

  // Pre-draw one soft cloud on its own small canvas (much faster than redrawing every frame)
  function makeCloudSprite(width, color, alpha, shade) {
    // Puffs stay well inside the sprite so their soft edges never get cut off
    const h = Math.round(width * 0.6);
    const c = document.createElement("canvas");
    c.width = width;
    c.height = h;
    const g = c.getContext("2d");
    const puffs = [];
    for (let i = 0; i < 7; i++) {
      puffs.push({
        r: width * rand(0.12, 0.2),
        x: width * (0.3 + (0.4 * i) / 6) + rand(-6, 6),
        y: h * (0.5 + rand(-0.06, 0.06)),
      });
    }
    const drawPuffs = (rgb, a, offsetY) => {
      for (const p of puffs) {
        const grad = g.createRadialGradient(p.x, p.y + offsetY, 0, p.x, p.y + offsetY, p.r);
        grad.addColorStop(0, `rgba(${rgb},${a})`);
        grad.addColorStop(0.6, `rgba(${rgb},${a * 0.6})`);
        grad.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(p.x, p.y + offsetY, p.r, 0, Math.PI * 2);
        g.fill();
      }
    };
    // A soft blue-grey shadow on the underside gives daytime clouds some depth
    if (shade) drawPuffs("150,170,200", alpha * 0.55, h * 0.06);
    drawPuffs(color, alpha, 0);
    return c;
  }

  /* ---------- Turn weather data into a scene ---------- */

  function buildScene(data) {
    const w = (data.weather && data.weather[0]) || {};
    const main = w.main || "Clear";
    const icon = w.icon || "01d";
    const isNight = icon.endsWith("n");
    const sys = data.sys || {};
    const wind = data.wind || {};
    const cloudPct = data.clouds && typeof data.clouds.all === "number" ? data.clouds.all : 20;

    // Wind: OpenWeatherMap gives the direction the wind comes FROM, in degrees.
    // An east wind (90°) blows things to the left of the screen.
    const speed = typeof wind.speed === "number" ? wind.speed : 2; // m/s
    const deg = typeof wind.deg === "number" ? wind.deg : 270;
    let drift = -Math.sin((deg * Math.PI) / 180) * speed; // + = right, - = left
    if (Math.abs(drift) < 0.6) drift = drift < 0 ? -0.6 : 0.6; // always a little movement

    const rainMm =
      (data.rain && (data.rain["1h"] || data.rain["3h"] / 3)) ||
      (main === "Drizzle" ? 0.3 : main === "Rain" ? 1.5 : main === "Thunderstorm" ? 4 : 0);
    const snowMm =
      (data.snow && (data.snow["1h"] || data.snow["3h"] / 3)) || (main === "Snow" ? 1 : 0);

    const hazy = ["Mist", "Fog", "Haze", "Smoke", "Dust", "Sand", "Ash"].includes(main);
    const stormy = main === "Thunderstorm" || main === "Rain" || main === "Drizzle";

    return {
      main,
      isNight,
      sunrise: sys.sunrise || null,
      sunset: sys.sunset || null,
      cloudPct,
      windSpeed: speed,
      drift,
      rainMm: ["Rain", "Drizzle", "Thunderstorm"].includes(main) ? rainMm : 0,
      snowMm: main === "Snow" ? snowMm : 0,
      hazy,
      stormy,
      thunder: main === "Thunderstorm",
      particles: {},
      flash: 0,
      nextFlash: rand(3, 8),
    };
  }

  function buildParticles(s) {
    const scale = isMobile ? 0.5 : 1;
    const p = (s.particles = {});

    // Stars: clear-ish nights only, fewer as cloud cover rises
    if (s.isNight && s.cloudPct < 80 && !s.stormy) {
      const count = Math.round(110 * (1 - s.cloudPct / 100) * scale) + 10;
      p.stars = Array.from({ length: count }, () => ({
        x: Math.random() * W,
        y: Math.random() * H * 0.7,
        r: rand(0.4, 1.4),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.6, 1.8),
      }));
    }

    // Clouds: number follows the real cloud cover %
    let cloudCount = Math.round((s.cloudPct / 100) * 10);
    if (s.main === "Clouds") cloudCount = Math.max(cloudCount, 2);
    if (s.stormy) cloudCount = Math.max(cloudCount, 6);
    cloudCount = Math.round(cloudCount * (isMobile ? 0.6 : 1));
    const cloudColor = s.stormy ? "150,160,175" : s.isNight ? "170,180,200" : "255,255,255";
    const cloudAlpha = s.stormy ? 0.5 : s.isNight ? 0.22 : 0.8;
    p.clouds = Array.from({ length: cloudCount }, (_, i) => {
      const width = rand(260, 520) * (isMobile ? 0.7 : 1);
      return {
        sprite: makeCloudSprite(Math.round(width), cloudColor, cloudAlpha, !s.isNight && !s.stormy),
        x: rand(-width, W),
        y: rand(-30, H * 0.45) + (i % 2) * 40,
        speed: rand(0.6, 1.2) * (4 + s.windSpeed * 2.5) * Math.sign(s.drift),
      };
    });

    // Rain: amount follows the real rainfall (mm/h), slant follows the wind
    if (s.rainMm > 0) {
      const count = Math.round(clamp(50 + s.rainMm * 70, 50, 380) * scale);
      p.rain = Array.from({ length: count }, () => ({
        x: Math.random() * (W + 200) - 100,
        y: Math.random() * H,
        len: rand(10, 22),
        speed: rand(650, 950),
        alpha: rand(0.15, 0.4),
      }));
    }

    // Snow: amount follows the real snowfall
    if (s.snowMm > 0) {
      const count = Math.round(clamp(60 + s.snowMm * 60, 60, 260) * scale);
      p.snow = Array.from({ length: count }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: rand(1.2, 3.4),
        speed: rand(30, 70),
        sway: rand(0, Math.PI * 2),
      }));
    }

    // Haze: a few wide, soft drifting bands
    if (s.hazy) {
      p.haze = Array.from({ length: 4 }, (_, i) => ({
        x: rand(-W, 0),
        y: H * (0.2 + i * 0.2),
        w: W * rand(1.4, 2),
        h: rand(120, 220),
        speed: rand(6, 14) * Math.sign(s.drift),
      }));
    }
  }

  /* ---------- Drawing ---------- */

  // Where the sun (day) or moon (night) sits on its arc, based on the city's real time
  function celestialPosition(s) {
    const now = Date.now() / 1000;
    if (!s.sunrise || !s.sunset) return { x: W * 0.78, y: H * 0.2, up: !s.isNight };

    let progress;
    let up;
    if (now >= s.sunrise && now <= s.sunset) {
      progress = (now - s.sunrise) / (s.sunset - s.sunrise);
      up = true;
    } else {
      const nightStart = now > s.sunset ? s.sunset : s.sunset - 86400;
      const nightEnd = now > s.sunset ? s.sunrise + 86400 : s.sunrise;
      progress = (now - nightStart) / (nightEnd - nightStart);
      up = false;
    }
    progress = clamp(progress, 0, 1);
    return {
      x: W * (0.06 + 0.88 * progress),
      y: H * 0.4 - Math.sin(progress * Math.PI) * H * 0.32,
      up,
    };
  }

  function drawSunOrMoon(s, t) {
    if (s.stormy && s.cloudPct > 70) return;
    const pos = celestialPosition(s);
    const visibility = 1 - Math.pow(s.cloudPct / 100, 1.5) * 0.8;

    if (pos.up) {
      const big = Math.max(W, H);

      // Warm daylight wash over the whole sky
      const wash = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, big * 0.8);
      wash.addColorStop(0, `rgba(255,232,170,${0.35 * visibility})`);
      wash.addColorStop(0.35, `rgba(255,225,160,${0.12 * visibility})`);
      wash.addColorStop(1, "rgba(255,220,150,0)");
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, W, H);

      // Long, soft sun rays that turn very slowly
      const rays = 14;
      const rayLen = big * 0.9;
      const turn = t * 0.025;
      const rayGrad = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, rayLen);
      rayGrad.addColorStop(0, `rgba(255,245,210,${0.22 * visibility})`);
      rayGrad.addColorStop(0.5, `rgba(255,240,200,${0.07 * visibility})`);
      rayGrad.addColorStop(1, "rgba(255,240,200,0)");
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      for (let i = 0; i < rays; i++) {
        const a = turn + (i / rays) * Math.PI * 2;
        const spread = 0.045 + 0.025 * Math.sin(i * 1.7 + t * 0.3);
        ctx.moveTo(pos.x, pos.y);
        ctx.lineTo(pos.x + Math.cos(a - spread) * rayLen, pos.y + Math.sin(a - spread) * rayLen);
        ctx.lineTo(pos.x + Math.cos(a + spread) * rayLen, pos.y + Math.sin(a + spread) * rayLen);
        ctx.closePath();
      }
      ctx.fill();

      // Bright corona and sun disc, gently pulsing
      const pulse = 1 + Math.sin(t * 0.8) * 0.04;
      const coronaR = (isMobile ? 90 : 140) * pulse;
      const corona = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, coronaR);
      corona.addColorStop(0, `rgba(255,255,240,${0.95 * visibility})`);
      corona.addColorStop(0.25, `rgba(255,236,160,${0.6 * visibility})`);
      corona.addColorStop(1, "rgba(255,210,120,0)");
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, coronaR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255,253,235,${visibility})`;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, isMobile ? 22 : 32, 0, Math.PI * 2);
      ctx.fill();

      // Subtle lens flare: faint circles along the line from the sun through the centre
      if (s.cloudPct < 60) {
        const cx = W / 2;
        const cy = H / 2;
        const flares = [
          [0.45, 26, "255,220,150", 0.10],
          [0.75, 14, "180,220,255", 0.12],
          [1.15, 48, "255,200,170", 0.06],
          [1.45, 20, "200,255,220", 0.08],
        ];
        for (const [k, r, rgb, a] of flares) {
          const fx = pos.x + (cx - pos.x) * k * 1.2;
          const fy = pos.y + (cy - pos.y) * k * 1.2;
          const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, r * (isMobile ? 0.7 : 1));
          fg.addColorStop(0, `rgba(${rgb},${a * visibility})`);
          fg.addColorStop(0.7, `rgba(${rgb},${a * 0.6 * visibility})`);
          fg.addColorStop(1, `rgba(${rgb},0)`);
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(fx, fy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      const r = isMobile ? 18 : 24;
      const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, r * 5);
      glow.addColorStop(0, `rgba(220,230,255,${0.22 * visibility})`);
      glow.addColorStop(1, "rgba(220,230,255,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * 5, 0, Math.PI * 2);
      ctx.fill();

      // Crescent: a bright disc with a darker disc cut out of it
      ctx.save();
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(236,240,255,${0.85 * visibility})`;
      ctx.fill();
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.arc(pos.x + r * 0.45, pos.y - r * 0.2, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function frame(dt, t) {
    const s = scene;
    ctx.clearRect(0, 0, W, H);
    if (!s) return;
    const p = s.particles;

    // Stars twinkle
    if (p.stars) {
      for (const st of p.stars) {
        const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * st.speed + st.phase));
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawSunOrMoon(s, t);

    // Clouds drift with the wind and wrap around
    if (p.clouds) {
      for (const c of p.clouds) {
        c.x += c.speed * dt;
        const w = c.sprite.width;
        if (c.speed > 0 && c.x > W + 20) c.x = -w - rand(0, 200);
        if (c.speed < 0 && c.x < -w - 20) c.x = W + rand(0, 200);
        ctx.drawImage(c.sprite, c.x, c.y);
      }
    }

    // Haze bands
    if (p.haze) {
      for (const hz of p.haze) {
        hz.x += hz.speed * dt;
        if (hz.speed > 0 && hz.x > W) hz.x = -hz.w;
        if (hz.speed < 0 && hz.x + hz.w < 0) hz.x = W;
        const g = ctx.createLinearGradient(0, hz.y - hz.h / 2, 0, hz.y + hz.h / 2);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, "rgba(255,255,255,0.10)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(hz.x, hz.y - hz.h / 2, hz.w, hz.h);
      }
    }

    // Rain: slanted by the wind
    if (p.rain) {
      const slant = clamp(s.drift * 0.06, -0.6, 0.6); // horizontal move per unit of fall
      ctx.lineWidth = 1.1;
      ctx.lineCap = "round";
      for (const d of p.rain) {
        const dy = d.speed * dt;
        d.y += dy;
        d.x += dy * slant;
        if (d.y > H + d.len) {
          d.y = -d.len - Math.random() * 40;
          d.x = Math.random() * (W + 200) - 100;
        }
        ctx.strokeStyle = `rgba(200,220,255,${d.alpha})`;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * slant, d.y - d.len);
        ctx.stroke();
      }
    }

    // Snow: slow fall with a gentle sway, pushed by the wind
    if (p.snow) {
      for (const f of p.snow) {
        f.y += f.speed * dt;
        f.sway += dt * 1.2;
        f.x += (Math.sin(f.sway) * 18 + s.drift * 6) * dt;
        if (f.y > H + 5) {
          f.y = -5;
          f.x = Math.random() * W;
        }
        if (f.x > W + 5) f.x = -5;
        if (f.x < -5) f.x = W + 5;
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Lightning: a soft double flash every 6-15 seconds
    if (s.thunder && !reduceMotion) {
      s.nextFlash -= dt;
      if (s.nextFlash <= 0) {
        s.flash = 1;
        s.nextFlash = rand(6, 15);
        s.secondFlash = 0.18;
      }
      if (s.secondFlash !== undefined && s.secondFlash > 0) {
        s.secondFlash -= dt;
        if (s.secondFlash <= 0) s.flash = Math.max(s.flash, 0.7);
      }
      if (s.flash > 0) {
        ctx.fillStyle = `rgba(235,240,255,${s.flash * 0.28})`;
        ctx.fillRect(0, 0, W, H);
        s.flash = Math.max(0, s.flash - dt * 4);
      }
    }
  }

  function loop(ts) {
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;
    frame(dt, ts / 1000);
    rafId = requestAnimationFrame(loop);
  }

  function start() {
    stop();
    if (reduceMotion) {
      frame(0, 0); // one still picture, no movement
      return;
    }
    lastTs = 0;
    rafId = requestAnimationFrame(loop);
  }

  function stop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
  }

  /* ---------- Public API, used by script.js ---------- */

  window.LiveBG = {
    update(data) {
      if (!data) return;
      // Fade out, swap the scene, fade back in
      canvas.classList.remove("is-visible");
      setTimeout(() => {
        scene = buildScene(data);
        buildParticles(scene);
        start();
        canvas.classList.add("is-visible");
      }, scene ? 400 : 0);
    },
  };

  // Pause when the tab is hidden, to save battery
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else if (scene) start();
  });

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resize();
      if (reduceMotion && scene) frame(0, 0);
    }, 150);
  });

  resize();
})();
