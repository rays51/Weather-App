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
const countryInput = $("country");
const searchForm = $("search-form");
const getWeatherBtn = $("get-weather");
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

function restoreSettings() {
  try {
    const apiKey = localStorage.getItem(STORAGE_KEYS.apiKey);
    const city = localStorage.getItem(STORAGE_KEYS.city);
    const country = localStorage.getItem(STORAGE_KEYS.country);
    if (apiKey && apiKeyInput) apiKeyInput.value = apiKey;
    if (city && cityInput) cityInput.value = city;
    if (country && countryInput) countryInput.value = country;
  } catch (_) { /* ignore */ }
  refreshApiKeyUI();
}

/* ---------- Loading / errors / visibility ---------- */

function setLoading(loading) {
  if (getWeatherBtn) {
    getWeatherBtn.disabled = loading;
    getWeatherBtn.textContent = loading ? "Searching…" : "Search";
  }
  document.body.setAttribute("aria-busy", String(loading));
}

function showError(message) {
  if (errorEl) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }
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
  return days.slice(0, 6);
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

  if (temperatureEl) temperatureEl.textContent = `${Math.round(main.temp)}°C`;
  if (weatherIconEl) {
    weatherIconEl.src = `https://openweathermap.org/img/wn/${currentWeather.icon}@2x.png`;
    weatherIconEl.alt = currentWeather.description;
  }
  if (conditionEl) conditionEl.textContent = currentWeather.description;
  if (heroEl) heroEl.dataset.condition = currentWeather.main;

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
      <img class="icon" src="https://openweathermap.org/img/wn/${weather.icon}@2x.png" alt="${weather.description}" width="44" height="44" loading="lazy">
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
      <img class="icon" src="https://openweathermap.org/img/wn/${iconCode}@2x.png" alt="${description}" width="40" height="40" loading="lazy">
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
          <img class="icon" src="https://openweathermap.org/img/wn/${weather.icon}@2x.png" alt="${weather.description}" width="36" height="36" loading="lazy">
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

async function fetchWeather(event) {
  if (event) event.preventDefault();

  const apiKey = apiKeyInput ? apiKeyInput.value.trim() : "";
  const city = cityInput ? cityInput.value.trim() : "";
  const country = countryInput ? countryInput.value.trim() : "";

  if (!apiKey) {
    showError("Please add your OpenWeatherMap API key first.");
    setApiPanelOpen(true);
    return;
  }
  if (!city) {
    showError("Please enter a city to search.");
    if (cityInput) cityInput.focus();
    return;
  }

  hideError();
  setLoading(true);
  if (cityInput) cityInput.blur();

  try {
    const query = country ? `${city},${country}` : city;
    const params = `q=${encodeURIComponent(query)}&appid=${encodeURIComponent(apiKey)}&units=metric`;
    const currentUrl = `${API_BASE}?${params}`;
    const forecastUrl = `${FORECAST_BASE}?${params}`;

    const [currentResp, forecastResp] = await Promise.all([
      fetch(currentUrl),
      fetch(forecastUrl),
    ]);

    if (!currentResp.ok) {
      if (currentResp.status === 401) {
        throw new Error("Invalid API key. Please check your OpenWeatherMap API key in the API key settings.");
      }
      if (currentResp.status === 404) {
        throw new Error("Location not found. Please check the city and country and try again.");
      }
      throw new Error(`Request failed (${currentResp.status}). Please try again later.`);
    }

    const currentData = await currentResp.json();
    if (currentData.cod && currentData.cod != 200) {
      throw new Error(currentData.message || "Unable to fetch weather data. Please try again later.");
    }

    // Valid key + location: remember for next visit, collapse the settings panel.
    saveSettings(apiKey, city, country);
    refreshApiKeyUI();
    setApiPanelOpen(false);

    hideResults();
    render(currentData);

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
      }
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    if (err.name === "TypeError" && err.message.toLowerCase().includes("fetch")) {
      showError("Network request failed. Please check your internet connection and make sure you're viewing this page over HTTP (http://localhost:8000), not file://.");
    } else {
      showError(err.message || "An unexpected error occurred.");
    }
    if (err.message && err.message.includes("API key")) setApiPanelOpen(true);
  } finally {
    setLoading(false);
  }
}

/* ---------- Wiring ---------- */

function attachListeners() {
  if (searchForm) searchForm.addEventListener("submit", fetchWeather);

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
}

restoreSettings();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", attachListeners);
} else {
  attachListeners();
}
