const API_BASE = "https://api.openweathermap.org/data/2.5/weather";
const FORECAST_BASE = "https://api.openweathermap.org/data/2.5/forecast";

const STORAGE_KEYS = {
  apiKey: "weatherly:api-key",
  city: "weatherly:city",
  country: "weatherly:country",
};

const $ = (id) => document.getElementById(id);

const apiKeyInput = $("api-key");
const cityInput = $("city");
const searchForm = $("search-form");
const getWeatherBtn = $("get-weather");
const useLocationBtn = $("use-location");
const skeletonEl = $("skeletons");
const bgFxEl = $("bg-fx");
const errorEl = $("error");
const cardEl = $("weather-card");
const heroEl = $("weather-hero");
const welcomeEl = $("welcome");
const welcomeHintEl = $("welcome-hint");
const hourlySection = $("hourly");
const hourlyStrip = $("hourly-strip");
const hourlySubtitle = $("hourly-subtitle");
const forecastSection = $("forecast");
const forecastList = $("forecast-list");
const forecastSummaryEl = $("forecast-summary");
const lastUpdatedEl = $("last-updated");
const localTimeEl = $("local-time");

const locationNameEl = $("location-name");
const locationCoordsEl = $("location-coords");
const temperatureEl = $("temperature");
const weatherIconEl = $("weather-icon");
const conditionEl = $("condition");
const feelsLikeEl = $("feels-like");
const humidityEl = $("humidity");
const pressureEl = $("pressure");
const windEl = $("wind");
const visibilityEl = $("visibility");
const sunriseEl = $("sunrise");
const sunsetEl = $("sunset");

/* ---------- API key panel ---------- */

function hasSavedApiKey() {
  return !!(apiKeyInput && apiKeyInput.value.trim());
}

function refreshApiKeyUI() {
  const saved = hasSavedApiKey();
  const dot = $("api-status-dot");
  if (dot) dot.classList.toggle("saved", saved);
  if (welcomeHintEl) welcomeHintEl.hidden = saved;
}

function setApiPanelOpen(open) {
  const panel = $("api-panel");
  const toggle = $("api-toggle");
  if (!panel || !toggle) return;
  panel.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
  if (open && apiKeyInput) apiKeyInput.focus();
}

function saveSettings(apiKey, city, country) {
  try {
    if (apiKey) localStorage.setItem(STORAGE_KEYS.apiKey, apiKey);
    if (city) localStorage.setItem(STORAGE_KEYS.city, city);
    localStorage.setItem(STORAGE_KEYS.country, country || "");
  } catch (_) {
    /* storage unavailable (e.g. private mode) — app still works for this session */
  }
}

// Remember the exact coordinates of a place picked from the suggestions list
function saveLastPlace(place) {
  try {
    if (place) {
      localStorage.setItem(
        "weatherly.lastPlace",
        JSON.stringify({ city: place.city, country: place.country, lat: place.lat, lon: place.lon })
      );
    } else {
      localStorage.removeItem("weatherly.lastPlace");
    }
  } catch (_) { /* ignore */ }
}

function getLastPlace() {
  try {
    return JSON.parse(localStorage.getItem("weatherly.lastPlace") || "null");
  } catch (_) {
    return null;
  }
}

function restoreSettings() {
  try {
    const apiKey = localStorage.getItem(STORAGE_KEYS.apiKey);
    const city = localStorage.getItem(STORAGE_KEYS.city);
    const country = localStorage.getItem(STORAGE_KEYS.country);
    if (apiKey && apiKeyInput) apiKeyInput.value = apiKey;
    if (city && cityInput)
      cityInput.value = country ? `${city}, ${country}` : city;
  } catch (_) { /* ignore */ }
  refreshApiKeyUI();
}

function parseCityQuery(raw) {
  const value = (raw || "").trim();
  const parts = value.split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return { city: parts[0], country: parts[parts.length - 1], label: value };
  }
  return { city: value, country: "", label: value };
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/* ---------- Loading / errors / visibility ---------- */

let hasLoadedOnce = false;
let lastQueryLabel = "";

function setLoading(loading) {
  if (getWeatherBtn) {
    getWeatherBtn.disabled = loading;
    getWeatherBtn.innerHTML = loading
      ? `<span class="spinner" aria-hidden="true"></span>Searching…`
      : "Search";
  }
  if (skeletonEl) skeletonEl.hidden = !loading;
  document.body.setAttribute("aria-busy", String(loading));
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const ERROR_ICON = `<svg class="error-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2.5 20h19Z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="0.5" fill="currentColor"/></svg>`;

function showError(message) {
  if (errorEl) {
    errorEl.innerHTML = `${ERROR_ICON}<span>${escapeHtml(message)}</span>`;
    errorEl.hidden = false;
  }
  if (skeletonEl) skeletonEl.hidden = true;
  if (!hasLoadedOnce && welcomeEl) welcomeEl.hidden = false;
}

function hideError() {
  if (errorEl) {
    errorEl.hidden = true;
    errorEl.textContent = "";
  }
}

function hideResults() {
  if (cardEl) cardEl.hidden = true;
  if (hourlySection) hourlySection.hidden = true;
  if (forecastSection) forecastSection.hidden = true;
  if (hourlyStrip) hourlyStrip.innerHTML = "";
  if (forecastList) forecastList.innerHTML = "";
  if (forecastSummaryEl) {
    forecastSummaryEl.hidden = true;
    forecastSummaryEl.textContent = "";
  }
}

function showResults() {
  if (welcomeEl) welcomeEl.hidden = true;
}

/* ---------- Time helpers (all in the searched city's timezone) ---------- */

function shiftedDate(unixSeconds, timezoneOffset) {
  return new Date((unixSeconds + timezoneOffset) * 1000);
}

function dateKeyOf(unixSeconds, timezoneOffset) {
  return shiftedDate(unixSeconds, timezoneOffset).toISOString().slice(0, 10);
}

function todayKey(timezoneOffset) {
  return dateKeyOf(Date.now() / 1000, timezoneOffset);
}

function hour12(unixSeconds, timezoneOffset) {
  const hours = shiftedDate(unixSeconds, timezoneOffset).getUTCHours();
  return { hour: hours % 12 || 12, suffix: hours >= 12 ? "pm" : "am" };
}

function formatTime(unixSeconds, timezoneOffset) {
  const date = shiftedDate(unixSeconds, timezoneOffset);
  const { hour, suffix } = hour12(unixSeconds, timezoneOffset);
  return `${hour}:${String(date.getUTCMinutes()).padStart(2, "0")} ${suffix}`;
}

function formatHourLabel(unixSeconds, timezoneOffset) {
  const { hour, suffix } = hour12(unixSeconds, timezoneOffset);
  return `${hour} ${suffix}`;
}

function formatDayName(unixSeconds, timezoneOffset) {
  return shiftedDate(unixSeconds, timezoneOffset).toLocaleDateString(undefined, {
    weekday: "short",
    timeZone: "UTC",
  });
}

function formatDate(unixSeconds, timezoneOffset) {
  return shiftedDate(unixSeconds, timezoneOffset).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatFullDate(unixSeconds, timezoneOffset) {
  return shiftedDate(unixSeconds, timezoneOffset).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/* ---------- Forecast aggregation ---------- */

// Next 8 forecast slots strictly after the current time, in order.
// (The leading "Now" item is rendered separately from current weather.)
function getHourlyEntries(list, timezoneOffset) {
  const now = Date.now() / 1000;
  return [...list]
    .sort((a, b) => a.dt - b.dt)
    .filter((entry) => entry.dt > now)
    .slice(0, 8);
}

function daytimeIcon(icon) {
  return icon && icon.endsWith("n") ? `${icon.slice(0, -1)}d` : icon;
}

function aggregateForecast(list, timezoneOffset, currentTemp = null) {
  const byDay = new Map();

  for (const entry of list) {
    const dateKey = dateKeyOf(entry.dt, timezoneOffset);
    if (!byDay.has(dateKey)) {
      byDay.set(dateKey, {
        temps: [],
        entries: [],
        dt: entry.dt,
        maxPop: 0,
        rainMm: 0,
        maxWindSpeed: 0,
      });
    }
    const day = byDay.get(dateKey);
    day.temps.push(entry.main.temp);
    day.entries.push(entry);
    day.maxPop = Math.max(day.maxPop, entry.pop || 0);
    day.rainMm += (entry.rain && entry.rain["3h"]) || 0;
    day.maxWindSpeed = Math.max(day.maxWindSpeed, (entry.wind && entry.wind.speed) || 0);
  }

  const today = todayKey(timezoneOffset);
  const tomorrow = dateKeyOf(Date.now() / 1000 + 86400, timezoneOffset);

  const days = [];
  for (const [dateKey, day] of byDay.entries()) {
    // Skip a partial last day (only 1-3 readings) so it doesn't show e.g. 17° to 17°
    if (dateKey !== today && day.entries.length < 4) continue;
    const noonIndex = day.entries.findIndex((e) => {
      const h = shiftedDate(e.dt, timezoneOffset).getUTCHours();
      return h >= 11 && h <= 13;
    });
    const representative =
      day.entries[noonIndex >= 0 ? noonIndex : Math.floor(day.entries.length / 2)];
    const [weather] = representative.weather;
    const isToday = dateKey === today;

    const rangeTemps = isToday
      ? day.entries
          .filter((e) => e.dt > Date.now() / 1000)
          .map((e) => e.main.temp)
      : [];
    const tempsForRange = rangeTemps.length ? rangeTemps : day.temps;

    days.push({
      dateKey,
      label:
        dateKey === today
          ? "Today"
          : dateKey === tomorrow
            ? "Tomorrow"
            : formatDayName(day.dt, timezoneOffset),
      date: formatDate(day.dt, timezoneOffset),
      icon: daytimeIcon(weather.icon),
      description: weather.description,
      min: Math.min(...tempsForRange),
      max: Math.max(...tempsForRange),
      pop: day.maxPop,
      rainMm: day.rainMm,
      windKmh: Math.round(day.maxWindSpeed * 3.6),
      entries: day.entries,
      timezoneOffset,
      isToday,
      nowTemp: isToday
        ? currentTemp !== null && currentTemp !== undefined
          ? currentTemp
          : representative.main.temp
        : null,
    });
  }

  days.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  return days.slice(0, 5); // Today + 4 more days, matching the "5-Day Forecast" heading
}

/* ---------- Inline SVG weather icons ("Glow" style) ---------- */
// Soft glowing sun/moon orbs and frosted clouds, drawn in SVG.
// Every icon gets unique gradient ids, so many icons can share one page.

let iconUid = 0;

// icon = OpenWeatherMap icon code (e.g. "03d"), description = e.g. "overcast clouds"
function weatherIconSVG(icon, description) {
  const code = icon || "01d";
  const night = code.endsWith("n");
  const base = code.slice(0, 2);
  const desc = (description || "").toLowerCase();
  const uid = () => `wi${++iconUid}`;
  let defs = "";

  // A glowing orb: soft halo + shaded ball
  const orb = (cx, cy, r, light, dark) => {
    const id = uid();
    defs +=
      `<radialGradient id="${id}" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient>` +
      `<radialGradient id="${id}h"><stop offset="0.45" stop-color="${dark}" stop-opacity="0.5"/><stop offset="1" stop-color="${dark}" stop-opacity="0"/></radialGradient>`;
    return `<circle cx="${cx}" cy="${cy}" r="${(r * 1.9).toFixed(1)}" fill="url(#${id}h)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>`;
  };
  const sun = (cx, cy, r) => orb(cx, cy, r, "#FFF4B8", "#FFA41B");

  // A glowing crescent moon (a glowing disc with a bite taken out)
  const moon = (cx, cy, r) => {
    const id = uid();
    defs +=
      `<radialGradient id="${id}" cx="35%" cy="35%" r="80%"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#B4C0FF"/></radialGradient>` +
      `<radialGradient id="${id}h"><stop offset="0.45" stop-color="#A5B4FC" stop-opacity="0.45"/><stop offset="1" stop-color="#A5B4FC" stop-opacity="0"/></radialGradient>` +
      `<mask id="${id}m"><circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff"/><circle cx="${cx + r * 0.55}" cy="${cy - r * 0.4}" r="${r * 0.82}" fill="#000"/></mask>`;
    return `<circle cx="${cx}" cy="${cy}" r="${(r * 1.8).toFixed(1)}" fill="url(#${id}h)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})" mask="url(#${id}m)"/>`;
  };
  const sky = (cx, cy, r) => (night ? moon(cx, cy, r * 1.1) : sun(cx, cy, r));

  // A frosted cloud. tone: "light" (fair weather), "grey" (overcast/rain), "dark" (storm)
  const TONES = {
    light: ["#FFFFFF", "#B9C8DC"],
    grey: ["#EEF2F7", "#A7B4C6"],
    dark: ["#C9D2DF", "#6B7A90"],
  };
  const cloud = (dx, dy, scale = 1, tone = "light") => {
    const id = uid();
    const [top, bottom] = TONES[tone];
    defs += `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`;
    return (
      `<g transform="translate(${dx} ${dy}) scale(${scale})" fill="url(#${id})">` +
      `<circle cx="25" cy="32" r="9"/><circle cx="37" cy="28" r="12"/><rect x="11" y="30" width="42" height="18" rx="9"/>` +
      `</g>`
    );
  };

  const raindrops = (xs, y = 55) =>
    `<g fill="#5AB8FF">${xs
      .map((x, i) => `<ellipse cx="${x}" cy="${y + (i % 2) * 3}" rx="2.2" ry="3.4"/>`)
      .join("")}</g>`;

  const bolt = () => {
    const id = uid();
    defs += `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1A8"/><stop offset="1" stop-color="#FFB703"/></linearGradient>`;
    return `<path d="M35 37l-9 13h7l-4 11 13-15h-7l5-9Z" fill="url(#${id})"/>`;
  };

  const snowflakes = `<g fill="#FFFFFF" stroke="#BFE3FF" stroke-width="1"><circle cx="22" cy="55" r="2.8"/><circle cx="32" cy="59" r="2.8"/><circle cx="42" cy="55" r="2.8"/></g>`;

  const stars = `<g fill="#FFFFFF"><circle cx="48" cy="16" r="1.4" opacity="0.9"/><circle cx="52" cy="28" r="1" opacity="0.7"/><circle cx="14" cy="46" r="1.1" opacity="0.6"/></g>`;

  let inner = "";
  switch (base) {
    case "01": // clear
      inner = night ? moon(30, 32, 13) + stars : sun(32, 32, 13);
      break;
    case "02": // few clouds: mostly clear, small cloud
      inner = sky(25, 24, 13) + cloud(12, 12, 0.82);
      break;
    case "03": // scattered clouds: partly cloudy
      inner = sky(23, 22, 10) + cloud(4, 6, 0.95);
      break;
    case "04":
      inner = desc.includes("overcast")
        ? cloud(-6, -6, 0.8, "grey") + cloud(3, 4) // overcast: no sun/moon
        : sky(20, 18, 8) + cloud(-7, -3, 0.78, "grey") + cloud(5, 6, 0.92); // broken: peeking through
      break;
    case "09": // showers
      inner = cloud(0, -6, 1, "grey") + raindrops([20, 28, 36, 44]);
      break;
    case "10": // rain, with sun/moon
      inner = sky(20, 16, 8) + cloud(2, -4, 0.98, "grey") + raindrops([22, 32, 42]);
      break;
    case "11": // thunderstorm
      inner = cloud(0, -8, 1, "dark") + bolt();
      break;
    case "13": // snow
      inner = cloud(0, -6, 1, "light") + snowflakes;
      break;
    case "50": { // mist / fog / haze
      const id = uid();
      defs += `<linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="#A9B6C8" stop-opacity="0"/><stop offset="0.5" stop-color="#A9B6C8"/><stop offset="1" stop-color="#A9B6C8" stop-opacity="0"/></linearGradient>`;
      inner = `<g fill="url(#${id})"><rect x="8" y="20" width="44" height="6" rx="3"/><rect x="14" y="30" width="42" height="6" rx="3"/><rect x="6" y="40" width="46" height="6" rx="3"/><rect x="16" y="50" width="36" height="6" rx="3"/></g>`;
      break;
    }
    default:
      inner = night ? moon(30, 32, 13) + stars : sun(32, 32, 13);
  }

  return `<svg class="weather-svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><defs>${defs}</defs>${inner}</svg>`;
}

/* ---------- Weather-based page theme + background animation ---------- */

function getThemeClass(main, icon, sunrise, sunset, nowSeconds) {
  const now = nowSeconds !== undefined ? nowSeconds : Date.now() / 1000;
  const isNight = !!(icon && icon.endsWith("n"));

  if (sunrise && Math.abs(now - sunrise) <= 45 * 60) return "theme-sunrise";
  if (sunset && Math.abs(now - sunset) <= 45 * 60) return "theme-sunset";

  switch (main) {
    case "Clear":
      return isNight ? "theme-clear-night" : "theme-clear-day";
    case "Clouds":
      // Few / scattered clouds (icons 02, 03) still feel like a sunny or clear sky
      if (icon && (icon.startsWith("02") || icon.startsWith("03")))
        return isNight ? "theme-clear-night" : "theme-clear-day";
      return isNight ? "theme-clouds-night" : "theme-clouds-day";
    case "Rain":
    case "Drizzle":
      return isNight ? "theme-rain-night" : "theme-rain-day";
    case "Thunderstorm":
      return "theme-thunderstorm";
    case "Snow":
      return "theme-snow";
    case "Mist":
    case "Fog":
    case "Haze":
    case "Smoke":
    case "Dust":
    case "Sand":
    case "Ash":
    case "Squall":
    case "Tornado":
      return "theme-haze";
    default:
      return isNight ? "theme-clouds-night" : "theme-clouds-day";
  }
}

function buildBackgroundFx(main, icon) {
  if (!bgFxEl) return;
  bgFxEl.innerHTML = "";

  let seed = 42;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const isNight = !!(icon && icon.endsWith("n"));
  let html = "";

  if (main === "Rain" || main === "Drizzle" || main === "Thunderstorm") {
    for (let i = 0; i < 42; i++) {
      html += `<span class="fx-drop" style="left:${(rnd() * 102).toFixed(1)}%;animation-delay:-${(rnd() * 1.2).toFixed(2)}s;animation-duration:${(0.75 + rnd() * 0.45).toFixed(2)}s"></span>`;
    }
    if (main === "Thunderstorm") html += `<span class="fx-flash"></span>`;
  } else if (main === "Snow") {
    for (let i = 0; i < 36; i++) {
      const size = (3 + rnd() * 3.5).toFixed(1);
      html += `<span class="fx-flake" style="left:${(rnd() * 100).toFixed(1)}%;width:${size}px;height:${size}px;opacity:${(0.5 + rnd() * 0.5).toFixed(2)};animation-delay:-${(rnd() * 9).toFixed(1)}s;animation-duration:${(7 + rnd() * 7).toFixed(1)}s"></span>`;
    }
  } else if (main === "Clear" && isNight) {
    for (let i = 0; i < 48; i++) {
      const size = (1.2 + rnd() * 1.6).toFixed(1);
      html += `<span class="fx-star" style="left:${(rnd() * 100).toFixed(1)}%;top:${(rnd() * 65).toFixed(1)}%;width:${size}px;height:${size}px;animation-delay:-${(rnd() * 3).toFixed(1)}s"></span>`;
    }
  } else if (main === "Clouds" || main === "Mist" || main === "Fog" || main === "Haze") {
    html += `<span class="fx-cloud" style="left:-18%;top:6%;width:340px;height:96px;animation-duration:130s;animation-delay:-40s"></span>`;
    html += `<span class="fx-cloud" style="left:22%;top:18%;width:260px;height:72px;opacity:0.7;animation-duration:175s;animation-delay:-95s"></span>`;
  }

  bgFxEl.innerHTML = html;
}

function setWeatherTheme(data) {
  const [weather] = data.weather || [];
  if (!weather) return;
  const theme = getThemeClass(weather.main, weather.icon, data.sys && data.sys.sunrise, data.sys && data.sys.sunset);
  document.body.classList.remove(
    "theme-default",
    "theme-clear-day",
    "theme-clear-night",
    "theme-clouds-day",
    "theme-clouds-night",
    "theme-rain-day",
    "theme-rain-night",
    "theme-thunderstorm",
    "theme-snow",
    "theme-haze",
    "theme-sunrise",
    "theme-sunset"
  );
  document.body.classList.add(theme);

  // Use the live canvas background (live-bg.js) when it's available,
  // otherwise fall back to the simple CSS effects.
  if (window.LiveBG) {
    if (bgFxEl) bgFxEl.innerHTML = "";
    window.LiveBG.update(data);
  } else {
    buildBackgroundFx(weather.main, weather.icon);
  }
}

/* ---------- Temperature count-up ---------- */

function animateTemperature(targetTemp) {
  if (!temperatureEl) return;
  const finalText = `${Math.round(targetTemp)}°C`;
  if (prefersReducedMotion() || typeof requestAnimationFrame !== "function") {
    temperatureEl.textContent = finalText;
    return;
  }
  const start =
    typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  const step = (ts) => {
    const nowTs = typeof ts === "number" ? ts : Date.now();
    const progress = Math.min((nowTs - start) / 600, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    temperatureEl.textContent = `${Math.round(eased * targetTemp)}°C`;
    if (progress < 1) requestAnimationFrame(step);
    else temperatureEl.textContent = finalText;
  };
  requestAnimationFrame(step);
}

/* ---------- Live local clock (keeps "Local time" ticking) ---------- */

let currentTimezone = null;
let liveClockTimer = null;

function startLiveClock() {
  if (liveClockTimer) return;
  liveClockTimer = setInterval(() => {
    if (localTimeEl && currentTimezone !== null) {
      localTimeEl.textContent = formatTime(Date.now() / 1000, currentTimezone);
    }
  }, 10000);
}

/* ---------- Rendering ---------- */

function render(data) {
  const { name, sys, coord, main, weather, wind, visibility, timezone } = data;
  const [currentWeather] = weather;

  if (locationNameEl)
    locationNameEl.textContent = sys.country ? `${name}, ${sys.country}` : name;
  if (locationCoordsEl)
    locationCoordsEl.textContent = `Lat ${coord.lat.toFixed(2)} · Lon ${coord.lon.toFixed(2)}`;
  if (lastUpdatedEl)
    lastUpdatedEl.textContent = `Updated ${formatTime(Date.now() / 1000, timezone)} · ${formatFullDate(Date.now() / 1000, timezone)}`;
  if (localTimeEl)
    localTimeEl.textContent = formatTime(Date.now() / 1000, timezone);
  currentTimezone = timezone;
  startLiveClock();

  if (temperatureEl) animateTemperature(main.temp);
  if (weatherIconEl) {
    weatherIconEl.innerHTML = weatherIconSVG(currentWeather.icon, currentWeather.description);
    if (weatherIconEl.setAttribute)
      weatherIconEl.setAttribute("aria-label", currentWeather.description);
  }
  if (conditionEl) conditionEl.textContent = currentWeather.description;
  if (heroEl) heroEl.dataset.condition = currentWeather.main;
  setWeatherTheme(data);

  if (feelsLikeEl) feelsLikeEl.textContent = `${Math.round(main.feels_like)}°C`;
  if (humidityEl) humidityEl.textContent = `${main.humidity}%`;
  if (pressureEl) pressureEl.textContent = `${main.pressure} hPa`;
  if (windEl) windEl.textContent = `${Math.round(wind.speed * 3.6)} km/h`;
  if (visibilityEl)
    visibilityEl.textContent = visibility ? `${(visibility / 1000).toFixed(1)} km` : "N/A";
  if (sunriseEl) sunriseEl.textContent = formatTime(sys.sunrise, timezone);
  if (sunsetEl) sunsetEl.textContent = formatTime(sys.sunset, timezone);

  showResults();
  if (cardEl) cardEl.hidden = false;
}

function renderHourly(entries, timezoneOffset, currentData = null) {
  if (!hourlyStrip || !hourlySection) return;
  hourlyStrip.innerHTML = "";

  const currentWeather = currentData
    ? currentData.weather
      ? currentData.weather[0]
      : currentData
    : entries.length
      ? entries[0].weather[0]
      : null;

  const makeItem = (label, dayLabel, weather, temp, popPct, windSpeed) => {
    const item = document.createElement("div");
    item.className = label === "Now" ? "hourly-item now" : "hourly-item";
    item.innerHTML = `
      <div class="day">${dayLabel || ""}</div>
      <div class="time">${label}</div>
      <span class="icon weather-icon" role="img" aria-label="${weather.description}">${weatherIconSVG(weather.icon, weather.description)}</span>
      <div class="temp">${Math.round(temp)}°</div>
      <div class="desc">${weather.description}</div>
      <div class="pop">${popPct >= 10 ? `💧 ${popPct}%` : ""}</div>
      <div class="wind">${Math.round(windSpeed * 3.6)} km/h</div>
    `;
    return item;
  };

  // "Now" first, from current weather (falling back to the first slot)
  if (currentWeather) {
    const nowTemp =
      currentData && currentData.main
        ? currentData.main.temp
        : entries.length
          ? entries[0].main.temp
          : 0;
    const nowWind =
      currentData && currentData.wind
        ? currentData.wind.speed
        : entries.length
          ? entries[0].wind.speed
          : 0;
    hourlyStrip.appendChild(makeItem("Now", "", currentWeather, nowTemp, 0, nowWind));
  }

  let prevDateKey = todayKey(timezoneOffset);
  entries.forEach((entry) => {
    const [weather] = entry.weather;
    const key = dateKeyOf(entry.dt, timezoneOffset);
    const crossesMidnight = key !== prevDateKey;
    prevDateKey = key;
    hourlyStrip.appendChild(
      makeItem(
        formatHourLabel(entry.dt, timezoneOffset),
        crossesMidnight ? formatDayName(entry.dt, timezoneOffset) : "",
        weather,
        entry.main.temp,
        entry.pop ? Math.round(entry.pop * 100) : 0,
        entry.wind.speed
      )
    );
  });

  if (hourlySubtitle) {
    const cityName = currentData && currentData.name ? currentData.name : null;
    hourlySubtitle.textContent = cityName
      ? `Next 24 hours · every 3 hours · times in ${cityName} local time`
      : `Next 24 hours · every 3 hours · times in local time`;
  }

  hourlySection.hidden = false;
}

function renderForecast(days, currentTemp = null, timezoneOffset = null, currentWeatherArg = null) {
  if (!forecastList || !forecastSection) return;
  forecastList.innerHTML = "";

  const tz =
    timezoneOffset !== null && timezoneOffset !== undefined
      ? timezoneOffset
      : days.length && days[0].timezoneOffset !== undefined
        ? days[0].timezoneOffset
        : 0;

  // One-line summary above the list
  if (forecastSummaryEl) {
    if (days.length) {
      const warmest = days.reduce((best, d) => (d.max > best.max ? d : best), days[0]);
      const wettest = days.reduce(
        (best, d) => ((d.rainMm || 0) > (best.rainMm || 0) ? d : best),
        days[0]
      );
      let summary = `<strong>Warmest:</strong> ${warmest.label} ${Math.round(warmest.max)}°`;
      if (Math.round(wettest.rainMm || 0) > 0) {
        summary += ` · <strong>Wettest:</strong> ${wettest.label}`;
      }
      forecastSummaryEl.innerHTML = summary;
      forecastSummaryEl.hidden = false;
    } else {
      forecastSummaryEl.hidden = true;
      forecastSummaryEl.textContent = "";
    }
  }

  const scaleDays = days.length ? days : [{ min: 0, max: 0 }];
  const weekMin = Math.min(
    ...scaleDays.map((d) => d.min),
    currentTemp !== null && currentTemp !== undefined ? currentTemp : Infinity
  );
  const weekMax = Math.max(
    ...scaleDays.map((d) => d.max),
    currentTemp !== null && currentTemp !== undefined ? currentTemp : -Infinity
  );
  const range = Math.max(weekMax - weekMin, 1);

  const currentWeather = currentWeatherArg
    ? currentWeatherArg.weather
      ? currentWeatherArg.weather[0]
      : currentWeatherArg
    : null;

  // Only one day's hourly strip open at a time (no DOM queries needed)
  const openState = { button: null, panel: null, chev: null };

  days.forEach((day, index) => {
    const isToday = day.isToday || day.label === "Today";
    const popPct = Math.round((day.pop || 0) * 100);
    const rainMm = Math.round(day.rainMm || 0);

    const rainPopLine = popPct >= 10 ? `💧 ${popPct}%` : "";
    const rainMmLine = rainMm > 0 ? `${rainMm} mm` : "";

    const windLine =
      typeof day.windKmh === "number" ? `${day.windKmh} km/h` : "";

    const nowTemp =
      currentTemp !== null && currentTemp !== undefined
        ? currentTemp
        : day.nowTemp !== null && day.nowTemp !== undefined
          ? day.nowTemp
          : null;

    const iconCode = isToday && currentWeather ? currentWeather.icon : daytimeIcon(day.icon);
    const description =
      isToday && currentWeather ? currentWeather.description : day.description;

    const nowMarker =
      isToday && nowTemp !== null
        ? `<span class="now-marker" style="left:${Math.min(
            Math.max(((nowTemp - weekMin) / range) * 100, 0),
            100
          )}%"></span>`
        : "";

    const item = document.createElement("li");
    item.className = "forecast-item";

    const row = document.createElement("button");
    row.type = "button";
    row.className = isToday ? "forecast-row is-today" : "forecast-row";
    row.setAttribute("aria-expanded", "false");
    row.setAttribute("aria-controls", `day-hours-${index}`);
    row.setAttribute(
      "aria-label",
      `${day.label} ${day.date}, ${description}. Show hourly readings`
    );
    row.innerHTML = `
      <span class="day-cell">
        <span class="day-name">${day.label}</span>
        <span class="day-date">${day.date}</span>${
          isToday && nowTemp !== null
            ? `<span class="now-temp">Now ${Math.round(nowTemp)}°</span>`
            : ""
        }
      </span>
      <span class="icon weather-icon" role="img" aria-label="${description}">${weatherIconSVG(iconCode, description)}</span>
      <span class="cond">${description}</span>
      <span class="rain"><span class="rain-pop">${rainPopLine}</span><span class="rain-mm">${rainMmLine}</span></span>
      <span class="windf">${windLine}</span>
      <span class="low">${Math.round(day.min)}°</span>
      <span class="temp-range" aria-hidden="true"><span class="temp-range-fill" style="left:${((day.min - weekMin) / range) * 100}%;width:${Math.max(((day.max - day.min) / range) * 100, 4)}%"></span>${nowMarker}</span>
      <span class="high">${Math.round(day.max)}°</span>
    `;

    const chev = document.createElement("span");
    chev.className = "chev";
    chev.setAttribute("aria-hidden", "true");
    chev.textContent = "▾";
    row.appendChild(chev);

    const entries = day.entries || [];
    const panel = document.createElement("div");
    panel.className = "day-hours";
    panel.id = `day-hours-${index}`;
    panel.hidden = true;
    panel.innerHTML = `<div class="day-hours-strip">${entries
      .map((entry) => {
        const [weather] = entry.weather;
        return `<div class="day-hour-item">
          <div class="time">${formatHourLabel(entry.dt, tz)}</div>
          <span class="icon weather-icon" role="img" aria-label="${weather.description}">${weatherIconSVG(weather.icon, weather.description)}</span>
          <div class="temp">${Math.round(entry.main.temp)}°</div>
        </div>`;
      })
      .join("")}</div>`;

    row.addEventListener("click", () => {
      const wasOpen = row.getAttribute("aria-expanded") === "true";
      if (openState.button) {
        openState.button.setAttribute("aria-expanded", "false");
        if (openState.panel) openState.panel.hidden = true;
        if (openState.chev) openState.chev.textContent = "▾";
        openState.button = null;
        openState.panel = null;
        openState.chev = null;
      }
      if (!wasOpen) {
        row.setAttribute("aria-expanded", "true");
        panel.hidden = false;
        chev.textContent = "▴";
        openState.button = row;
        openState.panel = panel;
        openState.chev = chev;
      }
    });

    item.appendChild(row);
    item.appendChild(panel);
    forecastList.appendChild(item);
  });

  forecastSection.hidden = false;
}

/* ---------- Fetch flow ---------- */

function fetchWeather(event) {
  if (event) event.preventDefault();

  const apiKey = apiKeyInput ? apiKeyInput.value.trim() : "";
  const rawQuery = cityInput ? cityInput.value.trim() : "";
  const { city, country, label } = parseCityQuery(rawQuery);
  lastQueryLabel = label;

  if (!apiKey) {
    showError("Please add your free OpenWeatherMap API key in Settings first.");
    setApiPanelOpen(true);
    return;
  }
  if (!city) {
    showError("Please enter a city to search.");
    if (cityInput) cityInput.focus();
    return;
  }

  const query = country ? `${city},${country}` : city;
  return loadWeather(apiKey, `q=${encodeURIComponent(query)}`, { city, country });
}

function fetchByCurrentLocation() {
  const apiKey = apiKeyInput ? apiKeyInput.value.trim() : "";
  if (!apiKey) {
    showError("Please add your free OpenWeatherMap API key in Settings first.");
    setApiPanelOpen(true);
    return;
  }
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    showError("Location isn't available on this device or browser.");
    return;
  }
  lastQueryLabel = "your location";
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      loadWeather(
        apiKey,
        `lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`,
        null
      );
    },
    () => {
      showError(
        "We couldn't access your location. Allow location permission in your browser settings and try again."
      );
    }
  );
}

async function loadWeather(apiKey, queryString, saveInfo) {
  hideError();
  setLoading(true);
  hideResults();
  if (welcomeEl) welcomeEl.hidden = true;
  if (cityInput) cityInput.blur();

  try {
    const params = `${queryString}&appid=${encodeURIComponent(apiKey)}&units=metric`;
    const currentUrl = `${API_BASE}?${params}`;
    const forecastUrl = `${FORECAST_BASE}?${params}`;

    const [currentResp, forecastResp] = await Promise.all([
      fetch(currentUrl),
      fetch(forecastUrl),
    ]);

    if (!currentResp.ok) {
      if (currentResp.status === 401) {
        throw new Error("That API key doesn't look right. Add a valid OpenWeatherMap API key in Settings.");
      }
      if (currentResp.status === 404) {
        throw new Error(
          lastQueryLabel
            ? `We couldn't find '${lastQueryLabel}'. Check the spelling and try again.`
            : "We couldn't find that location. Check the spelling and try again."
        );
      }
      throw new Error(`Request failed (${currentResp.status}). Please try again later.`);
    }

    const currentData = await currentResp.json();
    if (currentData.cod && currentData.cod != 200) {
      throw new Error(currentData.message || "Unable to fetch weather data. Please try again later.");
    }

    // A place picked from the suggestions list keeps the name the user chose
    // (OpenWeatherMap sometimes names the nearest weather station instead).
    if (saveInfo && saveInfo.displayName) {
      currentData.name = saveInfo.displayName;
      if (currentData.sys && saveInfo.country) currentData.sys.country = saveInfo.country;
    }

    // Valid key + location: remember for next visit, collapse the settings panel.
    const saveCity = saveInfo ? saveInfo.city : currentData.name;
    const saveCountry = saveInfo
      ? saveInfo.country
      : currentData.sys && currentData.sys.country
        ? currentData.sys.country
        : "";
    saveSettings(apiKey, saveCity, saveCountry);
    saveLastPlace(saveInfo && saveInfo.lat !== undefined ? saveInfo : null);
    if (!saveInfo && cityInput) {
      cityInput.value = saveCountry ? `${saveCity}, ${saveCountry}` : saveCity;
    }
    refreshApiKeyUI();
    setApiPanelOpen(false);
    hasLoadedOnce = true;

    render(currentData);
    if (window.Insights) window.Insights.current(currentData, apiKey); // wind, daylight, air quality

    if (forecastResp.ok) {
      const forecastData = await forecastResp.json();
      if (forecastData.cod == "200" || forecastData.cod == 200) {
        const tz =
          forecastData.city && forecastData.city.timezone !== undefined
            ? forecastData.city.timezone
            : currentData.timezone;
        renderHourly(getHourlyEntries(forecastData.list, tz), tz, currentData);
        renderForecast(
          aggregateForecast(forecastData.list, tz, currentData.main.temp),
          currentData.main.temp,
          tz,
          currentData.weather[0]
        );
        if (window.Insights) window.Insights.forecast(currentData, forecastData.list, tz); // rain alert
      }
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    if (err.name === "TypeError" && err.message.toLowerCase().includes("fetch")) {
      showError("We couldn't reach the weather service. Check your internet connection and try again.");
    } else {
      showError(err.message || "Something went wrong. Please try again.");
    }
    if (err.message && err.message.includes("API key")) setApiPanelOpen(true);
  } finally {
    setLoading(false);
  }
}

/* ---------- Wiring ---------- */

function enableDragScroll(el) {
  if (!el || !el.addEventListener) return;
  let dragging = false;
  let startX = 0;
  let startScroll = 0;
  el.addEventListener("pointerdown", (e) => {
    dragging = true;
    startX = e.clientX;
    startScroll = el.scrollLeft;
    el.classList.add("dragging");
  });
  el.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    el.scrollLeft = startScroll - (e.clientX - startX);
  });
  const stop = () => {
    dragging = false;
    if (el.classList) el.classList.remove("dragging");
  };
  el.addEventListener("pointerup", stop);
  el.addEventListener("pointercancel", stop);
  el.addEventListener("pointerleave", stop);
}

function attachListeners() {
  if (searchForm) searchForm.addEventListener("submit", fetchWeather);

  if (useLocationBtn)
    useLocationBtn.addEventListener("click", fetchByCurrentLocation);

  enableDragScroll(hourlyStrip);

  const toggle = $("api-toggle");
  if (toggle) {
    toggle.addEventListener("click", () => {
      const panel = $("api-panel");
      setApiPanelOpen(!!(panel && panel.hidden));
    });
  }

  const welcomeLink = $("welcome-api-link");
  if (welcomeLink) welcomeLink.addEventListener("click", () => setApiPanelOpen(true));

  const clearBtn = $("api-clear");
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      if (apiKeyInput) apiKeyInput.value = "";
      try { localStorage.removeItem(STORAGE_KEYS.apiKey); } catch (_) {}
      refreshApiKeyUI();
      if (apiKeyInput) apiKeyInput.focus();
    });
  }

  if (apiKeyInput) apiKeyInput.addEventListener("input", refreshApiKeyUI);

  const brand = $("brand-home");
  if (brand) {
    brand.addEventListener("click", (e) => {
      e.preventDefault();
      if (cityInput) cityInput.focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // Auto-load the last searched city on return visits
  const savedApiKey = apiKeyInput ? apiKeyInput.value.trim() : "";
  const savedCity = cityInput ? cityInput.value.trim() : "";
  if (savedApiKey && savedCity) {
    const place = getLastPlace();
    const placeLabel = place ? (place.country ? `${place.city}, ${place.country}` : place.city) : "";
    if (place && placeLabel === savedCity) {
      lastQueryLabel = placeLabel;
      loadWeather(savedApiKey, `lat=${encodeURIComponent(place.lat)}&lon=${encodeURIComponent(place.lon)}`, {
        ...place,
        displayName: place.city,
      });
    } else {
      fetchWeather();
    }
  }
}

restoreSettings();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", attachListeners);
} else {
  attachListeners();
}