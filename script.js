const API_BASE = "https://api.openweathermap.org/data/2.5/weather";
const FORECAST_BASE = "https://api.openweathermap.org/data/2.5/forecast";

function log(...args) {
  console.log("[Weatherly]", ...args);
}

log("script loaded");

const apiKeyInput = document.getElementById("api-key");
const cityInput = document.getElementById("city");
const countryInput = document.getElementById("country");
const getWeatherBtn = document.getElementById("get-weather");
const resultSection = document.getElementById("result");
const errorEl = document.getElementById("error");
const cardEl = document.getElementById("weather-card");
const forecastSection = document.getElementById("forecast");
const forecastGrid = document.getElementById("forecast-grid");

const locationNameEl = document.getElementById("location-name");
const locationCoordsEl = document.getElementById("location-coords");
const temperatureEl = document.getElementById("temperature");
const weatherIconEl = document.getElementById("weather-icon");
const conditionEl = document.getElementById("condition");
const feelsLikeEl = document.getElementById("feels-like");
const humidityEl = document.getElementById("humidity");
const pressureEl = document.getElementById("pressure");
const windEl = document.getElementById("wind");
const visibilityEl = document.getElementById("visibility");
const sunriseEl = document.getElementById("sunrise");
const sunsetEl = document.getElementById("sunset");

log("elements resolved:", {
  apiKeyInput: !!apiKeyInput,
  cityInput: !!cityInput,
  countryInput: !!countryInput,
  getWeatherBtn: !!getWeatherBtn,
  errorEl: !!errorEl,
  cardEl: !!cardEl,
  forecastSection: !!forecastSection,
  forecastGrid: !!forecastGrid,
});

function setLoading(loading) {
  log("setLoading", loading);
  if (getWeatherBtn) {
    getWeatherBtn.disabled = loading;
    getWeatherBtn.textContent = loading ? "Fetching..." : "Get Weather";
  }
}

function showError(message) {
  log("showError:", message);
  if (errorEl) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }
  hideCard();
  hideForecast();
  if (!errorEl) {
    alert(message);
  }
}

function hideError() {
  if (errorEl) {
    errorEl.hidden = true;
    errorEl.textContent = "";
  }
}

function showCard() {
  log("showCard");
  if (cardEl) cardEl.hidden = false;
  if (resultSection) resultSection.hidden = false;
}

function hideCard() {
  if (cardEl) cardEl.hidden = true;
}

function showForecast() {
  if (forecastSection) forecastSection.hidden = false;
}

function hideForecast() {
  if (forecastSection) forecastSection.hidden = true;
  if (forecastGrid) forecastGrid.innerHTML = "";
}

function formatSunriseSunset(unixTimestamp, timezoneOffset) {
  const date = new Date((unixTimestamp + timezoneOffset) * 1000);
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

function formatDayName(unixTimestamp, timezoneOffset) {
  const date = new Date((unixTimestamp + timezoneOffset) * 1000);
  return date.toLocaleDateString(undefined, { weekday: "short" });
}

function formatDate(unixTimestamp, timezoneOffset) {
  const date = new Date((unixTimestamp + timezoneOffset) * 1000);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function aggregateForecast(list, timezoneOffset) {
  const byDay = new Map();

  for (const entry of list) {
    const dateKey = new Date((entry.dt + timezoneOffset) * 1000)
      .toISOString()
      .slice(0, 10);

    if (!byDay.has(dateKey)) {
      byDay.set(dateKey, {
        temps: [],
        icons: [],
        dt: entry.dt,
      });
    }

    const day = byDay.get(dateKey);
    day.temps.push(entry.main.temp);
    day.icons.push(entry);
  }

  const days = [];

  for (const [dateKey, day] of byDay.entries()) {
    const temps = day.temps;
    const min = Math.min(...temps);
    const max = Math.max(...temps);

    const noonIndex = day.icons.findIndex(
      (e) => {
        const h = new Date((e.dt + timezoneOffset) * 1000).getUTCHours();
        return h >= 11 && h <= 13;
      }
    );
    const representative = day.icons[noonIndex >= 0 ? noonIndex : Math.floor(day.icons.length / 2)];
    const [weather] = representative.weather;

    days.push({
      dateKey,
      dayName: formatDayName(day.dt, timezoneOffset),
      date: formatDate(day.dt, timezoneOffset),
      icon: weather.icon,
      description: weather.description,
      min,
      max,
    });
  }

  days.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  return days;
}

function render(data) {
  log("render:", data);
  const { name, sys, coord, main, weather, wind, visibility, timezone } = data;
  const [currentWeather] = weather;

  if (locationNameEl)
    locationNameEl.textContent = sys.country ? `${name}, ${sys.country}` : name;
  if (locationCoordsEl)
    locationCoordsEl.textContent = `Lat: ${coord.lat.toFixed(2)}, Lon: ${coord.lon.toFixed(2)}`;

  if (temperatureEl)
    temperatureEl.textContent = `${Math.round(main.temp)}°C`;
  if (weatherIconEl) {
    weatherIconEl.src = `https://openweathermap.org/img/wn/${currentWeather.icon}@2x.png`;
    weatherIconEl.alt = currentWeather.description;
  }
  if (conditionEl) conditionEl.textContent = currentWeather.description;

  if (feelsLikeEl) feelsLikeEl.textContent = `${Math.round(main.feels_like)}°C`;
  if (humidityEl) humidityEl.textContent = `${main.humidity}%`;
  if (pressureEl) pressureEl.textContent = `${main.pressure} hPa`;
  if (windEl) windEl.textContent = `${Math.round(wind.speed * 3.6)} km/h`;
  if (visibilityEl)
    visibilityEl.textContent = visibility
      ? `${(visibility / 1000).toFixed(1)} km`
      : "N/A";
  if (sunriseEl)
    sunriseEl.textContent = formatSunriseSunset(sys.sunrise, timezone);
  if (sunsetEl)
    sunsetEl.textContent = formatSunriseSunset(sys.sunset, timezone);

  showCard();
}

function renderForecast(days) {
  log("renderForecast:", days);
  if (!forecastGrid) return;

  forecastGrid.innerHTML = "";

  for (const day of days) {
    const card = document.createElement("div");
    card.className = "forecast-day";

    card.innerHTML = `
      <div class="day">${day.dayName}</div>
      <div class="date">${day.date}</div>
      <img class="icon" src="https://openweathermap.org/img/wn/${day.icon}@2x.png" alt="${day.description}" width="40" height="40">
      <div class="condition">${day.description}</div>
      <div class="temps">
        <span>${Math.round(day.max)}°</span>
        <span class="low">${Math.round(day.min)}°</span>
      </div>
    `;

    forecastGrid.appendChild(card);
  }

  showForecast();
}

async function fetchWeather() {
  log("fetchWeather called");

  const apiKey = apiKeyInput ? apiKeyInput.value.trim() : "";
  const city = cityInput ? cityInput.value.trim() : "";
  const country = countryInput ? countryInput.value.trim() : "";

  log("inputs:", { hasApiKey: !!apiKey, city, country });

  if (!apiKey) {
    showError("Please enter your OpenWeatherMap API key.");
    return;
  }
  if (!city) {
    showError("Please enter a city.");
    return;
  }

  hideError();
  hideCard();
  hideForecast();
  setLoading(true);

  try {
    const query = country ? `${city},${country}` : city;
    const currentUrl = `${API_BASE}?q=${encodeURIComponent(query)}&appid=${encodeURIComponent(apiKey)}&units=metric`;
    const forecastUrl = `${FORECAST_BASE}?q=${encodeURIComponent(query)}&appid=${encodeURIComponent(apiKey)}&units=metric`;

    log("fetching current:", currentUrl);
    log("fetching forecast:", forecastUrl);

    const [currentResp, forecastResp] = await Promise.all([
      fetch(currentUrl),
      fetch(forecastUrl),
    ]);

    log("current response status:", currentResp.status, "ok:", currentResp.ok);
    log("forecast response status:", forecastResp.status, "ok:", forecastResp.ok);

    if (!currentResp.ok) {
      throw new Error(`Request failed (${currentResp.status}). Please try again later.`);
    }

    const currentData = await currentResp.json();
    log("current data:", currentData);

    if (currentData.cod && currentData.cod != 200) {
      if (currentData.cod == 401) {
        throw new Error("Invalid API key. Please check your OpenWeatherMap API key.");
      }
      if (currentData.cod == 404) {
        throw new Error("Location not found. Please check the city and country.");
      }
      throw new Error(currentData.message || "Unable to fetch weather data. Please try again later.");
    }

    hideError();
    render(currentData);

    if (!forecastResp.ok) {
      log("forecast request failed, skipping forecast");
    } else {
      const forecastData = await forecastResp.json();
      log("forecast data:", forecastData);

      if (forecastData.cod && forecastData.cod != "200") {
        log("forecast API error:", forecastData.message);
      } else {
        const days = aggregateForecast(forecastData.list, currentData.timezone);
        renderForecast(days);
      }
    }
  } catch (err) {
    log("catch:", err.name, err.message);
    if (err.name === "TypeError" && err.message.toLowerCase().includes("fetch")) {
      showError("Network request failed. Please check your internet connection and make sure you're viewing this page over HTTP (http://localhost:8000), not file://.");
    } else {
      showError(err.message || "An unexpected error occurred.");
    }
  } finally {
    setLoading(false);
  }
}

function attachListeners() {
  log("attachListeners");
  if (getWeatherBtn) {
    getWeatherBtn.addEventListener("click", fetchWeather);
  }
  [apiKeyInput, cityInput, countryInput].forEach((input) => {
    if (input) {
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          fetchWeather();
        }
      });
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", attachListeners);
} else {
  attachListeners();
}

window.addEventListener("error", (event) => {
  log("UNCATCHED ERROR:", event.message, event.filename, event.lineno);
  alert("Weatherly error: " + event.message + "\n(see console for details)");
});
