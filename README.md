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

## Project structure

```
Weather_App/
├── index.html   # Application markup
├── style.css    # Styles
├── script.js    # Application logic
└── README.md    # This file
```

## How to run

1. Open the project folder.
2. Open `index.html` in any modern web browser.
3. Get a free API key from [OpenWeatherMap](https://home.openweathermap.org/users/sign_up).
4. Enter your API key, a city, and a country code (e.g. `London`, `GB`), then click
   **Get Weather**.

No build step, server, or installation is required — it is a static frontend app.

## API key

The OpenWeatherMap API key is entered by the user in the browser and is never stored
or transmitted anywhere except to the OpenWeatherMap API when you request weather data.

## License

MIT
