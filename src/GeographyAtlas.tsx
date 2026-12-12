import * as d3 from "d3";
import { useEffect, useMemo, useRef, useState } from "react";

type Metric = { id: string; label: string; unit: string; op: "sum" | "max" };
type Row = { id: string; name: string; countries: string[]; date: string | null; values: Record<string, number | null>; organization?: string };
type Dataset = { id: string; label: string; kind: "events" | "snapshots"; metrics: Metric[]; records: Row[]; history?: Row[] };
type Mode = "annual" | "cumulative" | "current" | "history";
type CountryValue = { iso: string; value: number | null; known: number; missing: number };
type AtlasFeature = { type: "Feature"; properties: { iso: string; name: string; anchor: [number, number] }; geometry: d3.GeoGeometryObjects };

const accents: Record<string, string> = { models: "#38BDF8", capabilities: "#C4B5FD", centers: "#34D399" };

function formatValue(value: number | null | undefined, compact = false) {
  if (value == null || !Number.isFinite(value)) return "No data";
  if (Math.abs(value) >= 1e12) return value.toExponential(2);
  return new Intl.NumberFormat("en", { maximumFractionDigits: compact ? 1 : 2, notation: compact ? "compact" : "standard" }).format(value);
}

function periodsOf(dataset: Dataset, mode: Mode) {
  if (mode === "current") return [];
  const dates = (mode === "history" ? dataset.history ?? [] : dataset.records).map((row) => row.date).filter((date): date is string => !!date).sort();
  if (!dates.length) return [];
  if (mode === "history") return [...new Set(dates.map((date) => date.slice(0, 7)))];
  const start = Number(dates[0].slice(0, 4));
  const end = Number(dates.at(-1)!.slice(0, 4));
  return Array.from({ length: end - start + 1 }, (_, index) => String(start + index));
}

function preservePeriod(old: string, next: string[]) {
  if (!next.length) return "";
  if (!old) return next.at(-1)!;
  const within = next.filter((period) => period.startsWith(old));
  if (within.length) return within.at(-1)!;
  const prefix = old.slice(0, next[0].length);
  if (next.includes(prefix)) return prefix;
  if (prefix < next[0]) return next[0];
  if (prefix > next.at(-1)!) return next.at(-1)!;
  return [...next].reverse().find((period) => period <= prefix) ?? next[0];
}

function aggregate(dataset: Dataset, metric: Metric, mode: Mode, period: string) {
  let rows = dataset.records;
  if (mode === "annual") rows = rows.filter((row) => row.date?.slice(0, 4) === period);
  if (mode === "cumulative") rows = rows.filter((row) => row.date && row.date.slice(0, 4) <= period);
  if (mode === "history") {
    const latest = new Map<string, Row>();
    const observed = new Map<string, Row>();
    for (const row of [...(dataset.history ?? [])].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))) {
      if (row.date!.slice(0, 7) <= period) {
        observed.set(row.id, row);
        if (row.values[metric.id] != null) latest.set(row.id, row);
      }
    }
    rows = [...observed].map(([id, row]) => latest.get(id) ?? { ...row, values: { [metric.id]: null } });
  }
  const result = new Map<string, CountryValue>();
  for (const row of rows) {
    for (const iso of new Set(row.countries)) {
      const current = result.get(iso) ?? { iso, value: null, known: 0, missing: 0 };
      const value = row.values[metric.id];
      if (value != null && Number.isFinite(value)) {
        current.value = current.value == null ? value : metric.op === "max" ? Math.max(current.value, value) : current.value + value;
        current.known += 1;
      } else current.missing += 1;
      result.set(iso, current);
    }
  }
  return result;
}

function rankedValues(values: Map<string, CountryValue>) {
  return [...values.values()].filter((row) => row.value != null).sort((a, b) => b.value! - a.value!);
}

function periodStamp(period: string) {
  const [year, month = 1] = period.split("-").map(Number);
  return Date.UTC(year, month - 1, 1);
}

function distributionNoun(metric: Metric) {
  if (metric.id === "count") {
    if (metric.unit === "sites") return "data centers";
    if (metric.label === "Models with ECI records") return "ECI models";
    return "AI models";
  }
  const names: Record<string, string> = {
    notable: "notable models",
    compute: "training compute",
    parameters: "model size",
    score: "ECI scores",
    power: "reported power",
    h100: "compute capacity",
    capital: "capital cost",
  };
  return names[metric.id] ?? metric.label.toLowerCase();
}

function axisTicks(maximum: number, logarithmic: boolean, round: boolean) {
  if (maximum <= 0) return [0];
  const raw = [0];
  if (logarithmic && maximum > 10) {
    const exponent = Math.floor(Math.log10(maximum));
    const step = Math.max(1, Math.ceil(exponent / 5));
    for (let power = 0; power <= exponent; power += step) raw.push(10 ** power);
  } else raw.push(...d3.ticks(0, maximum, 4));
  const unique = [...new Set(raw.map((tick) => (round ? Math.round(tick) : tick)))].filter((tick) => tick <= maximum);
  const position = (tick: number) => 256 * (logarithmic ? Math.log1p(tick) / Math.log1p(maximum) : tick / maximum);
  return unique.filter((tick, index) => index === 0 || position(tick) - position(unique[index - 1]) >= 18);
}

function tickLabel(value: number) {
  if (value >= 1e6 && Math.abs(Math.log10(value) - Math.round(Math.log10(value))) < 1e-9) {
    const digits = "⁰¹²³⁴⁵⁶⁷⁸⁹";
    return `10${String(Math.round(Math.log10(value))).split("").map((digit) => digits[Number(digit)]).join("")}`;
  }
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function stackDots(rows: CountryValue[], xOf: (value: number) => number) {
  const placed: { iso: string; value: number; x: number; lane: number }[] = [];
  const sorted = rows.filter((row) => row.value != null).sort((a, b) => a.value! - b.value! || a.iso.localeCompare(b.iso));
  for (const row of sorted) {
    const x = xOf(row.value!);
    let lane = 0;
    while (placed.some((item) => Math.hypot(x - item.x, (lane - item.lane) * 10) < 10)) lane += 1;
    placed.push({ iso: row.iso, value: row.value!, x, lane });
  }
  return placed;
}

function SymbolLegend({
  maximum,
  color,
  columns,
  isIndex,
  unit,
  domain,
  scope,
}: {
  maximum: number;
  color: string;
  columns: boolean;
  isIndex: boolean;
  unit: string;
  domain: { min: number; max: number } | null;
  scope: "all" | "period";
}) {
  if (columns) {
    return (
      <div className="symbol-legend">
        <b>Equal-width columns · height ∝ value</b>
        {maximum > 0 && (
          <svg viewBox="0 0 248 88" role="img" aria-label="Linear column height references">
            {[0.25, 0.5, 1].map((share, index) => (
              <g key={share}>
                <rect x={38 + index * 81} y={66 - share * 60} width="9" height={share * 60} fill={color} />
                <text x={42 + index * 81} y="83" textAnchor="middle" fill="currentColor" fontSize="10">{formatValue(maximum * share, true)}</text>
              </g>
            ))}
          </svg>
        )}
        <span>Linear scale · 0 → {formatValue(maximum, true)} {unit}</span>
      </div>
    );
  }
  if (isIndex) {
    const ramp = domain
      ? `linear-gradient(90deg, ${Array.from({ length: 17 }, (_, index) => {
          const t = index / 16;
          return `${d3.interpolateLab("#513666", "#E6C7FF")(t)} ${t * 100}%`;
        }).join(",")})`
      : undefined;
    return (
      <div className="symbol-legend">
        <b>Equal-size dots · color shows ECI</b>
        {domain ? (
          <>
            <div className="eci-ramp" style={{ background: ramp }} />
            <div className="eci-legend-ticks">
              <span>{formatValue(domain.min)}</span>
              {domain.max > domain.min && <span>{formatValue((domain.min + domain.max) / 2)}</span>}
              <span>{formatValue(domain.max)}</span>
            </div>
            <span>ECI points · linear color scale</span>
            <small>{scope === "all" ? "All years and cohorts · fixed scale" : "This period · rescaled colors"}</small>
          </>
        ) : (
          <span>No ECI measurements in this range</span>
        )}
      </div>
    );
  }
  const round = unit === "models" || unit === "sites";
  const samples = [...new Set([0.0625, 0.25, 1].map((share) => (round ? Math.max(1, Math.round(maximum * share)) : maximum * share)))];
  return (
    <div className="symbol-legend">
      <b>Circle area ∝ value</b>
      {maximum > 0 ? (
        <svg viewBox="0 0 248 100" role="img" aria-label="Proportional area legend">
          {samples.map((value, index) => {
            const radius = 28 * Math.sqrt(value / maximum);
            return (
              <g key={value}>
                <circle cx={42 + index * 81} cy={80 - radius} r={radius} fill={color} fillOpacity="0.2" stroke={color} />
                <text x={42 + index * 81} y="96" textAnchor="middle" fill="currentColor" fontSize="10">{formatValue(value, true)}</text>
              </g>
            );
          })}
        </svg>
      ) : (
        <span>No positive values in this range</span>
      )}
      <small>{unit} · hollow ring = zero</small>
    </div>
  );
}

function LocationDistribution({
  ranked,
  metric,
  selected,
  features,
  incidences,
  onSelect,
}: {
  ranked: CountryValue[];
  metric: Metric;
  selected: string | null;
  features: AtlasFeature[];
  incidences: boolean;
  onSelect: (iso: string) => void;
}) {
  const nameOf = (iso: string) => features.find((feature) => feature.properties.iso === iso)?.properties.name ?? iso;
  const selectedValue = selected ? ranked.find((row) => row.iso === selected)?.value ?? null : null;
  const peak = ranked[0]?.value ?? 0;
  const positive = ranked.map((row) => row.value).filter((value): value is number => value != null && value > 0);
  const logarithmic = metric.id !== "score" && positive.length > 0 && peak / Math.min(...positive) > 100;
  const round = metric.unit === "models" || metric.unit === "sites";
  const ticks = axisTicks(peak, logarithmic, round);
  const project = (value: number) => (logarithmic ? Math.log1p(value) : value);
  const x = d3.scaleLinear().domain([0, project(peak) || 1]).range([16, 300]);
  const dots = stackDots(ranked, (value) => x(project(value)));
  const lanes = Math.max(0, ...dots.map((dot) => dot.lane));
  const plot = Math.max(76, 16 + lanes * 10);
  const height = plot + 34;
  const rank = selectedValue == null ? null : 1 + ranked.filter((row) => (row.value ?? 0) > selectedValue).length;
  const total = metric.op === "max" ? peak : ranked.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const share = metric.op === "sum" && total > 0 && selectedValue != null ? selectedValue / total : null;
  return (
    <section className="atlas-context" aria-label="Global context">
      {selectedValue != null && (
        <div className="atlas-context-stats">
          <div>
            <span>Rank among measured locations</span>
            <strong>#{rank}<small> / {ranked.length}</small></strong>
          </div>
          {share != null && (
            <div>
              <span>{incidences ? "Share of model–location links" : "Share of reported total"}</span>
              <strong>{new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 }).format(share)}</strong>
            </div>
          )}
        </div>
      )}
      {metric.op === "sum" && (
        <p>{incidences ? "A multi-location model contributes once to each location." : "Known values only. Missing measurements stay out of the total."}</p>
      )}
      <div className="atlas-context-head">
        <h4>Global distribution of {distributionNoun(metric)}</h4>
        <span>{ranked.length} countries / regions</span>
      </div>
      <svg className="atlas-dist" viewBox={`0 0 320 ${height}`} role="img" aria-label={`Distribution of ${ranked.length} measured locations. One dot per country or region.`}>
        {ticks.map((tick) => (
          <line key={tick} x1={x(project(tick))} x2={x(project(tick))} y1="8" y2={plot + 10} stroke="rgba(148,163,184,.35)" strokeDasharray="2 4" />
        ))}
        <line x1="16" x2="300" y1={plot + 10} y2={plot + 10} stroke="rgba(148,163,184,.45)" />
        {selectedValue != null && <line x1={x(project(selectedValue))} x2={x(project(selectedValue))} y1="10" y2={plot + 10} stroke="#F5B971" strokeDasharray="2 3" />}
        {dots.map((dot) => (
          <circle
            key={dot.iso}
            cx={dot.x}
            cy={plot - dot.lane * 10}
            r="3.5"
            fill={dot.iso === selected ? "#F5B971" : "#94A3B8"}
            stroke="#111722"
            strokeWidth="1"
            onClick={() => onSelect(dot.iso)}
          >
            <title>{`${nameOf(dot.iso)}: ${formatValue(dot.value)} ${metric.unit}`}</title>
          </circle>
        ))}
        {ticks.map((tick, index) => (
          <text key={tick} x={x(project(tick))} y={plot + 26} textAnchor={index === 0 ? "start" : x(project(tick)) > 280 ? "end" : "middle"} fill="#94A3B8" fontSize="10">{tickLabel(tick)}</text>
        ))}
      </svg>
      <p className="atlas-caption">{logarithmic ? "log(1 + value)" : "Linear scale"} · {metric.unit}. One dot per country or region. Dots stack so nearby values stay visible.</p>
    </section>
  );
}

function LocationTrend({
  history,
  selected,
  period,
  unit,
  isIndex,
  features,
}: {
  history: { date: string; peak: number; byCountry: Map<string, number | null> }[];
  selected: string | null;
  period: string;
  unit: string;
  isIndex: boolean;
  features: AtlasFeature[];
}) {
  // 没有时间序列时仍占住右侧副图的格子，避免左侧图例被拉满整行。
  if (history.length < 2) return <div className="atlas-lower-gap" aria-hidden="true" />;
  const ids = [...new Set(history.flatMap((frame) => [...frame.byCountry.keys()]))];
  const peak = Math.max(1, ...history.map((frame) => frame.peak));
  const positive = history.flatMap((frame) => [...frame.byCountry.values()]).filter((value): value is number => value != null && value > 0);
  const logarithmic = !isIndex && positive.length > 0 && peak / Math.min(...positive) > 100;
  const y = logarithmic ? d3.scaleLog().domain([1, peak + 1]).range([94, 12]) : d3.scaleLinear().domain([0, peak]).range([94, 12]);
  const x = d3.scaleUtc().domain([new Date(periodStamp(history[0].date)), new Date(periodStamp(history.at(-1)!.date))]).range([12, 268]);
  const line = d3.line<number | null>()
    .defined((value) => value != null)
    .x((_, index) => x(new Date(periodStamp(history[index].date))))
    .y((value) => y(logarithmic ? (value as number) + 1 : (value as number)));
  const marker = history.findIndex((frame) => frame.date === period);
  const selectedName = features.find((feature) => feature.properties.iso === selected)?.properties.name;
  return (
    <section className="atlas-context">
      <h4>Evolution in global context</h4>
      <p className="atlas-caption"><i className="trend-all" /> All locations {selectedName ? <><i className="trend-selected" /> {selectedName}</> : null}</p>
      <svg viewBox="0 0 280 114" role="img" aria-label="Country and region histories on one shared scale">
        <line x1="12" x2="268" y1="94" y2="94" stroke="rgba(148,163,184,.45)" />
        {ids.filter((iso) => iso !== selected).map((iso) => (
          <path key={iso} d={line(history.map((frame) => frame.byCountry.get(iso) ?? null)) ?? ""} fill="none" stroke="#64748B" strokeWidth="1" opacity="0.35" />
        ))}
        {selected && <path d={line(history.map((frame) => frame.byCountry.get(selected) ?? null)) ?? ""} fill="none" stroke="#F5B971" strokeWidth="2" />}
        {marker >= 0 && <line x1={x(new Date(periodStamp(history[marker].date)))} x2={x(new Date(periodStamp(history[marker].date)))} y1="10" y2="94" stroke="#38BDF8" strokeDasharray="2 3" />}
        <text x="12" y="109" fill="#94A3B8" fontSize="10">{history[0].date}</text>
        <text x="268" y="109" textAnchor="end" fill="#94A3B8" fontSize="10">{history.at(-1)!.date}</text>
      </svg>
      <p className="atlas-caption">Calendar spacing · {logarithmic ? "log(1 + value)" : "linear"} value axis · 0 to {formatValue(peak, true)} {unit}</p>
    </section>
  );
}

export function GeographyAtlas() {
  const host = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [features, setFeatures] = useState<AtlasFeature[]>([]);
  const [error, setError] = useState("");
  const [datasetId, setDatasetId] = useState("models");
  const [metricId, setMetricId] = useState("count");
  const [mode, setMode] = useState<Mode>("cumulative");
  const [period, setPeriod] = useState("2026");
  const [view, setView] = useState<"bubbles" | "columns">("bubbles");
  const [rangeScope, setRangeScope] = useState<"all" | "period">("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [size, setSize] = useState({ w: 800, h: 480 });
  const [transform, setTransform] = useState<d3.ZoomTransform>(d3.zoomIdentity);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch("./geography/datasets.json", { signal: controller.signal }).then((response) => response.json()),
      fetch("./geography/world.geojson", { signal: controller.signal }).then((response) => response.json()),
    ])
      .then(([data, geography]) => {
        setDatasets(data);
        setFeatures(geography.features);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setSize({ w: Math.max(1, entry.contentRect.width), h: Math.max(1, entry.contentRect.height) }));
    observer.observe(node);
    return () => observer.disconnect();
  }, [datasets.length]);

  const dataset = datasets.find((item) => item.id === datasetId) ?? datasets[0];
  const metric = dataset?.metrics.find((item) => item.id === metricId) ?? dataset?.metrics[0];
  const periods = useMemo(() => (dataset ? periodsOf(dataset, mode) : []), [dataset, mode]);
  const values = useMemo(() => (dataset && metric ? aggregate(dataset, metric, mode, period) : new Map<string, CountryValue>()), [dataset, metric, mode, period]);
  const ranked = useMemo(() => rankedValues(values), [values]);
  const periodMax = ranked[0]?.value ?? 0;
  const total = metric ? (metric.op === "max" ? periodMax || null : ranked.reduce((sum, row) => sum + (row.value ?? 0), 0)) : null;
  const history = useMemo(() => {
    if (!dataset || !metric) return [];
    return periods.map((date) => {
      const rows = rankedValues(aggregate(dataset, metric, mode, date));
      return { date, peak: rows[0]?.value ?? 0, byCountry: new Map(rows.map((row) => [row.iso, row.value])) };
    });
  }, [dataset, metric, mode, periods]);
  const maximum = rangeScope === "all" && history.length > 1 ? Math.max(...history.map((frame) => frame.peak), 0) : periodMax;
  const isIndex = metric?.id === "score";
  const eciDomain = useMemo(() => {
    if (!isIndex) return null;
    const scores = (rangeScope === "all" ? history.flatMap((frame) => [...frame.byCountry.values()]) : ranked.map((row) => row.value)).filter((value): value is number => value != null);
    if (!scores.length) return null;
    return { min: Math.min(...scores), max: Math.max(...scores) };
  }, [history, isIndex, rangeScope, ranked]);

  useEffect(() => {
    if (!playing || periods.length < 2) return;
    const timer = window.setInterval(() => {
      setPeriod((current) => {
        const index = periods.indexOf(current);
        if (index >= periods.length - 1) {
          setPlaying(false);
          return current;
        }
        return periods[index + 1];
      });
    }, 1100 / speed);
    return () => window.clearInterval(timer);
  }, [playing, periods, speed]);

  const overviewProjection = useMemo(() => d3.geoEqualEarth().fitExtent([[5, 5], [143, 77]], { type: "Sphere" }), []);
  const overviewLand = useMemo(() => {
    const overviewPath = d3.geoPath(overviewProjection);
    return features.map((feature) => overviewPath(feature) ?? "").join(" ");
  }, [features, overviewProjection]);
  const projection = useMemo(() => d3.geoEqualEarth().fitExtent([[12, 12], [size.w - 12, size.h - 12]], { type: "Sphere" }), [size]);
  const path = useMemo(() => d3.geoPath(projection), [projection]);
  const graticule = useMemo(() => path(d3.geoGraticule10()) ?? "", [path]);
  const shapes = useMemo(() => features.map((feature) => path(feature) ?? ""), [features, path]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const behavior = d3.zoom<SVGSVGElement, unknown>().scaleExtent([1, 8]).on("zoom", (event) => setTransform(event.transform));
    zoomRef.current = behavior;
    const selection = d3.select(svg);
    selection.call(behavior);
    selection.call(behavior.transform, d3.zoomIdentity);
    return () => {
      selection.on(".zoom", null);
    };
  }, [features.length]);

  const symbols = features
    .map((feature) => {
      const value = values.get(feature.properties.iso)?.value;
      const projected = projection(feature.properties.anchor);
      const point = projected ? transform.apply(projected) : null;
      const radius = value == null ? 0 : isIndex ? Math.max(6, Math.min(size.w, size.h) * 0.012) : value > 0 ? Math.min(size.w, size.h) * 0.055 * Math.sqrt(value / (maximum || 1)) : 0;
      return { feature, value, x: point?.[0] ?? 0, y: point?.[1] ?? 0, radius };
    })
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));

  const overviewRatio = overviewProjection.scale() / projection.scale();
  const mainOrigin = projection.translate();
  const miniOrigin = overviewProjection.translate();
  const visibleTopLeft = transform.invert([0, 0]);
  const overviewViewport = {
    x: miniOrigin[0] + (visibleTopLeft[0] - mainOrigin[0]) * overviewRatio,
    y: miniOrigin[1] + (visibleTopLeft[1] - mainOrigin[1]) * overviewRatio,
    width: (size.w / transform.k) * overviewRatio,
    height: (size.h / transform.k) * overviewRatio,
  };

  function returnToWorld() {
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!svg || !behavior) {
      setTransform(d3.zoomIdentity);
      return;
    }
    d3.select(svg).transition().duration(450).call(behavior.transform, d3.zoomIdentity);
  }

  function eciFill(value: number) {
    if (!eciDomain || eciDomain.max === eciDomain.min) return "#E6C7FF";
    const t = (value - eciDomain.min) / (eciDomain.max - eciDomain.min);
    return d3.interpolateLab("#513666", "#E6C7FF")(Math.max(0, Math.min(1, t)));
  }

  function switchDataset(next: Dataset) {
    const nextMode: Mode = next.kind === "events" ? "cumulative" : "current";
    setDatasetId(next.id);
    setMetricId(next.metrics[0].id);
    setMode(nextMode);
    setPeriod(preservePeriod(period, periodsOf(next, nextMode)));
    setPlaying(false);
    setSelected(null);
  }

  const accent = accents[dataset?.id ?? "models"] ?? "#38BDF8";
  const matches = search
    ? features.filter((feature) => `${feature.properties.name} ${feature.properties.iso}`.toLowerCase().includes(search.toLowerCase())).slice(0, 6)
    : [];
  const selectedFeature = features.find((feature) => feature.properties.iso === selected);
  const selectedValue = selected ? values.get(selected) : undefined;
  const previous = selected ? history[periods.indexOf(period) - 1] : undefined;
  const previousValue = selected && previous ? previous.byCountry.get(selected) ?? null : null;
  const change = selectedValue?.value != null && previousValue != null ? selectedValue.value - previousValue : null;
  const share = metric?.op === "sum" && total && selectedValue?.value != null ? selectedValue.value / total : null;
  const rank = selectedValue?.value == null ? null : 1 + ranked.filter((row) => (row.value ?? 0) > selectedValue.value!).length;
  const timeMin = periods[0] ? periodStamp(periods[0]) : 0;
  const timeMax = periods.at(-1) ? periodStamp(periods.at(-1)!) : 1;
  const examples = selected && dataset && metric
    ? (mode === "history" ? dataset.history ?? [] : dataset.records)
        .filter((row) => {
          if (!row.countries.includes(selected) || row.values[metric.id] == null) return false;
          if (mode === "annual") return row.date?.slice(0, 4) === period;
          if (mode === "cumulative") return !!row.date && row.date.slice(0, 4) <= period;
          if (mode === "history") return !!row.date && row.date.slice(0, 7) <= period;
          return true;
        })
        .sort((a, b) => (b.values[metric.id] ?? 0) - (a.values[metric.id] ?? 0))
        .slice(0, 4)
    : [];

  if (error) return <div className="atlas-fit atlas-status">Unable to open the atlas. {error}</div>;
  if (!dataset || !metric) return <div className="atlas-fit atlas-status">Opening the geographic atlas…</div>;

  return (
    <section className="atlas-fit" aria-label="Geographic atlas">
      <header className="atlas-toolbar">
        <div>
          <p className="eyebrow">03 / Geography</p>
          <h2>Where the records gather</h2>
        </div>
        <div className="atlas-controls">
          <div className="segmented" role="group" aria-label="Datasets">
            {datasets.map((item) => (
              <button key={item.id} className={item.id === dataset.id ? "active" : ""} onClick={() => switchDataset(item)}>
                {item.label}
              </button>
            ))}
          </div>
          <label>
            Metric
            <select
              aria-label="Metric"
              value={metric.id}
              onChange={(event) => {
                setMetricId(event.target.value);
                setPlaying(false);
              }}
            >
              {dataset.metrics.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Time
            <select
              aria-label="Time basis"
              value={mode}
              onChange={(event) => {
                const next = event.target.value as Mode;
                setMode(next);
                setPeriod(preservePeriod(period, periodsOf(dataset, next)));
                setPlaying(false);
              }}
            >
              {dataset.kind === "events" ? (
                <>
                  <option value="cumulative">Through selected year</option>
                  <option value="annual">Released in year</option>
                </>
              ) : (
                <>
                  <option value="current">Current snapshot</option>
                  <option value="history">Recorded history</option>
                </>
              )}
            </select>
          </label>
          <div className="segmented" role="group" aria-label="Symbol">
            <button className={view === "bubbles" ? "active" : ""} onClick={() => setView("bubbles")}>
              {isIndex ? "Equal dots" : "Bubbles"}
            </button>
            <button className={view === "columns" ? "active" : ""} onClick={() => setView("columns")}>
              Columns
            </button>
          </div>
          {periods.length > 1 && (
            <label>
              Scale
              <select aria-label="Scale range" value={rangeScope} onChange={(event) => setRangeScope(event.target.value as "all" | "period")}>
                <option value="all">All periods</option>
                <option value="period">This period</option>
              </select>
            </label>
          )}
        </div>
      </header>
      <div className="atlas-stage">
      <div className="atlas-map" ref={host}>
        <svg ref={svgRef} viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={`${dataset.label}, ${metric.label}. Equal Earth country anchors.`}>
          <rect width={size.w} height={size.h} fill="#0A0E14" />
          <g transform={transform.toString()}>
            <path d={graticule} fill="none" stroke="rgba(148,163,184,.16)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
            {features.map((feature, index) => (
              <path
                key={feature.properties.iso}
                d={shapes[index]}
                fill={selected === feature.properties.iso ? "#243044" : "#182130"}
                stroke={selected === feature.properties.iso ? "#F5B971" : "rgba(148,163,184,.28)"}
                strokeWidth={selected === feature.properties.iso ? 1.4 : 0.45}
                vectorEffect="non-scaling-stroke"
                onClick={() => setSelected(feature.properties.iso)}
              />
            ))}
          </g>
          {symbols.map(({ feature, value, x, y, radius }) => {
            if (value == null) return null;
            const active = feature.properties.iso === selected;
            const height = view === "columns" && value > 0 ? Math.max(4, (value / (maximum || 1)) * size.h * 0.34) : 0;
            return (
              <g key={feature.properties.iso} transform={`translate(${x} ${y})`}>
                {view === "columns" && value > 0 && (
                  <line y1={0} y2={-height} stroke={isIndex ? eciFill(value) : accent} strokeWidth={active ? 5 : 3} strokeLinecap="round" />
                )}
                {value === 0 && view === "bubbles" ? (
                  <circle r="3.5" fill="#0A0E14" stroke={accent} />
                ) : view === "bubbles" ? (
                  <circle r={radius} fill={isIndex ? eciFill(value) : accent} fillOpacity={active ? 0.9 : 0.55} stroke={active ? "#F5B971" : isIndex ? "#BD9DD5" : accent} strokeWidth={active ? 2 : 1} />
                ) : (
                  <circle r={active ? 4 : 2.4} fill={active ? "#F5B971" : accent} />
                )}
                {isIndex && active && view === "bubbles" && <circle r={radius + 5} fill="none" stroke="#F5B971" strokeWidth="1.6" />}
                <circle r={Math.max(8, radius)} fill="transparent" onClick={() => setSelected(feature.properties.iso)}>
                  <title>{`${feature.properties.name}: ${formatValue(value)} ${metric.unit}`}</title>
                </circle>
              </g>
            );
          })}
        </svg>
        {transform.k > 1.05 && (
          <button className="atlas-overview" onClick={returnToWorld} aria-label="Return to world view" title="Return to world view">
            <svg viewBox="0 0 148 82" aria-hidden="true">
              <path d={overviewLand} fill="#182130" stroke="rgba(148,163,184,.45)" strokeWidth="0.35" />
              <rect x={overviewViewport.x} y={overviewViewport.y} width={overviewViewport.width} height={overviewViewport.height} fill="rgba(56,189,248,.18)" stroke="#38BDF8" strokeWidth="1" />
            </svg>
            <span>World overview</span>
          </button>
        )}
        <p className="atlas-map-note">
          {isIndex && view === "bubbles" ? "Equal-size dots. Color is the ECI score, not area." : view === "columns" ? "Column height follows the value on the flat map." : "Circle area follows the value."} Country anchors, not facility coordinates. Missing stays missing.
        </p>
      </div>
      <footer className="atlas-time">
        <button
          disabled={periods.length < 2}
          onClick={() => {
            if (!playing && period === periods.at(-1)) setPeriod(periods[0]);
            setPlaying((value) => !value);
          }}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <label>
          {mode === "current" ? "Current snapshot" : period || "No dated observation"}
          <input
            aria-label="Timeline"
            type="range"
            min={timeMin}
            max={timeMax}
            step={1}
            value={period ? periodStamp(period) : timeMin}
            disabled={periods.length < 2}
            onChange={(event) => {
              const stamp = Number(event.target.value);
              const nearest = periods.reduce((best, item) => (Math.abs(periodStamp(item) - stamp) < Math.abs(periodStamp(best) - stamp) ? item : best), periods[0]);
              setPeriod(nearest);
              setPlaying(false);
            }}
          />
        </label>
        <select aria-label="Playback speed" value={speed} disabled={periods.length < 2} onChange={(event) => setSpeed(Number(event.target.value))}>
          <option value="1">1×</option>
          <option value="2">2×</option>
          <option value="4">4×</option>
        </select>
        <span>
          {periods[0] ?? "—"} – {periods.at(-1) ?? "—"}
        </span>
      </footer>
      <div className="atlas-lower">
        <SymbolLegend maximum={maximum} color={isIndex ? "#E6C7FF" : accent} columns={view === "columns"} isIndex={isIndex && view === "bubbles"} unit={metric.unit} domain={eciDomain} scope={rangeScope} />
        <LocationTrend history={history} selected={selected} period={period} unit={metric.unit} isIndex={isIndex} features={features} />
      </div>
      </div>

      <aside className="atlas-side">
        <div className="atlas-total">
          <span>{metric.op === "max" ? "Highest observed" : "Mapped total"}</span>
          <strong>{formatValue(total, true)}</strong>
          <small>
            {metric.unit} · {ranked.length} countries / regions
          </small>
        </div>
        <label className="atlas-search">
          Find a place
          <input aria-label="Search countries or regions" value={search} placeholder="Name or ISO" onChange={(event) => setSearch(event.target.value)} />
        </label>
        {search && (
          <div className="atlas-search-results">
            {matches.map((feature) => (
              <button
                key={feature.properties.iso}
                onClick={() => {
                  setSelected(feature.properties.iso);
                  setSearch("");
                }}
              >
                <span>{feature.properties.name}</span>
                <b>{formatValue(values.get(feature.properties.iso)?.value, true)}</b>
              </button>
            ))}
            {!matches.length && <p>No match.</p>}
          </div>
        )}
        {selectedFeature && selectedValue && (
          <div className="atlas-spotlight">
            <div className="atlas-spotlight-head">
              <h3>{selectedFeature.properties.name}</h3>
              <button aria-label="Clear selection" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
            <p className="atlas-spotlight-value">
              {formatValue(selectedValue.value)} <small>{metric.unit}</small>
            </p>
            <p>
              {rank == null ? "Not measured in this selection." : `Rank ${rank} of ${ranked.length}`}
              {share != null ? ` · ${new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 }).format(share)} of the additive total` : ""}
            </p>
            {change != null && previous && (
              <p>
                {change > 0 ? "+" : ""}
                {formatValue(change, true)} vs {previous.date}
              </p>
            )}
            <p>
              {selectedValue.known} known · {selectedValue.missing} missing
            </p>
          </div>
        )}
        <LocationDistribution ranked={ranked} metric={metric} selected={selected} features={features} incidences={dataset.id === "models" || dataset.id === "capabilities"} onSelect={setSelected} />
        <div className="atlas-ranks" aria-label="Leading countries">
          <h4>Leading locations</h4>
          {ranked.slice(0, 8).map((row, index) => (
            <button key={row.iso} className={row.iso === selected ? "active" : ""} onClick={() => setSelected(row.iso)}>
              <span>
                {String(index + 1).padStart(2, "0")} {features.find((feature) => feature.properties.iso === row.iso)?.properties.name ?? row.iso}
              </span>
              <i>
                <b style={{ width: `${periodMax ? ((row.value ?? 0) / periodMax) * 100 : 0}%`, background: accent }} />
              </i>
              <em>{formatValue(row.value, true)}</em>
            </button>
          ))}
          {!ranked.length && <p>No observations in this period.</p>}
        </div>
        {ranked.length > 8 && (
          <details className="atlas-more">
            <summary>All {ranked.length} measured countries / regions</summary>
            {ranked.map((row) => (
              <button key={row.iso} className={row.iso === selected ? "active" : ""} onClick={() => setSelected(row.iso)}>
                <span>{features.find((feature) => feature.properties.iso === row.iso)?.properties.name ?? row.iso}</span>
                <b>{formatValue(row.value, true)}</b>
              </button>
            ))}
          </details>
        )}
        {examples.length > 0 && (
          <details className="atlas-more">
            <summary>Source examples ({examples.length})</summary>
            {examples.map((row) => (
              <div key={row.id}>
                <b>{row.name}</b>
                <span>{formatValue(row.values[metric.id], true)} {metric.unit}{row.date ? ` · ${row.date}` : ""}</span>
              </div>
            ))}
          </details>
        )}
      </aside>
    </section>
  );
}
