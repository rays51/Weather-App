const API_BASE = "https://api.openweathermap.org/data/2.5/weather";
const CORS_PROXY = "https://api.allorigins.win/raw?url=";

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

function setLoading(loading) {
  getWeatherBtn.disabled = loading;
  getWeatherBtn.textContent = loading ? "Fetching..." : "Get Weather";
  hideError();
  hideCard();
}

function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
  hideCard();
}

function hideError() {
  errorEl.hidden = true;
  errorEl.textContent = "";
}

function showCard() {
  cardEl.hidden = false;
  resultSection.hidden = false;
}

function hideCard() {
  cardEl.hidden = true;
}

function formatSunriseSunset(unixTimestamp, timezoneOffset) {
  const date = new Date((unixTimestamp + timezoneOffset) * 1000);
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function render(data) {
  const { name, sys, coord, main, weather, wind, visibility, timezone } = data;
  const [currentWeather] = weather;

  locationNameEl.textContent = sys.country ? `${name}, ${sys.country}` : name;
  locationCoordsEl.textContent = `Lat: ${coord.lat.toFixed(2)}, Lon: ${coord.lon.toFixed(2)}`;

  temperatureEl.textContent = `${Math.round(main.temp)}°C`;
  weatherIconEl.src = `https://openweathermap.org/img/wn/${currentWeather.icon}@2x.png`;
  weatherIconEl.alt = currentWeather.description;
  conditionEl.textContent = currentWeather.description;

  feelsLikeEl.textContent = `${Math.round(main.feels_like)}°C`;
  humidityEl.textContent = `${main.humidity}%`;
  pressureEl.textContent = `${main.pressure} hPa`;
  windEl.textContent = `${Math.round(wind.speed * 3.6)} km/h`;
  visibilityEl.textContent = visibility ? `${(visibility / 1000).toFixed(1)} km` : "N/A";
  sunriseEl.textContent = formatSunriseSunset(sys.sunrise, timezone);
  sunsetEl.textContent = formatSunriseSunset(sys.sunset, timezone);

  showCard();
}

async function fetchWeather() {
  const apiKey = apiKeyInput.value.trim();
  const city = cityInput.value.trim();
  const country = countryInput.value.trim();

  if (!apiKey) {
    showError("Please enter your OpenWeatherMap API key.");
    return;
  }
  if (!city) {
    showError("Please enter a city.");
    return;
  }

  setLoading(true);

  try {
    const query = country ? `${city},${country}` : city;
    const targetUrl = `${API_BASE}?q=${encodeURIComponent(query)}&appid=${encodeURIComponent(apiKey)}&units=metric`;
    const proxyUrl = CORS_PROXY + encodeURIComponent(targetUrl);

    const response = await fetch(proxyUrl);

    if (!response.ok) {
      throw new Error(`Request failed (${response.status}). Please try again later.`);
    }

    const data = await response.json();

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
    if (err.name === "TypeError" && err.message.includes("fetch")) {
      showError("Network request failed. Please check your internet connection.");
    } else {
      showError(err.message || "An unexpected error occurred.");
    }
  } finally {
    setLoading(false);
  }
}

getWeatherBtn.addEventListener("click", fetchWeather);

[apiKeyInput, cityInput, countryInput].forEach((input) => {
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      fetchWeather();
    }
  });
});
