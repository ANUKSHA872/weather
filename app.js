/**
 * Weather App - Live weather using Open-Meteo API (no API key required)
 */

// WMO Weather code mapping with theme for dynamic background
const WEATHER_CODES = {
  0: { desc: 'Clear sky', icon: '☀️', theme: 'sunny' },
  1: { desc: 'Mainly clear', icon: '🌤️', theme: 'sunny' },
  2: { desc: 'Partly cloudy', icon: '⛅', theme: 'cloudy' },
  3: { desc: 'Overcast', icon: '☁️', theme: 'cloudy' },
  45: { desc: 'Foggy', icon: '🌫️', theme: 'foggy' },
  48: { desc: 'Depositing rime fog', icon: '🌫️', theme: 'foggy' },
  51: { desc: 'Light drizzle', icon: '🌧️', theme: 'rainy' },
  53: { desc: 'Moderate drizzle', icon: '🌧️', theme: 'rainy' },
  55: { desc: 'Dense drizzle', icon: '🌧️', theme: 'rainy' },
  56: { desc: 'Light freezing drizzle', icon: '🌧️', theme: 'rainy' },
  57: { desc: 'Dense freezing drizzle', icon: '🌧️', theme: 'rainy' },
  61: { desc: 'Slight rain', icon: '🌧️', theme: 'rainy' },
  63: { desc: 'Moderate rain', icon: '🌧️', theme: 'rainy' },
  65: { desc: 'Heavy rain', icon: '🌧️', theme: 'rainy' },
  66: { desc: 'Light freezing rain', icon: '🌧️', theme: 'rainy' },
  67: { desc: 'Heavy freezing rain', icon: '🌧️', theme: 'rainy' },
  71: { desc: 'Slight snow', icon: '❄️', theme: 'snowy' },
  73: { desc: 'Moderate snow', icon: '❄️', theme: 'snowy' },
  75: { desc: 'Heavy snow', icon: '❄️', theme: 'snowy' },
  77: { desc: 'Snow grains', icon: '❄️', theme: 'snowy' },
  80: { desc: 'Slight rain showers', icon: '🌦️', theme: 'rainy' },
  81: { desc: 'Moderate rain showers', icon: '🌦️', theme: 'rainy' },
  82: { desc: 'Violent rain showers', icon: '🌦️', theme: 'rainy' },
  85: { desc: 'Slight snow showers', icon: '🌨️', theme: 'snowy' },
  86: { desc: 'Heavy snow showers', icon: '🌨️', theme: 'snowy' },
  95: { desc: 'Thunderstorm', icon: '⛈️', theme: 'stormy' },
  96: { desc: 'Thunderstorm with slight hail', icon: '⛈️', theme: 'stormy' },
  99: { desc: 'Thunderstorm with heavy hail', icon: '⛈️', theme: 'stormy' },
};

function getWeatherInfo(code) {
  return WEATHER_CODES[code] || { desc: 'Unknown', icon: '🌡️', theme: 'default' };
}

// Apply weather-based theme to body (dynamic background)
function setWeatherTheme(weatherCode, timezone) {
  const info = getWeatherInfo(weatherCode);
  let theme = info.theme || 'default';
  try {
    const hour = new Date().toLocaleString('en', { hour: 'numeric', hour12: false, timeZone: timezone || 'UTC' });
    const h = parseInt(hour, 10);
    const isNight = h < 6 || h >= 19;
    if ((theme === 'sunny') && isNight) theme = 'night';
  } catch (_) {}
  document.getElementById('weatherBody').className = `theme-${theme}`;
}

// DOM elements
const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const searchResults = document.getElementById('searchResults');
const countryFilter = document.getElementById('countryFilter');
const locationBtn = document.getElementById('locationBtn');
const loading = document.getElementById('loading');
const error = document.getElementById('error');
const errorMessage = document.getElementById('errorMessage');
const retryBtn = document.getElementById('retryBtn');
const weatherContent = document.getElementById('weatherContent');

// API endpoints - ECMWF for accurate current conditions (matches Google/weather stations)
const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const ECMWF_URL = 'https://api.open-meteo.com/v1/ecmwf';

// State
let lastSearch = null;

// Show/hide UI states
function setLoading(show) {
  loading.classList.toggle('active', show);
  error.classList.remove('active');
  weatherContent.classList.remove('active');
}

function setError(message) {
  loading.classList.remove('active');
  error.classList.add('active');
  weatherContent.classList.remove('active');
  errorMessage.textContent = message;
}

function setWeather(show) {
  loading.classList.remove('active');
  error.classList.remove('active');
  weatherContent.classList.toggle('active', show);
}

// Fetch with timeout
async function fetchWithTimeout(url, options = {}, timeout = 15000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (err) {
    clearTimeout(id);
    if (err.name === 'AbortError') throw new Error('Request timed out. Check your internet connection.');
    throw err;
  }
}

// Search places - returns all matching results
async function searchPlaces(query, countryCode = '') {
  if (!query || query.length < 2) return [];
  const params = new URLSearchParams({
    name: query.trim(),
    count: 15,
    language: 'en',
  });
  if (countryCode) params.set('country_code', countryCode);
  const res = await fetchWithTimeout(`${GEOCODING_URL}?${params}`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.results || [];
}

// Get display name for a location result
function getDisplayName(result) {
  const parts = [result.name];
  if (result.admin1) parts.push(result.admin1);
  if (result.country) parts.push(result.country);
  return parts.join(', ');
}

// Get current hour index in hourly data (matches location's local time)
function getCurrentHourIndex(hourlyTimes, timezone) {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    timeZone: timezone,
  });
  const parts = formatter.formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  const target = `${get('year')}-${get('month')}-${get('day')}T${get('hour').padStart(2, '0')}:00`;
  let idx = hourlyTimes.indexOf(target);
  if (idx < 0) {
    // Fallback: use hour of day for first 24 hours
    const hour = parseInt(get('hour'), 10);
    idx = Math.min(hour, (hourlyTimes.length || 24) - 1);
  }
  return Math.max(0, Math.min(idx, hourlyTimes.length - 1));
}

// Fetch weather - uses ECMWF for accurate current conditions (matches Google), standard for forecast
async function fetchWeather(lat, lon) {
  // Use auto so API returns location's timezone (e.g. Asia/Kolkata for Udupi)
  const timezone = 'auto';

  // Fetch ECMWF (more accurate, matches weather stations) + standard forecast in parallel
  const [ecmwfRes, forecastRes] = await Promise.all([
    fetchWithTimeout(
      `${ECMWF_URL}?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,surface_pressure,apparent_temperature&timezone=${timezone}&forecast_days=2`
    ),
    fetchWithTimeout(
      `${FORECAST_URL}?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=${timezone}&forecast_days=5`
    ),
  ]);

  const forecastData = await forecastRes.json();
  if (!forecastRes.ok) throw new Error('Failed to fetch forecast');

  // Use ECMWF for current conditions (more accurate), fallback to standard
  let current = null;
  let dataTimezone = forecastData.timezone || timezone;

  if (ecmwfRes.ok) {
    const ecmwfData = await ecmwfRes.json();
    const times = ecmwfData.hourly?.time || [];
    const safeIdx = getCurrentHourIndex(times, ecmwfData.timezone || timezone);

    if (ecmwfData.hourly?.temperature_2m?.[safeIdx] != null) {
      dataTimezone = ecmwfData.timezone || timezone;
      current = {
        temperature_2m: ecmwfData.hourly.temperature_2m[safeIdx],
        relative_humidity_2m: ecmwfData.hourly.relative_humidity_2m?.[safeIdx] ?? 0,
        wind_speed_10m: ecmwfData.hourly.wind_speed_10m?.[safeIdx] ?? 0,
        weather_code: ecmwfData.hourly.weather_code?.[safeIdx] ?? 0,
        apparent_temperature: ecmwfData.hourly.apparent_temperature?.[safeIdx] ?? ecmwfData.hourly.temperature_2m[safeIdx],
        surface_pressure: ecmwfData.hourly.surface_pressure?.[safeIdx] ?? 0,
      };
    }
  }

  // Fallback: use standard forecast API for current
  if (!current) {
    const stdRes = await fetchWithTimeout(
      `${FORECAST_URL}?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,apparent_temperature,surface_pressure&timezone=${timezone}`
    );
    const stdData = await stdRes.json();
    if (stdRes.ok && stdData.current) {
      current = stdData.current;
    }
  }

  if (!current) throw new Error('Failed to fetch weather data');

  return {
    current,
    daily: forecastData.daily,
    timezone: dataTimezone,
  };
}

// Format date
function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

function formatShortDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

// Format time for "Updated at"
function formatTime(timezone) {
  return new Date().toLocaleTimeString('en', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: timezone,
  });
}

// Render weather
function renderWeather(data, locationName) {
  const { current, daily, timezone } = data;
  const info = getWeatherInfo(current.weather_code);

  setWeatherTheme(current.weather_code, timezone);
  document.getElementById('cityName').textContent = locationName;
  document.getElementById('currentDate').textContent = formatDate(new Date().toISOString());
  const updatedEl = document.getElementById('updatedTime');
  if (updatedEl) updatedEl.textContent = `Updated ${formatTime(timezone || 'UTC')}`;
  document.getElementById('tempValue').textContent = Math.round(current.temperature_2m);
  document.getElementById('weatherIcon').textContent = info.icon;
  document.getElementById('weatherDesc').textContent = info.desc;
  document.getElementById('feelsLike').textContent = `Feels like ${Math.round(current.apparent_temperature)}°C`;
  document.getElementById('humidity').textContent = `${current.relative_humidity_2m}%`;
  document.getElementById('windSpeed').textContent = `${current.wind_speed_10m} km/h`;
  document.getElementById('pressure').textContent = `${current.surface_pressure ?? '—'} hPa`;

  // Forecast
  const list = document.getElementById('forecastList');
  list.innerHTML = '';
  for (let i = 0; i < daily.time.length; i++) {
    const dayInfo = getWeatherInfo(daily.weather_code[i]);
    const item = document.createElement('div');
    item.className = 'forecast-item';
    item.innerHTML = `
      <span class="forecast-day">${formatShortDate(daily.time[i])}</span>
      <div class="forecast-weather">
        <span class="forecast-icon">${dayInfo.icon}</span>
        <div class="forecast-temps">
          <span class="forecast-temp-max">${Math.round(daily.temperature_2m_max[i])}°</span>
          <span class="forecast-temp-min">${Math.round(daily.temperature_2m_min[i])}°</span>
        </div>
      </div>
    `;
    list.appendChild(item);
  }
}

// Load weather for a location
async function loadWeather(lat, lon, locationName) {
  setLoading(true);
  try {
    const data = await fetchWeather(lat, lon);
    renderWeather(data, locationName);
    setWeather(true);
    lastSearch = { lat, lon, locationName };
  } catch (err) {
    const msg = err.message || 'Unable to load weather data';
    setError(msg + ' — Try again or check your internet connection.');
    console.error('Weather fetch error:', err);
  }
}

// Show search results dropdown
function showSearchResults(results) {
  searchResults.innerHTML = '';
  if (results.length === 0) {
    searchResults.classList.remove('active');
    return;
  }
  results.forEach((place) => {
    const item = document.createElement('div');
    item.className = 'search-result-item';
    item.role = 'option';
    item.innerHTML = `
      <span class="result-name">${place.name}</span>
      <span class="result-detail">${[place.admin1, place.country].filter(Boolean).join(', ')}</span>
    `;
    item.addEventListener('click', () => selectPlace(place));
    searchResults.appendChild(item);
  });
  searchResults.classList.add('active');
}

function hideSearchResults() {
  searchResults.classList.remove('active');
}

function selectPlace(place) {
  const name = getDisplayName(place);
  loadWeather(place.latitude, place.longitude, name);
  searchInput.value = '';
  hideSearchResults();
}

// Debounced live search
let searchDebounce;
searchInput.addEventListener('input', async () => {
  clearTimeout(searchDebounce);
  const query = searchInput.value.trim();
  if (query.length < 2) {
    hideSearchResults();
    return;
  }
  searchDebounce = setTimeout(async () => {
    try {
      const countryCode = countryFilter.value || '';
      const results = await searchPlaces(query, countryCode);
      showSearchResults(results);
    } catch {
      hideSearchResults();
    }
  }, 300);
});

searchInput.addEventListener('focus', () => {
  if (searchResults.children.length > 0) searchResults.classList.add('active');
});

document.addEventListener('click', (e) => {
  if (!searchInput.contains(e.target) && !searchResults.contains(e.target)) {
    hideSearchResults();
  }
});

// Search form submit
searchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const query = searchInput.value.trim();
  if (!query) return;

  setLoading(true);
  hideSearchResults();
  try {
    const countryCode = countryFilter.value || '';
    const results = await searchPlaces(query, countryCode);
    if (results.length === 0) {
      setError(`No results for "${query}"${countryCode ? ' in selected country' : ''}. Try a different spelling.`);
      return;
    }
    const place = results[0];
    const name = getDisplayName(place);
    await loadWeather(place.latitude, place.longitude, name);
    searchInput.value = '';
  } catch (err) {
    setError(err.message || 'Search failed. Check your connection.');
  }
});

// Location handler
locationBtn.addEventListener('click', () => {
  if (!navigator.geolocation) {
    setError('Geolocation is not supported by your browser');
    return;
  }

  setLoading(true);
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;
      try {
        // Reverse geocode for city name (Nominatim - free, no API key)
        const res = await fetchWithTimeout(
          `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
          { headers: { 'Accept-Language': 'en', 'User-Agent': 'WeatherApp/1.0' } }
        );
        const data = await res.json();
        const locationName = data.address?.city || data.address?.town || data.address?.village || data.address?.county || 'Your location';
        await loadWeather(latitude, longitude, locationName);
      } catch (err) {
        await loadWeather(latitude, longitude, 'Your location');
      }
    },
    (err) => {
      setError(err.message === 'User denied Geolocation' 
        ? 'Location access denied' 
        : 'Unable to get your location');
    }
  );
});

// Retry handler
retryBtn.addEventListener('click', () => {
  if (lastSearch) {
    loadWeather(lastSearch.lat, lastSearch.lon, lastSearch.locationName);
  } else {
    loadWeather(28.6139, 77.209, 'Delhi, India');
  }
});

// Initial load - default to Delhi, India
loadWeather(28.6139, 77.2090, 'Delhi, India');
