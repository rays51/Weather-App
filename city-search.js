/* =========================================================
   Weatherly - city search suggestions
   As you type a city name, a list of matching places appears
   under the search bar (name, state/region, country and flag).
   Pick one with a click/tap or the arrow keys + Enter, and the
   weather for that exact place loads - no country code needed.

   Suggestions come from Open-Meteo's free geocoding service
   (no key needed). If it's unavailable, OpenWeatherMap's
   geocoding is used instead, with your API key.
   Uses loadWeather(), apiKeyInput, cityInput, showError() and
   setApiPanelOpen() from script.js, so load this file after it.
   ========================================================= */

(function () {
  const input = document.getElementById("city");
  const form = document.getElementById("search-form");
  if (!input || !form) return;
  const field = input.closest(".search-field") || input.parentElement;

  const MIN_CHARS = 2;
  const MAX_RESULTS = 6;
  const DEBOUNCE_MS = 220;

  let results = [];
  let activeIndex = -1;
  let debounceTimer = null;
  let controller = null;
  let lastQuery = "";
  const cache = new Map();

  /* ---------- Build the dropdown ---------- */

  const list = document.createElement("ul");
  list.id = "city-suggestions";
  list.className = "suggestions";
  list.setAttribute("role", "listbox");
  list.hidden = true;
  field.appendChild(list);

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-expanded", "false");
  input.placeholder = "Search for a city";

  /* ---------- Helpers ---------- */

  function flag(countryCode) {
    if (!countryCode || countryCode.length !== 2) return "";
    const base = 0x1f1e6;
    const cc = countryCode.toUpperCase();
    return String.fromCodePoint(base + cc.charCodeAt(0) - 65, base + cc.charCodeAt(1) - 65);
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[c]);
  }

  // Bold the part of the name that matches what was typed
  function highlight(name, typed) {
    const i = name.toLowerCase().indexOf(typed.toLowerCase());
    if (!typed || i < 0) return escapeHtml(name);
    return (
      escapeHtml(name.slice(0, i)) +
      "<mark>" + escapeHtml(name.slice(i, i + typed.length)) + "</mark>" +
      escapeHtml(name.slice(i + typed.length))
    );
  }

  /* ---------- Fetch suggestions ---------- */

  async function fromOpenMeteo(name, signal) {
    const url =
      "https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=" +
      encodeURIComponent(name);
    const resp = await fetch(url, { signal });
    if (!resp.ok) throw new Error("geocoding failed");
    const data = await resp.json();
    return (data.results || []).map((r) => ({
      name: r.name,
      region: r.admin1 || "",
      country: r.country || r.country_code || "",
      countryCode: (r.country_code || "").toUpperCase(),
      lat: r.latitude,
      lon: r.longitude,
    }));
  }

  async function fromOpenWeather(name, signal) {
    const key = typeof apiKeyInput !== "undefined" && apiKeyInput ? apiKeyInput.value.trim() : "";
    if (!key) return [];
    const url =
      "https://api.openweathermap.org/geo/1.0/direct?limit=5&q=" +
      encodeURIComponent(name) + "&appid=" + encodeURIComponent(key);
    const resp = await fetch(url, { signal });
    if (!resp.ok) return [];
    const data = await resp.json();
    return (Array.isArray(data) ? data : []).map((r) => ({
      name: (r.local_names && r.local_names.en) || r.name,
      region: r.state || "",
      country: r.country || "",
      countryCode: (r.country || "").toUpperCase(),
      lat: r.lat,
      lon: r.lon,
    }));
  }

  // "Paris, US" or "Paris, Texas" narrows the list to that country/region
  function applyFilter(items, filterText) {
    if (!filterText) return items;
    const f = filterText.toLowerCase();
    const matched = items.filter(
      (r) =>
        r.countryCode.toLowerCase() === f ||
        r.country.toLowerCase().startsWith(f) ||
        r.region.toLowerCase().startsWith(f)
    );
    return matched.length ? matched : items;
  }

  // Drop near-duplicates (same name, region and country)
  function dedupe(items) {
    const seen = new Set();
    return items.filter((r) => {
      const k = `${r.name}|${r.region}|${r.countryCode}`.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  async function search(raw) {
    const [namePart, ...rest] = raw.split(",");
    const name = namePart.trim();
    const filterText = rest.join(",").trim();
    if (name.length < MIN_CHARS) {
      close();
      return;
    }

    lastQuery = raw;
    if (controller) controller.abort();
    controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const signal = controller ? controller.signal : undefined;

    let items = cache.get(name.toLowerCase());
    if (!items) {
      try {
        items = await fromOpenMeteo(name, signal);
        if (!items.length) items = await fromOpenWeather(name, signal);
      } catch (err) {
        if (err && err.name === "AbortError") return;
        try {
          items = await fromOpenWeather(name, signal);
        } catch (_) {
          items = [];
        }
      }
      cache.set(name.toLowerCase(), items);
    }

    if (raw !== lastQuery || input.value !== raw) return; // user kept typing
    results = dedupe(applyFilter(items, filterText)).slice(0, MAX_RESULTS);
    render(name);
  }

  /* ---------- Show / hide the list ---------- */

  function render(typed) {
    // Don't pop the list open if the user has already searched and moved on
    if (document.activeElement !== input) return;
    list.innerHTML = "";
    activeIndex = -1;

    if (!results.length) {
      const li = document.createElement("li");
      li.className = "suggestion-empty";
      li.textContent = `No places found for "${typed}"`;
      list.appendChild(li);
      open();
      return;
    }

    results.forEach((r, i) => {
      const li = document.createElement("li");
      li.className = "suggestion";
      li.id = `city-suggestion-${i}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", "false");
      const sub = [r.region, r.country].filter(Boolean).join(", ");
      li.innerHTML = `
        <span class="suggestion-flag" aria-hidden="true">${flag(r.countryCode) || "📍"}</span>
        <span class="suggestion-text">
          <span class="suggestion-name">${highlight(r.name, typed)}</span>
          <span class="suggestion-sub">${escapeHtml(sub)}</span>
        </span>`;
      // mousedown (not click) so the input doesn't lose focus and close the list first
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        choose(i);
      });
      li.addEventListener("mousemove", () => setActive(i));
      list.appendChild(li);
    });
    open();
  }

  function open() {
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  function close() {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    activeIndex = -1;
  }

  function setActive(i) {
    const items = list.querySelectorAll(".suggestion");
    items.forEach((el, n) => {
      el.classList.toggle("is-active", n === i);
      el.setAttribute("aria-selected", String(n === i));
    });
    activeIndex = i;
    if (items[i]) {
      input.setAttribute("aria-activedescendant", items[i].id);
      items[i].scrollIntoView({ block: "nearest" });
    }
  }

  function cancelPending() {
    clearTimeout(debounceTimer);
    if (controller) controller.abort();
    lastQuery = null;
    close();
  }

  /* ---------- Pick a place ---------- */

  function choose(i) {
    const r = results[i];
    if (!r) return;
    close();
    input.value = r.countryCode ? `${r.name}, ${r.countryCode}` : r.name;

    const key = typeof apiKeyInput !== "undefined" && apiKeyInput ? apiKeyInput.value.trim() : "";
    if (!key) {
      showError("Please add your free OpenWeatherMap API key in Settings first.");
      setApiPanelOpen(true);
      return;
    }
    lastQueryLabel = input.value;
    loadWeather(key, `lat=${encodeURIComponent(r.lat)}&lon=${encodeURIComponent(r.lon)}`, {
      city: r.name,
      country: r.countryCode,
      lat: r.lat,
      lon: r.lon,
      displayName: r.name,
    });
  }

  /* ---------- Events ---------- */

  input.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    const value = input.value;
    if (value.trim().length < MIN_CHARS) {
      close();
      return;
    }
    debounceTimer = setTimeout(() => search(value), DEBOUNCE_MS);
  });

  input.addEventListener("keydown", (e) => {
    const count = results.length;
    if (e.key === "ArrowDown" && !list.hidden && count) {
      e.preventDefault();
      setActive((activeIndex + 1) % count);
    } else if (e.key === "ArrowUp" && !list.hidden && count) {
      e.preventDefault();
      setActive((activeIndex - 1 + count) % count);
    } else if (e.key === "Escape") {
      close();
    }
  });

  // Pressing Enter / Search picks the highlighted suggestion, or the top one
  document.addEventListener(
    "submit",
    (e) => {
      if (e.target !== form) return;
      if (!list.hidden && results.length) {
        e.preventDefault();
        e.stopImmediatePropagation();
        choose(activeIndex >= 0 ? activeIndex : 0);
      } else {
        cancelPending(); // a normal search is starting, so drop any late suggestions
      }
    },
    true // capture phase: runs before script.js's own submit handler
  );

  input.addEventListener("focus", () => {
    if (results.length && input.value === lastQuery) open();
  });
  input.addEventListener("blur", () => setTimeout(close, 120));
})();