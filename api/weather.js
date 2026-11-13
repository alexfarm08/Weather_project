const BASE = "https://api.openweathermap.org";


const SNOW_TO_LIQUID = 10; 
                           
const POWDER_INCHES = 6;   
const MM_PER_INCH = 25.4;

const iconUrl = (code) => `https://openweathermap.org/img/wn/${code}@2x.png`;
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);


const sumSnowMm = (items) =>
  items.reduce((sum, i) => sum + (i.snow?.["3h"] ?? 0), 0);


const toSnowInches = (mm) =>
  Math.round(((mm * SNOW_TO_LIQUID) / MM_PER_INCH) * 10) / 10;

export default async function handler(req, res) {
  const key = process.env.OPENWEATHER_API_KEY;
  const q = String(req.query.q || "").trim();

  if (!key) return res.status(500).json({ error: "Server is missing its API key." });
  if (!q) return res.status(400).json({ error: "Please enter a place to search." });

  try {
    const geoRes = await fetch(
      `${BASE}/geo/1.0/direct?q=${encodeURIComponent(q)}&limit=1&appid=${key}`
    );
    if (!geoRes.ok) return res.status(502).json({ error: "Weather service error." });
    const places = await geoRes.json();
    if (places.length === 0) {
      return res.status(404).json({ error: `No place found for "${q}".` });
    }
    const { lat, lon, name, state, country } = places[0];

    
    const [currentRes, forecastRes] = await Promise.all([
      fetch(`${BASE}/data/2.5/weather?lat=${lat}&lon=${lon}&units=imperial&appid=${key}`),
      fetch(`${BASE}/data/2.5/forecast?lat=${lat}&lon=${lon}&units=imperial&appid=${key}`),
    ]);
    if (!currentRes.ok || !forecastRes.ok) {
      return res.status(502).json({ error: "Weather service error." });
    }
    const current = await currentRes.json();
    const forecast = await forecastRes.json();

    
    const tz = forecast.city.timezone; 
    const localParts = (dt) => {
      const d = new Date((dt + tz) * 1000);
      return { date: d.toISOString().slice(0, 10), hour: d.getUTCHours() };
    };

    const today = localParts(current.dt).date;
    const todayItems = [];   
    const byDay = {};

    for (const item of forecast.list) {
      const { date, hour } = localParts(item.dt);
      if (date === today) {
        todayItems.push(item);
        continue;
      }
      if (!byDay[date]) byDay[date] = [];
      byDay[date].push({ ...item, hour });
    }

    const days = Object.entries(byDay).slice(0, 5);

    const daily = days.map(([date, items]) => {
      const midday = items.reduce((best, i) =>
        Math.abs(i.hour - 12) < Math.abs(best.hour - 12) ? i : best
      );
      const snow = toSnowInches(sumSnowMm(items));                      
      const chance = Math.round(Math.max(...items.map((i) => i.pop ?? 0)) * 100); 

      return {
        date,
        day: new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
          weekday: "short",
          timeZone: "UTC",
        }),
        icon: iconUrl(midday.weather[0].icon),
        high: Math.round(Math.max(...items.map((i) => i.main.temp_max))),
        low: Math.round(Math.min(...items.map((i) => i.main.temp_min))),
        note: capitalize(midday.weather[0].description),
        snow,                          
        chance,                        
        powder: snow >= POWDER_INCHES, 
      };
    });

    
    const totalMm =
      sumSnowMm(todayItems) +
      days.reduce((sum, [, items]) => sum + sumSnowMm(items), 0);

   
    res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate");

    return res.status(200).json({
      city: [name, state, country].filter(Boolean).join(", "),
      current: {
        icon: iconUrl(current.weather[0].icon),
        temp: Math.round(current.main.temp),
        description: capitalize(current.weather[0].description),
        wind: Math.round(current.wind.speed),
        humidity: current.main.humidity,
        snowToday: toSnowInches(sumSnowMm(todayItems)), 
      },
      snowTotal: toSnowInches(totalMm), 
      forecast: daily,
    });
  } catch {
    return res.status(500).json({ error: "Could not load weather data." });
  }
}