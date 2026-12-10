# Weatherly

A simple, clean, and minimalist weather web application that retrieves live weather
information using the [OpenWeatherMap API](https://openweathermap.org/).

## Features

- Enter a city and country to look up live weather
- Enter your own OpenWeatherMap API key through the interface (nothing is hard-coded)
- Displays location name, temperature, weather condition, and additional details
  (feels like, humidity, pressure, wind, visibility, sunrise, sunset)
- Error handling for missing input, invalid API key, location not found, and
  network failures
- Fully responsive, mobile-friendly interface
- 7-day weekly forecast below current weather (day, high/low temps, condition icon)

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
4. Get a free API key from [OpenWeatherMap](https://home.openweathermap.org/users/sign_up).
5. Enter your API key, a city, and a country code (e.g. `London`, `GB`), then click
   **Get Weather**.

No build step or installation is required — it is a static frontend app.

## API key

The OpenWeatherMap API key is entered by the user in the browser and is never stored
or transmitted anywhere except to the OpenWeatherMap API when you request weather data.

## License

MIT
