import { useState, useEffect } from "react";
import "./WeatherBody.css";

const formatSnow = (inches) => (inches > 0 ? `${inches} in` : "None");

function WeatherBody({search}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!search) return;

    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(`/api/weather?q=${encodeURIComponent(search)}`,{
          signal: controller.signal,
        });
        const body = await response.json().catch(() => ({}));
        
        if (!response.ok || !body.current) {
          throw new Error(body.error || "Could not load weather data."); 
        }
        setData(body);
      } catch(err) {
        if(err.name === "AbortError") return;
        setData(null);
        setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [search]);

  if (!search) return <p className="weather-message">Search for a mountain town to see the forecast.</p>;
  if (loading) return <p className="weather-message">Loading…</p>;
  if (error) return <p className="weather-message">{error}</p>;
  if (!data) return null;

  const { city, current, forecast } = data;

  return (
    <section className="weather-current">
      <h2>{city}</h2>
      <img className="weather-icon" src={current.icon} alt={current.description} />
      <p className="current-temp">{current.temp}°F</p>
      <p className="current-desc">{current.description}</p>

      <div className="current-details">
        <p>Wind: {current.wind} mph</p>
        <p>Humidity: {current.humidity}%</p>
        <p>Est. snow today: {formatSnow(current.snowToday)}</p>
        <p>Est. snow, 5 days: {formatSnow(data.snowTotal)}</p>
      </div>

      <div className="forecast">
        {forecast.map((d) => (
          <div className={`forecast-card${d.powder ? " powder" : ""}`} key={d.date}>
            {d.powder && <span className="powder-badge">Powder day</span>}
            <h3>{d.day}</h3>
            <img className="weather-icon small" src={d.icon} alt={d.note} />
            <p className="card-temp">{d.high}°F / {d.low}°F</p>
            <p>{d.note}</p>
            <p className="card-snow">{d.snow > 0 ? `${d.snow} in snow` : "No snow"}</p>
            <p>{d.chance}% precip</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default WeatherBody;