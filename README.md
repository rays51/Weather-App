# Weatherly

A simple, clean, and minimalist weather web application that retrieves live weather
information using the [OpenWeatherMap API](https://openweathermap.org/).

## Features

- Enter a city and country to look up live weather from the header search bar
- API key lives in a collapsible "API key" settings panel (not the main form) and is
  saved in browser local storage after a successful search, so it only needs entering once
- Displays location name, temperature, weather condition, and additional details
  (feels like, humidity, pressure, wind, visibility, sunrise, sunset)
- Hourly forecast timeline for the rest of today (temperatures, condition,
  chance of rain, wind) so you can see what the afternoon/evening looks like
- 7-day daily forecast as a list (day, condition, chance of rain, low–high range bar)
- Error handling for missing input, invalid API key, location not found, and
  network failures
- Fully responsive, mobile-friendly interface

## Project structure

```
Weather_App/
├── index.html   # Application markup
├── style.css    # Styles
├── script.js    # Application logic
└── README.md    # This file
```

## How to run

**Important:** Because the app calls the OpenWeatherMap API from the browser, you must
serve the files over HTTP. Do **not** open `index.html` directly by double-clicking it
(the `file://` origin is blocked by the browser's same-origin policy).

1. Open a terminal in the `Weather_App` folder.
2. Start a local server:

   ```bash
   python3 -m http.server 8000
   ```

3. Open your browser and go to `http://localhost:8000`.
4. Click **API key** in the header, paste your free API key from
   [OpenWeatherMap](https://home.openweathermap.org/users/sign_up), then search for a
   city (e.g. `London`, `GB`) in the header search bar.

No build step or installation is required — it is a static frontend app.

## API key

The OpenWeatherMap API key is entered by the user in the browser. After a successful
search it is saved in that browser's local storage only (so the header search works
without re-entering it) and can be cleared any time from the **API key** panel. It is
never sent anywhere except the OpenWeatherMap API when requesting weather data.

## License

MIT
