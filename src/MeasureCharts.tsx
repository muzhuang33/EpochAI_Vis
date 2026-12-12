import * as d3 from "d3";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

export type CapabilityModel = {
  name: string;
  model: string;
  date: string;
  organization: string;
  access: string;
  eci: number | null;
  ciLow: number | null;
  ciHigh: number | null;
  flop: number | null;
  parameters: number | null;
};

export type DisclosureRow = {
  field: string;
  population: string;
  period: string;
  rate: number | null;
  numerator: number;
  denominator: number;
  partial?: boolean;
};

type Filters = {
  models: CapabilityModel[];
  organizations: string[];
  access: string;
  setAccess: (value: string) => void;
  organization: string;
  setOrganization: (value: string) => void;
  search: string;
  setSearch: (value: string) => void;
  onReset: () => void;
  selected: string | null;
  onSelect: (id: string) => void;
};

const orgPalette = ["#3f76b5", "#ca791f", "#5dca7a", "#a44379", "#6356a8", "#a14940", "#2ec4d6", "#c4a15a", "#cc526a", "#a3d66a", "#3aa0c4", "#d4894a", "#b48ad4", "#5eb8a8", "#c4a48a"];
const accessColor: Record<string, string> = { "Open weights": "#4286b5", "Closed weights": "#cf8052", Other: "#9caaa8" };
const frontierStroke = "#d1e7d6";
const fieldLabels: Record<string, string> = {
  math: "All mathematics",
  "math.CO": "Combinatorics",
  "math.NT": "Number theory",
  "math.NA": "Numerical analysis",
  "math.AG": "Algebraic geometry",
  "math.AP": "Analysis of PDEs",
  "math.PR": "Probability",
  "math.OC": "Optimization and control",
  "math.ST": "Statistics theory",
  "math.LO": "Logic",
  "math.CA": "Classical analysis",
  "math.DS": "Dynamical systems",
  "math.FA": "Functional analysis",
  "math.GT": "Geometric topology",
  "math.RA": "Rings and algebras",
  "math.GR": "Group theory",
  "math.DG": "Differential geometry",
  "math.CV": "Complex variables",
  "math.RT": "Representation theory",
};

function utcDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day || 1));
}

function monthSpan(start: string, end: string) {
  const months: string[] = [];
  let cursor = utcDate(start);
  const last = utcDate(end);
  while (cursor <= last) {
    months.push(d3.utcFormat("%Y-%m")(cursor));
    cursor = d3.utcMonth.offset(cursor, 1);
  }
  return months;
}

function matchesSearch(model: CapabilityModel, search: string) {
  if (!search) return true;
  return `${model.name} ${model.organization}`.toLowerCase().includes(search.toLowerCase());
}

function orgColor(organization: string, ranked: string[]) {
  if (!organization) return "#94A3B8";
  const index = ranked.indexOf(organization);
  return orgPalette[(index < 0 ? ranked.length : index) % orgPalette.length];
}

const exampleBaselines = [
  { name: "Llama 3-70B", note: "70B-class peers" },
  { name: "Phi-4", note: "Large gap across developers" },
  { name: "Qwen2.5-32B", note: "Equal recorded inputs" },
];

function signed(value: number) {
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
}

function sizeLabel(value: number | null) {
  if (value == null || value <= 0) return "Not recorded";
  return d3.format(".3~s")(value).replace("G", "B");
}

function Scientific({ value }: { value: number | null }) {
  if (value == null || value <= 0) return <>Not recorded</>;
  let exponent = Math.floor(Math.log10(value));
  let mantissa = value / 10 ** exponent;
  if (mantissa >= 9.995) {
    mantissa = 1;
    exponent += 1;
  }
  const body = Math.abs(mantissa - 1) < 0.005 ? "10" : `${mantissa.toFixed(2)} × 10`;
  return <>{body}<sup>{exponent}</sup></>;
}

function releaseLabel(iso: string) {
  return d3.utcFormat("%b %d, %Y")(utcDate(iso)).replace(" 0", " ");
}

function frontierSteps(models: CapabilityModel[], access: string) {
  let best = -Infinity;
  const steps: CapabilityModel[] = [];
  for (const model of models.filter((item) => item.access === access && item.eci != null).sort((a, b) => a.date.localeCompare(b.date))) {
    if (model.eci! > best) {
      best = model.eci!;
      steps.push(model);
    }
  }
  return steps;
}

function FilterBar({ filters, extra }: { filters: Filters; extra?: ReactNode }) {
  return (
    <div className="measure-controls">
      <label>
        Access
        <select value={filters.access} onChange={(event) => filters.setAccess(event.target.value)}>
          <option>All</option>
          <option>Open weights</option>
          <option>Closed weights</option>
          <option>Other</option>
        </select>
      </label>
      <label>
        Organization
        <select value={filters.organization} onChange={(event) => filters.setOrganization(event.target.value)}>
          <option>All</option>
          {filters.organizations.slice(0, 40).map((organization) => (
            <option key={organization}>{organization}</option>
          ))}
        </select>
      </label>
      <label>
        Highlight
        <input value={filters.search} placeholder="Name or lab" onChange={(event) => filters.setSearch(event.target.value)} />
      </label>
      {extra}
      <button onClick={filters.onReset}>Reset</button>
    </div>
  );
}

function Mark({ model, x, y, selected, dimmed }: { model: CapabilityModel; x: number; y: number; selected: boolean; dimmed: boolean }) {
  const color = selected ? "#F5B971" : undefined;
  const opacity = dimmed ? 0.16 : 1;
  if (model.access === "Closed weights") {
    return <rect x={x - 4.5} y={y - 4.5} width="9" height="9" fill={color} stroke="#ffffff" strokeWidth="1.1" opacity={opacity} />;
  }
  if (model.access === "Other") {
    return <path d={`M${x},${y - 6}L${x + 5.5},${y}L${x},${y + 6}L${x - 5.5},${y}Z`} fill={color} stroke="#ffffff" strokeWidth="1.1" opacity={opacity} />;
  }
  return <circle cx={x} cy={y} r="5" fill={color} stroke="#ffffff" strokeWidth="1.1" opacity={opacity} />;
}

type Tip = { x: number; y: number; text: string } | null;

function MeasureTip({ tip }: { tip: Tip }) {
  if (!tip) return null;
  const left = Math.min(Math.max(tip.x + 14, 8), window.innerWidth - 280);
  const top = Math.min(tip.y + 14, window.innerHeight - 160);
  return (
    <div className="measure-tip" style={{ left, top }} role="tooltip">
      {tip.text}
    </div>
  );
}

function DateNavigator({
  label,
  points,
  min,
  max,
  start,
  end,
  onChange,
}: {
  label: string;
  points: { date: string; value: number }[];
  min: string;
  max: string;
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const width = 960;
  const full = start === min && end === max;
  useEffect(() => {
    const node = ref.current;
    if (!node || min > max) return;
    const svg = d3.select(node);
    svg.selectAll("*").remove();
    const first = utcDate(min);
    const last = utcDate(max);
    const after = d3.utcDay.offset(last, 1);
    const x = d3.scaleUtc().domain([first, after]).range([16, width - 16]);
    svg.append("rect").attr("class", "date-navigator-track").attr("x", 16).attr("y", 8).attr("width", width - 32).attr("height", 34);
    const [low, high] = d3.extent(points, (point) => point.value);
    if (low != null && high != null) {
      const y = d3.scaleLinear().domain([low, high]).range([37, 13]);
      svg.append("g").selectAll("circle").data(points).join("circle").attr("class", "date-navigator-point").attr("cx", (point) => x(utcDate(point.date))).attr("cy", (point) => y(point.value)).attr("r", 2);
    }
    svg.append("g").attr("class", "axis date-navigator-axis").attr("transform", "translate(0,42)").call(d3.axisBottom(x).ticks(6).tickSizeOuter(0).tickFormat((date) => d3.utcFormat("%b %Y")(date as Date)));
    if (min === max) return;
    const brush = d3.brushX().handleSize(12).extent([[16, 8], [width - 16, 42]]).on("end", (event) => {
      if (!event.sourceEvent) return;
      const selection = event.selection as [number, number] | null;
      if (!selection) {
        change.current(min, max);
        return;
      }
      const [a, b] = selection.map((pixel) => d3.utcDay.round(x.invert(pixel)));
      const nextStart = a < last ? a : last;
      const nextEnd = b > nextStart ? d3.utcDay.offset(b, -1) : nextStart;
      change.current(d3.utcFormat("%Y-%m-%d")(nextStart), d3.utcFormat("%Y-%m-%d")(nextEnd));
    });
    svg.append("g").attr("class", "time-brush date-navigator-brush").call(brush).call(brush.move, [x(utcDate(start)), x(d3.utcDay.offset(utcDate(end), 1))]);
  }, [points, min, max, start, end]);
  return (
    <div className="measure-navigator" data-chart-keys="true">
      <div className="measure-navigator-head">
        <strong>{label}</strong>
        <span>{start === end ? start : `${start} – ${end}`}</span>
        <button type="button" disabled={full} onClick={() => onChange(min, max)}>Reset window</button>
      </div>
      <svg ref={ref} viewBox={`0 0 ${width} 68`} role="img" aria-label={label} />
    </div>
  );
}

export function CapabilityTime(props: Filters) {
  const [frontiersOnly, setFrontiersOnly] = useState(false);
  const [showCi, setShowCi] = useState(false);
  const [tip, setTip] = useState<Tip>(null);
  const dates = props.models.map((model) => model.date).filter(Boolean).sort();
  const [start, setStart] = useState(dates[0] ?? "2023-01-01");
  const [end, setEnd] = useState(dates.at(-1) ?? "2026-09-30");
  const bounds = [dates[0] ?? start, dates.at(-1) ?? end] as const;
  const navPoints = useMemo(() => props.models.filter((model) => model.eci != null).map((model) => ({ date: model.date, value: model.eci! })), [props.models]);
  const orgs = useMemo(() => {
    const counts = d3.rollups(props.models, (rows) => rows.length, (model) => model.organization || "Not recorded");
    return counts.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name);
  }, [props.models]);
  const open = frontierSteps(props.models, "Open weights");
  const closed = frontierSteps(props.models, "Closed weights");
  const inWindow = props.models.filter((model) => model.eci != null && model.date >= start && model.date <= end);
  const leaderIds = new Set([...open, ...closed].map((model) => model.model));
  const plotted = frontiersOnly ? inWindow.filter((model) => leaderIds.has(model.model)) : inWindow;
  const carried = (steps: CapabilityModel[]) => {
    const prior = [...steps].reverse().find((model) => model.date < start);
    const inside = steps.filter((model) => model.date >= start && model.date <= end);
    return prior ? [{ ...prior, date: start }, ...inside] : inside;
  };
  const width = 980;
  const height = 520;
  const chart = { left: 54, right: 16, top: 16, bottom: 36 };
  const frontierLines = [carried(open), carried(closed)];
  const yValues = [...plotted.map((model) => model.eci!), ...frontierLines.flat().map((model) => model.eci!)];
  const yExtent = d3.extent(yValues) as [number, number];
  const span = yExtent[0] === yExtent[1] ? 1 : (yExtent[1] ?? 1) - (yExtent[0] ?? 0);
  const x = d3.scaleTime().domain([new Date(start), new Date(end)]).range([chart.left, width - chart.right]);
  const y = d3.scaleLinear().domain([(yExtent[0] ?? 0) - span * 0.07, (yExtent[1] ?? 1) + span * 0.07]).range([height - chart.bottom, chart.top]);
  const line = d3.line<CapabilityModel>().x((model) => x(new Date(model.date))).y((model) => y(model.eci!)).curve(d3.curveStepAfter);
  function showFrontier(event: ReactPointerEvent<SVGPathElement>, steps: CapabilityModel[], access: string) {
    const svg = event.currentTarget.ownerSVGElement;
    const matrix = svg?.getScreenCTM()?.inverse();
    if (!svg || !matrix) return;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(matrix);
    const date = d3.utcFormat("%Y-%m-%d")(x.invert(local.x));
    const leader = [...steps].reverse().find((model) => model.date <= date);
    if (!leader) return;
    setTip({
      x: event.clientX,
      y: event.clientY,
      text: `${access} frontier\n${leader.name} · ${leader.organization || "Not recorded"}\nReleased ${leader.date} · ECI ${leader.eci?.toFixed(2)}${leader.date < start ? "\nActive at window start" : ""}`,
    });
  }
  return (
    <section className="measure-fit" onPointerLeave={() => setTip(null)}>
      <header className="measure-head">
        <div>
          <p className="eyebrow">02 / Capability · time</p>
          <h2>ECI by release date</h2>
        </div>
        <FilterBar
          filters={props}
          extra={
            <>
              <button className={frontiersOnly ? "active" : ""} onClick={() => setFrontiersOnly((value) => !value)}>
                Frontiers only
              </button>
              <button className={showCi ? "active" : ""} onClick={() => setShowCi((value) => !value)}>
                {showCi ? "Hide intervals" : "Intervals"}
              </button>
            </>
          }
        />
      </header>
      <div className="measure-chart">
        <div className="measure-legend">
          {orgs.slice(0, 8).map((organization) => (
            <span key={organization}>
              <i style={{ background: orgColor(organization, orgs) }} /> {organization || "Not recorded"}
            </span>
          ))}
          <span>Circle open · square closed · diamond other</span>
          <span>Solid open frontier · dashed closed frontier</span>
        </div>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="ECI over release date. Color is organization. Shape is access.">
          {y.ticks(5).map((tick) => (
            <g key={tick}>
              <line className="grid-line" x1={chart.left} x2={width - chart.right} y1={y(tick)} y2={y(tick)} />
              <text className="axis-label" x={chart.left - 8} y={y(tick) + 4} textAnchor="end">
                {tick}
              </text>
            </g>
          ))}
          {x.ticks(5).map((tick) => (
            <text key={tick.toISOString()} className="axis-label" x={x(tick)} y={height - 12} textAnchor="middle">
              {tick.getFullYear()}
            </text>
          ))}
          {frontierLines.map((steps, index) => (
            <g key={index}>
              <path d={line(steps) ?? undefined} fill="none" stroke={frontierStroke} strokeWidth="2" strokeDasharray={index ? "6 4" : undefined} />
              <path d={line(steps) ?? undefined} fill="none" stroke="transparent" strokeWidth="12" onPointerMove={(event) => showFrontier(event, steps, index ? "Closed weights" : "Open weights")} onPointerLeave={() => setTip(null)} />
            </g>
          ))}
          {(showCi ? plotted : plotted.filter((model) => model.model === props.selected)).map((model) => (
            <line key={`ci-${model.model}`} x1={x(new Date(model.date))} x2={x(new Date(model.date))} y1={y(model.ciLow ?? model.eci!)} y2={y(model.ciHigh ?? model.eci!)} stroke="#b7e4c7" opacity={showCi ? 0.55 : 0.9} />
          ))}
          {plotted.map((model) => {
            const px = x(new Date(model.date));
            const py = y(model.eci!);
            const dimmed = !matchesSearch(model, props.search);
            const selected = model.model === props.selected || model.name === props.selected;
            return (
              <g
                key={model.model}
                fill={orgColor(model.organization || "Not recorded", orgs)}
                onClick={() => props.onSelect(model.model)}
                onPointerEnter={(event) => setTip({ x: event.clientX, y: event.clientY, text: `${model.name}\nOrganization: ${model.organization || "Not recorded"}\nReleased ${model.date} · ${model.access}\nECI ${model.eci?.toFixed(2)}${leaderIds.has(model.model) ? "\nFrontier model" : ""}\nClick to select a model` })}
                onPointerLeave={() => setTip(null)}
              >
                <Mark model={model} x={px} y={py} selected={selected} dimmed={dimmed} />
                {selected && <circle cx={px} cy={py} r="9" fill="none" stroke="#F5B971" strokeWidth="1.6" />}
                <title>{`${model.name} · ${model.organization || "Not recorded"} · ${model.date} · ECI ${model.eci?.toFixed(2)}`}</title>
              </g>
            );
          })}
        </svg>
        <DateNavigator label="Release date · this chart only" points={navPoints} min={bounds[0]} max={bounds[1]} start={start < bounds[0] ? bounds[0] : start} end={end > bounds[1] ? bounds[1] : end} onChange={(nextStart, nextEnd) => { setStart(nextStart); setEnd(nextEnd); }} />
      </div>
      <MeasureTip tip={tip} />
    </section>
  );
}

function paramRadius(parameters: number | null, equal: boolean) {
  if (equal) return 5;
  if (parameters == null || parameters <= 0) return 5.5;
  if (parameters < 1e10) return 4.5;
  if (parameters < 1e11) return 6.5;
  if (parameters < 1e12) return 8.5;
  return 10.5;
}

export function CapabilityCompute(props: Filters) {
  const [flopLimit, setFlopLimit] = useState(1.25);
  const [paramLimit, setParamLimit] = useState(1.25);
  const [equalSize, setEqualSize] = useState(false);
  const [tip, setTip] = useState<Tip>(null);
  const dated = props.models.filter((model) => model.eci != null);
  const dates = dated.map((model) => model.date).sort();
  const [start, setStart] = useState(dates[0] ?? "2023-01-01");
  const [end, setEnd] = useState(dates.at(-1) ?? "2026-09-30");
  const bounds = [dates[0] ?? start, dates.at(-1) ?? end] as const;
  const navPoints = useMemo(() => props.models.filter((model) => model.flop != null && model.flop > 0).map((model) => ({ date: model.date, value: Math.log10(model.flop!) })), [props.models]);
  const comparable = dated.filter((model) => model.flop != null && model.flop > 0 && model.parameters != null && model.parameters > 0);
  const windowed = dated.filter((model) => model.date >= start && model.date <= end);
  const points = windowed.filter((model) => model.flop != null && model.flop > 0);
  const missing = windowed.length - points.length;
  const selected = comparable.find((model) => model.model === props.selected || model.name === props.selected) ?? comparable.find((model) => model.name === "Llama 3-70B") ?? points.find((model) => model.model === props.selected);
  const peers = selected?.flop && selected.parameters
    ? comparable
        .filter((model) => model.model !== selected.model)
        .map((model) => {
          const flopRatio = Math.max(model.flop!, selected.flop!) / Math.min(model.flop!, selected.flop!);
          const paramRatio = Math.max(model.parameters!, selected.parameters!) / Math.min(model.parameters!, selected.parameters!);
          return { model, distance: Math.hypot(Math.log(flopRatio), Math.log(paramRatio)), flopRatio, paramRatio, delta: model.eci! - selected.eci! };
        })
        .filter((item) => item.flopRatio <= flopLimit && item.paramRatio <= paramLimit)
        .sort((a, b) => a.distance - b.distance)
    : [];
  const width = 760;
  const height = 460;
  const chart = { left: 52, right: 16, top: 16, bottom: 36 };
  const flopExtent = d3.extent(points, (model) => model.flop!) as [number, number];
  const x = d3.scaleLog().domain(flopExtent[0] ? flopExtent : [1e20, 1e26]).range([chart.left, width - chart.right]);
  const eciExtent = d3.extent(points, (model) => model.eci!) as [number, number];
  const y = d3.scaleLinear().domain(eciExtent[0] != null ? eciExtent : [0, 100]).nice().range([height - chart.bottom, chart.top]);
  const shown = peers.slice(0, 6);
  const bound = Math.max(2, (d3.max(shown, (item) => Math.abs(item.delta)) ?? 0) * 1.2);
  const difference = d3.scaleLinear().domain([-bound, bound]).nice();
  const ticks = difference.ticks(5);
  const place = (value: number) => ((value - difference.domain()[0]) / (difference.domain()[1] - difference.domain()[0])) * 100;
  const matchedIds = new Set(peers.map((item) => item.model.model));
  return (
    <section className="measure-flow" onPointerLeave={() => setTip(null)}>
      <header className="measure-head">
        <div>
          <p className="eyebrow">02 / Capability · compute</p>
          <h2>Recorded compute and ECI</h2>
        </div>
        <FilterBar
          filters={props}
          extra={
            <>
              <button className={equalSize ? "active" : ""} onClick={() => setEqualSize((value) => !value)}>
                {equalSize ? "Size by parameters" : "Equal size"}
              </button>
            </>
          }
        />
      </header>
      <div className="measure-columns">
      <div className="measure-main">
      <div className="measure-chart">
        <p className="measure-note">{points.length} models with positive FLOP · {missing} missing FLOP in this window. Point size is a parameter bin, not an area scale.</p>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Training FLOP against ECI. Color is access. Size is a parameter bin.">
          {y.ticks(5).map((tick) => (
            <g key={tick}>
              <line className="grid-line" x1={chart.left} x2={width - chart.right} y1={y(tick)} y2={y(tick)} />
              <text className="axis-label" x={chart.left - 8} y={y(tick) + 4} textAnchor="end">{tick}</text>
            </g>
          ))}
          {x.ticks(5).map((tick) => (
            <text key={tick} className="axis-label" x={x(tick)} y={height - 12} textAnchor="middle">{d3.format("~s")(tick)}</text>
          ))}
          {selected?.flop && <rect x={x(selected.flop / flopLimit)} y={chart.top} width={Math.max(0, x(selected.flop * flopLimit) - x(selected.flop / flopLimit))} height={height - chart.top - chart.bottom} fill="#7dcea0" opacity="0.16" />}
          {points.map((model) => {
            const radius = paramRadius(model.parameters, equalSize);
            const active = model.model === selected?.model;
            const peer = peers.some((item) => item.model.model === model.model);
            const dimmed = !matchesSearch(model, props.search);
            const hollow = model.parameters == null || model.parameters <= 0;
            return (
              <circle
                key={model.model}
                cx={x(model.flop!)}
                cy={y(model.eci!)}
                r={active ? radius + 1.5 : radius}
                fill={hollow ? "none" : accessColor[model.access] ?? accessColor.Other}
                stroke={active ? "#F5B971" : peer ? "#e2e8f0" : hollow ? "#9caaa8" : "#0A0E14"}
                strokeDasharray={hollow ? "2 2" : undefined}
                opacity={dimmed ? 0.15 : active || peer ? 1 : 0.82}
                onClick={() => props.onSelect(model.model)}
                onPointerEnter={(event) => setTip({ x: event.clientX, y: event.clientY, text: `${model.name}\n${model.organization || "Not recorded"} · ${model.access}\n${d3.format("~s")(model.flop!)} FLOP · ECI ${model.eci?.toFixed(2)}\n${model.parameters ? `${d3.format("~s")(model.parameters)} parameters` : "Parameters not recorded"}\nClick to compare matches` })}
                onPointerLeave={() => setTip(null)}
              >
                <title>{`${model.name} · ${d3.format("~s")(model.flop!)} FLOP · ECI ${model.eci?.toFixed(2)}`}</title>
              </circle>
            );
          })}
        </svg>
        <DateNavigator label="Release date · this chart only" points={navPoints} min={bounds[0]} max={bounds[1]} start={start < bounds[0] ? bounds[0] : start} end={end > bounds[1] ? bounds[1] : end} onChange={(nextStart, nextEnd) => { setStart(nextStart); setEnd(nextEnd); }} />
      </div>
      </div>
      <aside className="measure-side-stack">
      <section className="measure-block">
        <div className="match-head">
          <div>
            <p className="eyebrow">ECI differences</p>
            <h3>Compared with a baseline of similar size</h3>
          </div>
          <div className="example-row" role="group" aria-label="Example baselines">
            {exampleBaselines.map((example) => {
              const model = props.models.find((item) => item.name === example.name);
              const active = selected?.name === example.name;
              return (
                <button key={example.name} type="button" className={active ? "example-card active" : "example-card"} disabled={!model} aria-pressed={active} onClick={() => model && props.onSelect(model.model)}>
                  <strong>{example.name}</strong>
                  <span>{example.note}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="match-controls">
          <label>
            Max. training FLOP ratio
            <select value={flopLimit} onChange={(event) => setFlopLimit(Number(event.target.value))}>
              <option value="1">1×</option>
              <option value="1.25">1.25×</option>
              <option value="1.5">1.5×</option>
              <option value="2">2×</option>
            </select>
          </label>
          <label>
            Max. parameter ratio
            <select value={paramLimit} onChange={(event) => setParamLimit(Number(event.target.value))}>
              <option value="1">1×</option>
              <option value="1.25">1.25×</option>
              <option value="1.5">1.5×</option>
              <option value="2">2×</option>
            </select>
          </label>
          <p>Each ratio uses the larger recorded value divided by the smaller one.</p>
          <span className="match-count">{peers.length} matches</span>
        </div>
        {selected ? (
          <div className="match-board" role="img" aria-label="ECI difference versus the selected baseline">
            <div className="match-scale" aria-hidden="true">
              <span className="match-scale-title">ECI difference vs. baseline (points)</span>
              <span />
              <span className="match-ticks">
                {ticks.map((tick) => (
                  <span key={tick} style={{ left: `${place(tick)}%` }}>{tick > 0 ? `+${tick}` : tick}</span>
                ))}
              </span>
              <span />
            </div>
            {[{ model: selected, delta: 0, flopRatio: 1, paramRatio: 1 }, ...shown].map((row) => {
              const baseline = row.model.model === selected.model && row.delta === 0;
              return (
                <button key={`${row.model.model}-${baseline ? "base" : "peer"}`} type="button" className={baseline ? "match-row baseline" : "match-row"} onClick={() => props.onSelect(row.model.model)}>
                  <span className="match-copy">
                    <strong>{row.model.name}</strong>
                    <em>{baseline ? "Baseline · " : ""}ECI {row.model.eci?.toFixed(2)}</em>
                    <span>{releaseLabel(row.model.date)} · {sizeLabel(row.model.parameters)} · <Scientific value={row.model.flop} /></span>
                  </span>
                  <span className="match-track" aria-hidden="true">
                    <span className="match-zero" style={{ left: `${place(0)}%` }} />
                    <span className="match-stem" style={{ left: `${place(Math.min(0, row.delta))}%`, width: `${Math.abs(place(row.delta) - place(0))}%` }} />
                    <span className={baseline ? "match-dot baseline" : "match-dot"} style={{ left: `${place(row.delta)}%` }} />
                  </span>
                  <b className={baseline ? "match-value baseline" : "match-value"}>{signed(row.delta)}</b>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="measure-note">Select a model with recorded parameters and training FLOP.</p>
        )}
      </section>
      <section className="measure-block">
        <div className="dist-head">
          <p className="eyebrow">Input distributions</p>
          <div className="dist-legend">
            <span><i className="dist-all" /> Models in the current filters</span>
            <span><i className="dist-matched" /> Matched models</span>
            <span><i className="dist-baseline" /> Baseline</span>
          </div>
        </div>
        <div className="dist-grid">
          <DistributionPlot title="Recorded parameters" axis="Parameters (log scale)" models={props.models} field="parameters" matched={matchedIds} marker={selected?.parameters ?? null} />
          <DistributionPlot title="Training FLOP" axis="Training FLOP (log scale)" models={props.models} field="flop" matched={matchedIds} marker={selected?.flop ?? null} />
        </div>
      </section>
      </aside>
      </div>
      <MeasureTip tip={tip} />
    </section>
  );
}

function DistributionPlot({
  title,
  axis,
  models,
  field,
  matched,
  marker,
}: {
  title: string;
  axis: string;
  models: CapabilityModel[];
  field: "parameters" | "flop";
  matched: Set<string>;
  marker: number | null;
}) {
  const step = 0.25;
  const placed = models.flatMap((model) => {
    const raw = field === "parameters" ? model.parameters : model.flop;
    if (raw == null || raw <= 0) return [];
    return [{ id: model.model, position: Math.log10(raw) }];
  });
  const indexes = placed.map((item) => Math.floor(item.position / step));
  const first = indexes.length ? Math.min(...indexes) : 0;
  const last = indexes.length ? Math.max(...indexes) : 0;
  const bins = Array.from({ length: Math.max(1, last - first + 1) }, (_, index) => {
    const binIndex = first + index;
    const members = placed.filter((item) => Math.floor(item.position / step) === binIndex);
    return { from: binIndex * step, to: (binIndex + 1) * step, count: members.length, matched: members.filter((item) => matched.has(item.id)).length };
  });
  const width = 460;
  const height = 176;
  const plot = { left: 48, right: 12, top: 22, bottom: 38 };
  const x = d3.scaleLinear().domain([first * step, (last + 1) * step]).range([plot.left, width - plot.right]);
  const max = d3.max(bins, (bin) => bin.count) ?? 1;
  const y = d3.scaleLinear().domain([0, max]).nice(3).range([height - plot.bottom, plot.top]);
  const markerX = marker != null && marker > 0 ? x(Math.log10(marker)) : null;
  const tickLabel = (position: number) => {
    if (Math.abs(position - Math.round(position)) > 0.05) return "";
    return field === "parameters" ? sizeLabel(10 ** position) : `10^${Math.round(position)}`;
  };
  return (
    <figure className="dist-plot">
      <header>
        <h3>{title}</h3>
        <span>{placed.length} of {models.length} models</span>
      </header>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} histogram`}>
        {y.ticks(3).filter(Number.isInteger).map((tick) => (
          <g key={tick}>
            <line className="grid-line" x1={plot.left} x2={width - plot.right} y1={y(tick)} y2={y(tick)} />
            <text className="axis-label" x={plot.left - 6} y={y(tick) + 3} textAnchor="end">{tick}</text>
          </g>
        ))}
        {bins.filter((bin) => bin.count > 0).map((bin) => (
          <g key={bin.from}>
            <rect x={x(bin.from) + 1} y={y(bin.count)} width={Math.max(1, x(bin.to) - x(bin.from) - 2)} height={y(0) - y(bin.count)} fill="#64748b" rx="1">
              <title>{`${tickLabel(bin.from) || sizeLabel(10 ** bin.from)} to ${tickLabel(bin.to) || sizeLabel(10 ** bin.to)}: ${bin.count} models, ${bin.matched} matched`}</title>
            </rect>
            {bin.matched > 0 && <rect x={x(bin.from) + 1} y={y(bin.matched)} width={Math.max(1, x(bin.to) - x(bin.from) - 2)} height={y(0) - y(bin.matched)} fill="#86efac" rx="1" />}
          </g>
        ))}
        {markerX != null && (
          <g>
            <line x1={markerX} x2={markerX} y1={plot.top - 4} y2={height - plot.bottom} stroke="#c4b5fd" strokeDasharray="3 3" />
            <text className="axis-label" x={markerX} y="12" textAnchor="middle" fill="#c4b5fd">{field === "parameters" ? sizeLabel(marker) : `${(marker! / 10 ** Math.floor(Math.log10(marker!))).toFixed(2)}×10^${Math.floor(Math.log10(marker!))}`}</text>
          </g>
        )}
        {x.ticks(6).map((tick) => (
          <text key={tick} className="axis-label" x={x(tick)} y={height - 14} textAnchor="middle">{tickLabel(tick)}</text>
        ))}
        <text className="axis-label" x={(plot.left + width - plot.right) / 2} y={height - 2} textAnchor="middle">{axis}</text>
        <text className="axis-label" transform={`rotate(-90 14 ${height / 2})`} x="14" y={height / 2} textAnchor="middle">Models per bin</text>
      </svg>
    </figure>
  );
}

export function DisclosureChart({ rows }: { rows: DisclosureRow[] }) {
  const [population, setPopulation] = useState("all");
  const [tip, setTip] = useState<Tip>(null);
  const [hoverPeriod, setHoverPeriod] = useState<string | null>(null);
  const brushRef = useRef<SVGGElement>(null);
  const history = useMemo(() => rows.filter((row) => row.population === population), [rows, population]);
  const allMonths = useMemo(() => {
    const found = Array.from(new Set(history.map((row) => row.period))).sort();
    return found.length ? monthSpan(found[0], found.at(-1)!) : [];
  }, [history]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  useEffect(() => {
    if (!allMonths.length) return;
    setStart(allMonths[0]);
    setEnd(allMonths.at(-1)!);
  }, [allMonths]);
  const months = allMonths.filter((month) => month >= start && month <= end);
  const fields = useMemo(() => Array.from(new Set(history.map((row) => row.field).filter((field) => field !== "math"))).sort((a, b) => (fieldLabels[a] ?? a).localeCompare(fieldLabels[b] ?? b)), [history]);
  const width = 980;
  const left = 168;
  const right = width - 58;
  const rowHeight = 15;
  const heatTop = 112;
  const heatBottom = heatTop + rowHeight * Math.max(fields.length, 1);
  const height = heatBottom + 78;
  const color = d3.scaleSequential((rate) => d3.interpolateLab("#1c3330", "#d9f99d")(rate)).domain([0, 100]);
  const lookup = new Map(history.map((row) => [`${row.field}-${row.period}`, row]));
  const x = d3.scaleBand().domain(months).range([left, right]);
  const center = (month: string) => (x(month) ?? 0) + x.bandwidth() / 2;
  const lineY = d3.scaleLinear().domain([0, 100]).range([78, 18]);
  const global = months.map((period) => lookup.get(`math-${period}`));
  const area = d3.area<DisclosureRow | undefined>().defined((row) => row?.rate != null).x((_, index) => center(months[index])).y0(lineY(0)).y1((row) => lineY(row?.rate ?? 0));
  const line = d3.line<DisclosureRow | undefined>().defined((row) => row?.rate != null).x((_, index) => center(months[index])).y((row) => lineY(row?.rate ?? 0));
  const overview = allMonths.length
    ? d3.scaleUtc().domain([utcDate(allMonths[0]), d3.utcMonth.offset(utcDate(allMonths.at(-1)!), 1)]).range([left, right])
    : null;
  const changeWindow = useRef<(start: string, end: string) => void>(() => undefined);
  changeWindow.current = (nextStart, nextEnd) => {
    setStart(nextStart);
    setEnd(nextEnd);
  };
  useEffect(() => {
    const node = brushRef.current;
    if (!node || !allMonths.length || !start || !end) return;
    const scale = d3.scaleUtc().domain([utcDate(allMonths[0]), d3.utcMonth.offset(utcDate(allMonths.at(-1)!), 1)]).range([left, right]);
    const brush = d3.brushX().handleSize(12).extent([[left, 0], [right, 24]]).on("end", (event) => {
      if (!event.sourceEvent) return;
      const selection = event.selection as [number, number] | null;
      if (!selection) {
        changeWindow.current(allMonths[0], allMonths.at(-1)!);
        return;
      }
      const from = d3.utcMonth.round(scale.invert(selection[0]));
      const to = d3.utcMonth.offset(d3.utcMonth.round(scale.invert(selection[1])), -1);
      const nextStart = d3.utcFormat("%Y-%m")(from < utcDate(allMonths[0]) ? utcDate(allMonths[0]) : from);
      const nextEnd = d3.utcFormat("%Y-%m")(to < utcDate(nextStart) ? utcDate(nextStart) : to);
      changeWindow.current(nextStart, nextEnd);
    });
    const group = d3.select(node);
    group.selectAll("*").remove();
    group.call(brush).call(brush.move, [scale(utcDate(start)), scale(d3.utcMonth.offset(utcDate(end), 1))]);
  }, [allMonths, end, start]);
  function inspect(event: ReactPointerEvent<SVGRectElement>, field: string) {
    const svg = event.currentTarget.ownerSVGElement;
    const matrix = svg?.getScreenCTM()?.inverse();
    if (!svg || !matrix || !months.length) return;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(matrix);
    const index = Math.min(months.length - 1, Math.max(0, Math.floor((local.x - left) / (x.step() || 1))));
    const period = months[index];
    const row = lookup.get(`${field}-${period}`);
    const who = population === "all" ? "All papers" : "Established-author subset";
    setHoverPeriod(period);
    setTip({
      x: event.clientX,
      y: event.clientY,
      text: `${fieldLabels[field] ?? field} · ${period}\n${who}\n${row?.rate == null ? "No disclosure observation for this month." : `Disclosed AI use: ${row.rate.toFixed(1)}%\n${Math.round(row.numerator)} / ${Math.round(row.denominator)} eligible papers${row.partial ? "\nPartial month" : ""}`}`,
    });
  }
  const lastGlobal = [...global].reverse().find((row) => row?.rate != null);
  return (
    <section className="measure-fit" onPointerLeave={() => { setTip(null); setHoverPeriod(null); }}>
      <header className="measure-head">
        <div>
          <p className="eyebrow">05 / Adoption · disclosure</p>
          <h2>Math papers that disclose AI use</h2>
        </div>
        <button onClick={() => setPopulation(population === "all" ? "panel" : "all")}>{population === "all" ? "Senior-author panel" : "All authors"}</button>
      </header>
      <div className="measure-chart">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Global mathematics AI disclosure trend and a heatmap of fields by month. Drag the time range below." data-chart-keys="true">
          <defs>
            <pattern id="disclosure-missing" patternUnits="userSpaceOnUse" width="5" height="5">
              <rect width="5" height="5" fill="#182130" />
              <path d="M0,5 L5,0" stroke="#64748b" strokeWidth="1" />
            </pattern>
          </defs>
          <text className="measure-ink" x="12" y="28">Global · all mathematics</text>
          <text className="measure-ink measure-ink-strong" x="12" y="52">{lastGlobal?.rate == null ? "—" : `${lastGlobal.rate.toFixed(1)}%`}</text>
          {[0, 100].map((tick) => (
            <g key={tick}>
              <line className="grid-line" x1={left} x2={right} y1={lineY(tick)} y2={lineY(tick)} />
              <text className="axis-label" x={right + 6} y={lineY(tick) + 4}>{tick}%</text>
            </g>
          ))}
          <path d={area(global) ?? undefined} fill="#7dcea0" opacity="0.18" />
          <path d={line(global) ?? undefined} fill="none" stroke="#bbf7d0" strokeWidth="2.4" />
          {hoverPeriod && lookup.get(`math-${hoverPeriod}`)?.rate != null && (
            <circle cx={center(hoverPeriod)} cy={lineY(lookup.get(`math-${hoverPeriod}`)!.rate!)} r="5" fill="#d9f99d" stroke="#0A0E14" />
          )}
          <text className="axis-label" x="12" y="108">Field</text>
          {d3.range(0, 40).map((step) => (
            <rect key={step} x={left + step * 3} y={98} width="3" height="8" fill={color(step * 2.5)} />
          ))}
          <text className="axis-label" x={left} y="94">0%</text>
          <text className="axis-label" x={left + 120} y="94" textAnchor="end">100%</text>
          <text className="axis-label" x={left + 128} y="106">Brighter = higher disclosure rate</text>
          {fields.map((field, index) => {
            const y0 = heatTop + index * rowHeight;
            return (
              <g key={field} transform={`translate(0 ${y0})`}>
                <text className="tiny-label" x="10" y="11">{fieldLabels[field] ?? field}</text>
                {months.map((period) => {
                  const item = lookup.get(`${field}-${period}`);
                  return <rect key={period} x={x(period)} y="0.5" width={Math.max(0, x.bandwidth())} height={rowHeight - 1} fill={item?.rate == null ? "url(#disclosure-missing)" : color(item.rate)} />;
                })}
                {hoverPeriod && <rect x={x(hoverPeriod)} y="0.5" width={Math.max(0, x.bandwidth())} height={rowHeight - 1} fill="none" stroke="#f8fafc" strokeWidth="1.4" />}
                <rect x={left} y="0" width={right - left} height={rowHeight} fill="transparent" onPointerMove={(event) => inspect(event, field)} onPointerLeave={() => { setTip(null); setHoverPeriod(null); }} />
              </g>
            );
          })}
          {months.filter((_, index) => index % Math.max(1, Math.ceil(months.length / 6)) === 0).map((period) => (
            <text key={period} className="axis-label" x={center(period)} y={heatBottom + 16} textAnchor="middle">{d3.utcFormat("%b %Y")(utcDate(period))}</text>
          ))}
          <text className="axis-label" x={left} y={heatBottom + 40}>Time range · drag handles or move selection</text>
          <rect x={left} y={heatBottom + 46} width={right - left} height="24" fill="#182130" />
          {overview && (
            <path
              fill="none"
              stroke="#86efac"
              strokeWidth="1.5"
              d={d3.line<string>().defined((month) => lookup.get(`math-${month}`)?.rate != null).x((month) => overview(utcDate(month))).y((month) => heatBottom + 66 - (lookup.get(`math-${month}`)?.rate ?? 0) * 0.16)(allMonths) ?? undefined}
            />
          )}
          <g ref={brushRef} className="time-brush research-brush" transform={`translate(0 ${heatBottom + 46})`} />
        </svg>
      </div>
      <MeasureTip tip={tip} />
    </section>
  );
}
