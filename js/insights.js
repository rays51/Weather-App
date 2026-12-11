/* =========================================================
   Weatherly - extra insights in the main weather card
   1. Rain alert   - "Rain likely around 3 pm · 70% chance"
   2. Wind         - direction arrow + compass point + gusts
   3. Daylight     - day length and a bar showing where the sun is now
   4. Air quality  - OpenWeatherMap's free Air Pollution API (same key)

   Uses formatTime(), formatHourLabel(), dateKeyOf() and todayKey()
   from script.js, so load this file after script.js.
   ========================================================= */

(function () {
  const $ = (id) => document.getElementById(id);
  const rainEl = $("rain-alert");
  const windEl = $("wind");
  const daylightEl = $("daylight");
  const aqiEl = $("aqi");

  let current = null; // latest current-weather data
  let requestId = 0; // ignores air quality answers for an older search
  let timer = null;

  /* ---------- Small helpers ---------- */

  const WET = ["Rain", "Drizzle", "Thunderstorm"];
  const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

  function compass(deg) {
    return COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
  }

  function duration(seconds) {
    const mins = Math.max(0, Math.round(seconds / 60));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h && m) return `${h}h ${m}m`;
    return h ? `${h}h` : `${m}m`;
  }

  // "3 pm", "tomorrow 9 am" or "tonight 11 pm", in the city's own time
  function whenLabel(unix, tz) {
    const time = formatHourLabel(unix, tz);
    if (dateKeyOf(unix, tz) !== todayKey(tz)) return `tomorrow ${time}`;
    return time;
  }

  const ICONS = {
    umbrella:
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 18 0Z"/><path d="M12 12v6a2 2 0 0 0 4 0"/><path d="M12 3v0"/></svg>',
    bolt:
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7Z"/></svg>',
    dry:
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>',
    snow:
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/></svg>',
  };

  /* ---------- 1. Rain alert ---------- */

  function isWet(entry) {
    const main = entry.weather && entry.weather[0] ? entry.weather[0].main : "";
    const rain = entry.rain ? entry.rain["3h"] || 0 : 0;
    return (entry.pop || 0) >= 0.5 || rain >= 0.5 || (WET.includes(main) && (entry.pop || 0) >= 0.3);
  }

  function showRain(kind, html) {
    if (!rainEl) return;
    rainEl.className = `rain-alert is-${kind}`;
    rainEl.innerHTML = `${ICONS[kind === "storm" ? "bolt" : kind === "snow" ? "snow" : kind === "dry" ? "dry" : "umbrella"]}<span>${html}</span>`;
    rainEl.hidden = false;
  }

  function renderRainAlert(data, list, tz) {
    if (!rainEl) return;
    const now = Date.now() / 1000;
    const next = [...(list || [])]
      .sort((a, b) => a.dt - b.dt)
      .filter((e) => e.dt > now)
      .slice(0, 8); // next 24 hours
    if (!next.length) {
      rainEl.hidden = true;
      return;
    }

    const mainNow = data.weather && data.weather[0] ? data.weather[0].main : "";
    const snowing = mainNow === "Snow";

    if (WET.includes(mainNow) || snowing) {
      const word = snowing ? "Snow" : mainNow === "Thunderstorm" ? "Storms" : "Rain";
      const dry = next.find((e) => !isWet(e) && !(e.weather[0] && e.weather[0].main === "Snow"));
      showRain(
        snowing ? "snow" : mainNow === "Thunderstorm" ? "storm" : "rain",
        dry
          ? `<strong>${word} now</strong>, easing around ${whenLabel(dry.dt, tz)}`
          : `<strong>${word} now</strong>, continuing through the next 24 hours`
      );
      return;
    }

    const wet = next.find(isWet);
    if (wet) {
      const storm = wet.weather[0] && wet.weather[0].main === "Thunderstorm";
      const pct = Math.round((wet.pop || 0) * 100);
      showRain(
        storm ? "storm" : "rain",
        `<strong>${storm ? "Storms" : "Rain"} likely around ${whenLabel(wet.dt, tz)}</strong>${pct ? ` · ${pct}% chance` : ""}`
      );
      return;
    }

    const maxPop = Math.round(Math.max(...next.map((e) => e.pop || 0)) * 100);
    if (maxPop >= 20) {
      showRain("light", `Small chance of rain in the next 24 hours · up to ${maxPop}%`);
    } else {
      showRain("dry", "<strong>No rain expected</strong> in the next 24 hours");
    }
  }

  /* ---------- 2. Wind direction + gusts ---------- */

  function renderWind(data) {
    if (!windEl || !data.wind) return;
    const { speed = 0, deg, gust } = data.wind;
    const kmh = Math.round(speed * 3.6);
    let html = "";
    if (typeof deg === "number" && kmh > 0) {
      // OpenWeatherMap gives where the wind comes FROM; the arrow shows where it blows TO
      html += `<span class="wind-arrow" style="transform:rotate(${deg + 180}deg)" aria-hidden="true">↑</span>`;
    }
    html += `${kmh} km/h`;
    if (typeof deg === "number" && kmh > 0) html += ` <span class="wind-dir">${compass(deg)}</span>`;
    windEl.innerHTML = html;
    windEl.setAttribute(
      "aria-label",
      typeof deg === "number" ? `${kmh} km/h from the ${compass(deg)}` : `${kmh} km/h`
    );

    let gustEl = windEl.parentElement.querySelector(".wind-gust");
    if (!gustEl) {
      gustEl = document.createElement("span");
      gustEl.className = "sub-value wind-gust";
      windEl.parentElement.appendChild(gustEl);
    }
    const gustKmh = typeof gust === "number" ? Math.round(gust * 3.6) : 0;
    gustEl.textContent = gustKmh > kmh ? `Gusts ${gustKmh} km/h` : "";
    gustEl.hidden = !(gustKmh > kmh);
  }

  /* ---------- 3. Daylight bar ---------- */

  function renderDaylight() {
    if (!daylightEl || !current || !current.sys) return;
    const { sunrise, sunset } = current.sys;
    if (!sunrise || !sunset) {
      daylightEl.hidden = true;
      return;
    }
    const tz = current.timezone || 0;
    const now = Date.now() / 1000;
    const length = sunset - sunrise;
    const isDay = now >= sunrise && now <= sunset;
    const progress = Math.min(Math.max((now - sunrise) / length, 0), 1);

    let status;
    if (isDay) status = `Sunset in ${duration(sunset - now)}`;
    else if (now < sunrise) status = `Sunrise in ${duration(sunrise - now)}`;
    else status = `Sunrise in ${duration(sunrise + 86400 - now)}`;

    daylightEl.innerHTML = `
      <div class="insight-head">
        <span class="insight-title">Daylight</span>
        <span class="insight-status">${status}</span>
      </div>
      <div class="daylight-value">${duration(length)}</div>
      <div class="daylight-track${isDay ? "" : " is-night"}" role="img"
           aria-label="${isDay ? `${Math.round(progress * 100)}% of daylight has passed` : "The sun is down"}">
        <span class="daylight-fill" style="width:${(isDay ? progress : now < sunrise ? 0 : 1) * 100}%"></span>
        ${isDay ? `<span class="daylight-sun" style="left:${progress * 100}%"></span>` : ""}
      </div>
      <div class="daylight-ends">
        <span>${formatTime(sunrise, tz)}</span>
        <span>${formatTime(sunset, tz)}</span>
      </div>`;
    daylightEl.hidden = false;
  }

  /* ---------- 4. Air quality ---------- */

  const AQI_LEVELS = {
    1: { label: "Good", note: "Great for outdoor activities", cls: "aqi-1" },
    2: { label: "Fair", note: "Fine for most people", cls: "aqi-2" },
    3: { label: "Moderate", note: "Sensitive people may want to take it easy outdoors", cls: "aqi-3" },
    4: { label: "Poor", note: "Consider limiting long or hard activity outdoors", cls: "aqi-4" },
    5: { label: "Very poor", note: "Best to keep outdoor activity short", cls: "aqi-5" },
  };

  async function loadAirQuality(data, apiKey, id) {
    if (!aqiEl || !data.coord || !apiKey) return;
    aqiEl.hidden = true;
    try {
      const url =
        `https://api.openweathermap.org/data/2.5/air_pollution?lat=${encodeURIComponent(data.coord.lat)}` +
        `&lon=${encodeURIComponent(data.coord.lon)}&appid=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url);
      if (!resp.ok) return;
      const json = await resp.json();
      if (id !== requestId) return; // a newer search has started
      const item = json.list && json.list[0];
      if (!item || !item.main) return;
      const level = AQI_LEVELS[item.main.aqi];
      if (!level) return;
      const c = item.components || {};
      const pm25 = typeof c.pm2_5 === "number" ? Math.round(c.pm2_5) : null;
      const pm10 = typeof c.pm10 === "number" ? Math.round(c.pm10) : null;

      aqiEl.innerHTML = `
        <div class="insight-head">
          <span class="insight-title">Air quality</span>
          <span class="aqi-pill ${level.cls}">${level.label}</span>
        </div>
        <div class="aqi-scale" role="img" aria-label="Air quality ${item.main.aqi} out of 5, ${level.label}">
          ${[1, 2, 3, 4, 5]
            .map((n) => `<span class="aqi-seg aqi-${n}${n === item.main.aqi ? " is-current" : ""}"></span>`)
            .join("")}
        </div>
        <p class="aqi-note">${level.note}</p>
        ${
          pm25 !== null || pm10 !== null
            ? `<p class="aqi-detail">${pm25 !== null ? `PM2.5 ${pm25} µg/m³` : ""}${
                pm25 !== null && pm10 !== null ? " · " : ""
              }${pm10 !== null ? `PM10 ${pm10} µg/m³` : ""}</p>`
            : ""
        }`;
      aqiEl.hidden = false;
    } catch (_) {
      /* air quality is a bonus: if it fails, the card just doesn't show it */
    }
  }

  /* ---------- Public API, called from script.js ---------- */

  window.Insights = {
    // After current weather loads
    current(data, apiKey) {
      current = data;
      requestId += 1;
      if (rainEl) rainEl.hidden = true;
      renderWind(data);
      renderDaylight();
      loadAirQuality(data, apiKey, requestId);
      clearInterval(timer);
      timer = setInterval(renderDaylight, 60000); // keep the sun moving along the bar
    },
    // After the 5-day / 3-hour forecast loads
    forecast(data, list, tz) {
      renderRainAlert(data, list, tz);
    },
  };
})();