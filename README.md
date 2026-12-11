# Weatherly ☀️

**Live weather for any city, with a sky that matches.**

Weatherly is a weather web app built with plain HTML, CSS and JavaScript (no frameworks or libraries). Search for any city to see current conditions, an hourly and 5-day forecast, rain alerts and air quality. The background animates to match the real weather in that city.

### 👉 [Try it live](https://rays51.github.io/Weather-App/)

![Weatherly showing the weather in Sydney](assets/screenshot-desktop.jpg)

---

## Features

**Search**
- City suggestions appear as you type, with flags, state/region and country, so there's no need to type country codes
- Keyboard friendly: use ↑ ↓ and Enter to pick a place
- "Use my location" button
- Remembers your last city and loads it on your next visit

**Current weather**
- Temperature, condition, feels like, humidity, pressure, visibility, sunrise and sunset
- Wind speed with a direction arrow, compass point and gusts
- **Rain alert**, e.g. "Rain likely around 3 pm · 70% chance" or "No rain expected in the next 24 hours"
- **Daylight bar** showing day length and where the sun is right now
- **Air quality** rating from Good to Very poor, with PM2.5 and PM10 readings
- Local time for the searched city, ticking live

**Forecasts**
- Next 24 hours in 3-hour steps, with chance of rain and wind
- 5-day forecast with temperature range bars, rain amounts and wind. Tap a day to see its 3-hour breakdown
- Summary of the warmest and wettest days

**Design**
- Animated background driven by real data: cloud cover sets the number of clouds, rainfall sets rain intensity, wind speed and direction move everything, and the sun or moon follows the city's real time of day
- Page colours change with the weather and time of day, including sunrise and sunset themes
- Custom "Glow" weather icons, drawn in SVG
- Frosted-glass cards, smooth loading skeletons and animations
- Works on phones, tablets and desktops
- Respects the "reduce motion" accessibility setting

<p align="center">
  <img src="assets/screenshot-mobile.jpg" alt="Weatherly on a phone" width="300">
</p>

---

## Built with

- **HTML, CSS and JavaScript**: no frameworks, libraries or build tools
- **Canvas API** for the live weather background
- **[OpenWeatherMap](https://openweathermap.org/)** APIs: current weather, 5-day / 3-hour forecast and air pollution
- **[Open-Meteo](https://open-meteo.com/)** geocoding API for city suggestions
- **GitHub Pages** for hosting

## Project structure

```
Weather-App/
├── index.html          # Page layout
├── css/
│   └── style.css       # All styling and weather themes
├── js/
│   ├── script.js       # Main app: search, current weather, forecasts, icons
│   ├── city-search.js  # City suggestions as you type
│   ├── insights.js     # Rain alert, wind direction, daylight bar, air quality
│   └── live-bg.js      # Animated, data-driven weather background
└── assets/             # Favicon, screenshots and link-preview image
```

## Run it yourself

1. **Get a free API key** from [OpenWeatherMap](https://home.openweathermap.org/users/sign_up). New keys can take up to a couple of hours to start working.
2. **Download or clone** this repository:
   ```bash
   git clone https://github.com/rays51/Weather-App.git
   ```
3. **Open it with a local server.** In VS Code, install the *Live Server* extension, right-click `index.html` and choose **Open with Live Server**. Or, from the project folder, run:
   ```bash
   python3 -m http.server 8000
   ```
   and open http://localhost:8000.
4. Click **Settings**, paste your API key and search for a city.

Your API key is stored only in your own browser (localStorage). It is never part of the code or this repository.

## What I learned

- Working with REST APIs and handling errors such as wrong keys, unknown cities and network failures
- Handling time zones: every time is shown in the searched city's own local time
- Drawing smooth animations with the Canvas API and `requestAnimationFrame`
- Responsive layouts with CSS Grid and Flexbox
- Accessibility: keyboard navigation, ARIA roles and reduced-motion support
- Using Git and GitHub from VS Code, and publishing with GitHub Pages

## Credits

- Weather and air quality data: [OpenWeatherMap](https://openweathermap.org/)
- City search: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
