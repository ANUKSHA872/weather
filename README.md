# Weather App

A clean, professional weather application that displays live weather data. No API key required.

## Features

- **Live weather** — Current conditions, temperature, humidity, wind, pressure
- **5-day forecast** — Daily high/low temperatures
- **City search** — Search any city worldwide
- **My location** — Use your device's GPS for local weather
- **No signup** — Uses free Open-Meteo API (no API key needed)

## How to Run

1. Open `index.html` in your browser, or
2. Use a local server (recommended for best experience):
   ```bash
   npx serve .
   ```
   Then open http://localhost:3000

## Tech Stack

- Vanilla HTML, CSS, JavaScript
- [Open-Meteo](https://open-meteo.com/) — Weather data
- [Nominatim](https://nominatim.openstreetmap.org/) — Reverse geocoding for "My location"
