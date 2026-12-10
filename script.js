const API_BASE = "https://api.openweathermap.org/data/2.5/weather";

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

function formatSunriseSunset(unixTimestamp, timezoneOffset) {
  const date = new Date((unixTimestamp + timezoneOffset) * 1000);
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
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
  setLoading(true);

  try {
    const query = country ? `${city},${country}` : city;
    const url = `${API_BASE}?q=${encodeURIComponent(query)}&appid=${encodeURIComponent(apiKey)}&units=metric`;
    log("fetching:", url);

    const response = await fetch(url);
    log("response status:", response.status, "ok:", response.ok);

    if (!response.ok) {
      throw new Error(`Request failed (${response.status}). Please try again later.`);
    }

    const data = await response.json();
    log("data:", data);

    if (data.cod && data.cod != 200) {
      if (data.cod == 401) {
        throw new Error("Invalid API key. Please check your OpenWeatherMap API key.");
      }
      if (data.cod == 404) {
        throw new Error("Location not found. Please check the city and country.");
      }
      throw new Error(data.message || "Unable to fetch weather data. Please try again later.");
    }

    hideError();
    render(data);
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