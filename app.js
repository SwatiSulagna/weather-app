/* ===========================================================
   Skyline — Weather App logic
   APIs used (both free, no key required):
   - Open-Meteo Geocoding: https://open-meteo.com/en/docs/geocoding-api
   - Open-Meteo Forecast:  https://open-meteo.com/en/docs
   =========================================================== */

const els = {
  loading: document.getElementById("loading"),
  loadingText: document.getElementById("loadingText"),
  result: document.getElementById("result"),
  error: document.getElementById("error"),
  errorText: document.getElementById("errorText"),
  retryBtn: document.getElementById("retryBtn"),
  place: document.getElementById("place"),
  datetime: document.getElementById("datetime"),
  heroIcon: document.getElementById("heroIcon"),
  temp: document.getElementById("temp"),
  condition: document.getElementById("condition"),
  feels: document.getElementById("feels"),
  humidity: document.getElementById("humidity"),
  wind: document.getElementById("wind"),
  uv: document.getElementById("uv"),
  precip: document.getElementById("precip"),
  hourly: document.getElementById("hourly"),
  sky: document.getElementById("sky"),
  stars: document.getElementById("stars"),
  arcBody: document.getElementById("arcBody"),
  arcPath: document.getElementById("arcPath"),
  searchForm: document.getElementById("searchForm"),
  cityInput: document.getElementById("cityInput"),
  suggestions: document.getElementById("suggestions"),
  locateBtn: document.getElementById("locateBtn"),
};

let lastQuery = null; // remembers how to retry: {type:'coords'|'city', value}

/* ---------------- View state helpers ---------------- */
function showLoading(text) {
  els.loadingText.textContent = text || "Finding your sky…";
  els.loading.classList.remove("hidden");
  els.result.classList.add("hidden");
  els.error.classList.add("hidden");
}
function showResult() {
  els.loading.classList.add("hidden");
  els.result.classList.remove("hidden");
  els.error.classList.add("hidden");
}
function showError(msg) {
  els.errorText.textContent = msg;
  els.loading.classList.add("hidden");
  els.result.classList.add("hidden");
  els.error.classList.remove("hidden");
}

/* ---------------- Geolocation ---------------- */
function useMyLocation() {
  if (!("geolocation" in navigator)) {
    showError("Your browser doesn't support location lookup. Try searching a city instead.");
    return;
  }
  showLoading("Finding your sky…");
  els.locateBtn.classList.add("active");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      lastQuery = { type: "coords", value: { lat: pos.coords.latitude, lon: pos.coords.longitude } };
      loadWeather(pos.coords.latitude, pos.coords.longitude, "Your location");
    },
    (err) => {
      els.locateBtn.classList.remove("active");
      if (err.code === err.PERMISSION_DENIED) {
        showError("Location access was denied. Search for a city above instead.");
      } else {
        showError("Couldn't get your location. Try searching a city instead.");
      }
    },
    { timeout: 10000 }
  );
}

/* ---------------- City search / geocoding ---------------- */
let searchDebounce = null;

els.cityInput.addEventListener("input", () => {
  clearTimeout(searchDebounce);
  const q = els.cityInput.value.trim();
  if (q.length < 2) {
    hideSuggestions();
    return;
  }
  searchDebounce = setTimeout(() => fetchSuggestions(q), 300);
});

async function fetchSuggestions(q) {
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`
    );
    const data = await res.json();
    renderSuggestions(data.results || []);
  } catch {
    hideSuggestions();
  }
}

function renderSuggestions(results) {
  if (!results.length) {
    hideSuggestions();
    return;
  }
  els.suggestions.innerHTML = "";
  results.forEach((r) => {
    const btn = document.createElement("button");
    btn.className = "suggestion";
    const region = [r.admin1, r.country].filter(Boolean).join(", ");
    btn.innerHTML = `${r.name}<small>${region}</small>`;
    btn.addEventListener("click", () => {
      hideSuggestions();
      els.cityInput.value = `${r.name}, ${r.country || ""}`.replace(/, $/, "");
      lastQuery = { type: "coords", value: { lat: r.latitude, lon: r.longitude } };
      loadWeather(r.latitude, r.longitude, `${r.name}${r.admin1 ? ", " + r.admin1 : ""}`);
    });
    els.suggestions.appendChild(btn);
  });
  els.suggestions.classList.remove("hidden");
}
function hideSuggestions() {
  els.suggestions.classList.add("hidden");
  els.suggestions.innerHTML = "";
}

els.searchForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = els.cityInput.value.trim();
  if (!q) return;
  hideSuggestions();
  showLoading(`Looking up ${q}…`);
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=en&format=json`
    );
    const data = await res.json();
    if (!data.results || !data.results.length) {
      showError(`Couldn't find "${q}". Try a different spelling or a nearby bigger city.`);
      return;
    }
    const r = data.results[0];
    lastQuery = { type: "coords", value: { lat: r.latitude, lon: r.longitude } };
    loadWeather(r.latitude, r.longitude, `${r.name}${r.admin1 ? ", " + r.admin1 : ""}`);
  } catch {
    showError("Network hiccup while searching. Check your connection and try again.");
  }
});

document.addEventListener("click", (e) => {
  if (!els.suggestions.contains(e.target) && e.target !== els.cityInput) {
    hideSuggestions();
  }
});

els.locateBtn.addEventListener("click", useMyLocation);
els.retryBtn.addEventListener("click", () => {
  if (!lastQuery) return useMyLocation();
  if (lastQuery.type === "coords") {
    loadWeather(lastQuery.value.lat, lastQuery.value.lon, lastQuery.label || "this location");
  }
});

/* ---------------- Weather fetch ---------------- */
async function loadWeather(lat, lon, label) {
  showLoading("Reading the sky…");
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day,precipitation_probability` +
      `&hourly=temperature_2m,weather_code,precipitation_probability,uv_index` +
      `&daily=uv_index_max` +
      `&timezone=auto&forecast_days=2`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("bad response");
    const data = await res.json();
    render(data, label);
  } catch (err) {
    showError("Couldn't load the weather right now. Check your connection and try again.");
  }
}

/* ---------------- Rendering ---------------- */
function render(data, label) {
  const cur = data.current;
  const isDay = cur.is_day === 1;
  const tz = data.timezone;

  els.place.textContent = label;
  const now = new Date(cur.time);
  els.datetime.textContent = now.toLocaleString(undefined, {
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
  });

  els.temp.textContent = Math.round(cur.temperature_2m);
  els.feels.textContent = Math.round(cur.apparent_temperature);
  els.humidity.textContent = `${Math.round(cur.relative_humidity_2m)}%`;
  els.wind.textContent = `${Math.round(cur.wind_speed_10m)} km/h`;
  els.precip.textContent = `${cur.precipitation_probability ?? 0}%`;

  const todayUv = data.daily?.uv_index_max?.[0];
  els.uv.textContent = todayUv != null ? Math.round(todayUv) : "--";

  const info = weatherCodeInfo(cur.weather_code, isDay);
  els.condition.textContent = info.label;
  els.heroIcon.innerHTML = info.svg;

  renderHourly(data.hourly, cur.time);
  applySky(isDay, info.mood, now, tz);
  showResult();
  els.locateBtn.classList.remove("active");
}

function renderHourly(hourly, currentTimeIso) {
  els.hourly.innerHTML = "";
  const startIdx = hourly.time.findIndex((t) => t >= currentTimeIso);
  const from = startIdx === -1 ? 0 : startIdx;
  const slice = Math.min(from + 12, hourly.time.length);

  for (let i = from; i < slice; i++) {
    const t = new Date(hourly.time[i]);
    const hourEl = document.createElement("div");
    hourEl.className = "hour";
    const hourLabel = i === from ? "Now" : t.toLocaleTimeString(undefined, { hour: "numeric" });
    const hInfo = weatherCodeInfo(hourly.weather_code[i], true);
    hourEl.innerHTML = `
      <span class="hour-time">${hourLabel}</span>
      <span class="hour-icon">${hInfo.svg}</span>
      <span class="hour-temp">${Math.round(hourly.temperature_2m[i])}°</span>
    `;
    els.hourly.appendChild(hourEl);
  }
}

/* ---------------- Dynamic sky ---------------- */
function applySky(isDay, mood, localNow, timezone) {
  // Determine a 0..1 "day progress" position using local hour for the arc.
  const hour = localNow.getHours() + localNow.getMinutes() / 60;

  let stops, starsVisible, arcColor;

  if (!isDay) {
    stops = ["#0f1729", "#1c2a45", "#2c3e5c"];
    starsVisible = true;
    arcColor = "#dbe4f5"; // moon
  } else if (hour < 8 || hour > 18) {
    // dawn / dusk band
    stops = ["#ff7e5f", "#f5a572", "#ffd9a0"];
    starsVisible = false;
    arcColor = "#fff2c9";
  } else if (mood === "overcast") {
    stops = ["#7c8a9e", "#a9b4c2", "#d8dde3"];
    starsVisible = false;
    arcColor = "#fff7d6";
  } else {
    stops = ["#4f93d4", "#7fbce8", "#cdeafb"];
    starsVisible = false;
    arcColor = "#fff7d6";
  }

  els.sky.style.setProperty("--sky-a", stops[0]);
  els.sky.style.setProperty("--sky-b", stops[1]);
  els.sky.style.setProperty("--sky-c", stops[2]);

  els.stars.classList.toggle("visible", starsVisible);
  if (starsVisible && !els.stars.dataset.built) {
    buildStars();
    els.stars.dataset.built = "1";
  }

  // Position the sun/moon along the arc based on hour-of-day (0-24 -> 0-1 across a 6am-6pm day arc, wrapping for night)
  positionArc(hour, isDay, arcColor);
}

function positionArc(hour, isDay, color) {
  // Map a 24h clock onto the arc path (0 at left/sunrise ~6am, 1 at right/sunset ~6pm; night wraps underneath conceptually)
  let progress;
  if (isDay) {
    progress = clamp((hour - 6) / 12, 0, 1);
  } else {
    // night: 6pm-6am mapped 0..1 for moon travel, reuse same arc visually
    const nightHour = hour >= 18 ? hour - 18 : hour + 6;
    progress = clamp(nightHour / 12, 0, 1);
  }
  const path = els.arcPath;
  const len = path.getTotalLength();
  const pt = path.getPointAtLength(progress * len);
  els.arcBody.setAttribute("cx", pt.x);
  els.arcBody.setAttribute("cy", pt.y);
  els.arcBody.style.fill = color;
}

function buildStars() {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < 60; i++) {
    const s = document.createElement("div");
    s.className = "star";
    s.style.left = `${Math.random() * 100}%`;
    s.style.top = `${Math.random() * 70}%`;
    s.style.animationDelay = `${Math.random() * 3}s`;
    frag.appendChild(s);
  }
  els.stars.appendChild(frag);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/* ---------------- Weather code -> label/icon/mood ----------------
   WMO codes used by Open-Meteo: https://open-meteo.com/en/docs */
function weatherCodeInfo(code, isDay) {
  const sun = iconSun();
  const moon = iconMoon();
  const cloud = iconCloud();
  const partly = isDay ? iconPartlyDay() : iconPartlyNight();
  const rain = iconRain();
  const storm = iconStorm();
  const snow = iconSnow();
  const fog = iconFog();

  const map = {
    0: { label: "Clear sky", svg: isDay ? sun : moon, mood: "clear" },
    1: { label: "Mostly clear", svg: isDay ? sun : moon, mood: "clear" },
    2: { label: "Partly cloudy", svg: partly, mood: "clear" },
    3: { label: "Overcast", svg: cloud, mood: "overcast" },
    45: { label: "Foggy", svg: fog, mood: "overcast" },
    48: { label: "Foggy, frosty", svg: fog, mood: "overcast" },
    51: { label: "Light drizzle", svg: rain, mood: "overcast" },
    53: { label: "Drizzle", svg: rain, mood: "overcast" },
    55: { label: "Heavy drizzle", svg: rain, mood: "overcast" },
    61: { label: "Light rain", svg: rain, mood: "overcast" },
    63: { label: "Rain", svg: rain, mood: "overcast" },
    65: { label: "Heavy rain", svg: rain, mood: "overcast" },
    71: { label: "Light snow", svg: snow, mood: "overcast" },
    73: { label: "Snow", svg: snow, mood: "overcast" },
    75: { label: "Heavy snow", svg: snow, mood: "overcast" },
    80: { label: "Rain showers", svg: rain, mood: "overcast" },
    81: { label: "Rain showers", svg: rain, mood: "overcast" },
    82: { label: "Violent showers", svg: rain, mood: "overcast" },
    95: { label: "Thunderstorm", svg: storm, mood: "overcast" },
    96: { label: "Thunderstorm, hail", svg: storm, mood: "overcast" },
    99: { label: "Thunderstorm, hail", svg: storm, mood: "overcast" },
  };
  return map[code] || { label: "Unsettled", svg: cloud, mood: "overcast" };
}

/* ---------------- Inline SVG icon set (single-color, currentColor) ---------------- */
function iconSun() {
  return `<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="14" fill="#FFD45C"/><g stroke="#FFD45C" stroke-width="3.5" stroke-linecap="round"><path d="M32 6v8M32 50v8M6 32h8M50 32h8M13.5 13.5l5.6 5.6M44.9 44.9l5.6 5.6M13.5 50.5l5.6-5.6M44.9 19.1l5.6-5.6"/></g></svg>`;
}
function iconMoon() {
  return `<svg viewBox="0 0 64 64" fill="none"><path d="M40 8a24 24 0 1 0 16 38A20 20 0 0 1 40 8Z" fill="#E6ECFA"/></svg>`;
}
function iconCloud() {
  return `<svg viewBox="0 0 64 64" fill="none"><path d="M20 42a12 12 0 1 1 2.4-23.8A14 14 0 0 1 48 24a10 10 0 0 1-2 18H20Z" fill="#DCE3EC"/></svg>`;
}
function iconPartlyDay() {
  return `<svg viewBox="0 0 64 64" fill="none"><circle cx="24" cy="24" r="10" fill="#FFD45C"/><path d="M24 36a10 10 0 1 1 1.8-19.8A11 11 0 0 1 46 22a8 8 0 0 1-1.6 14.6H24Z" fill="#DCE3EC" transform="translate(4,8)"/></svg>`;
}
function iconPartlyNight() {
  return `<svg viewBox="0 0 64 64" fill="none"><path d="M30 10a14 14 0 1 0 9 24A11.5 11.5 0 0 1 30 10Z" fill="#E6ECFA"/><path d="M24 44a10 10 0 1 1 1.8-19.8A11 11 0 0 1 46 30a8 8 0 0 1-1.6 14.6H24Z" fill="#C9D3E2" transform="translate(2,4)"/></svg>`;
}
function iconRain() {
  return `<svg viewBox="0 0 64 64" fill="none"><path d="M20 34a12 12 0 1 1 2.4-23.8A14 14 0 0 1 48 16a10 10 0 0 1-2 18H20Z" fill="#C9D3E2"/><g stroke="#7FB3E8" stroke-width="3" stroke-linecap="round"><path d="M22 46l-3 8M34 46l-3 8M46 46l-3 8"/></g></svg>`;
}
function iconStorm() {
  return `<svg viewBox="0 0 64 64" fill="none"><path d="M20 32a12 12 0 1 1 2.4-23.8A14 14 0 0 1 48 14a10 10 0 0 1-2 18H20Z" fill="#A9B4C2"/><path d="M34 36l-8 14h7l-4 10 12-16h-7l4-8Z" fill="#FFD45C"/></svg>`;
}
function iconSnow() {
  return `<svg viewBox="0 0 64 64" fill="none"><path d="M20 32a12 12 0 1 1 2.4-23.8A14 14 0 0 1 48 14a10 10 0 0 1-2 18H20Z" fill="#DCE3EC"/><g stroke="#BFD7F2" stroke-width="3" stroke-linecap="round"><path d="M22 46v8M22 47.5l-4 2.5M22 47.5l4 2.5M34 46v8M34 47.5l-4 2.5M34 47.5l4 2.5M46 46v8M46 47.5l-4 2.5M46 47.5l4 2.5"/></g></svg>`;
}
function iconFog() {
  return `<svg viewBox="0 0 64 64" fill="none"><g stroke="#C9D3E2" stroke-width="4" stroke-linecap="round"><path d="M12 24h40M8 32h48M14 40h36M10 48h44"/></g></svg>`;
}

/* ---------------- Boot ---------------- */
useMyLocation();
