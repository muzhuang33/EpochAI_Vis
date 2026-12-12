import * as d3 from "d3";
import { useMemo, useRef, useState, type MouseEvent, type KeyboardEvent } from "react";

type LabCompute = { lab: string; year: number; p5: number; median: number; p95: number };
type HiringRow = { date: string; lab: string; category: string; openPostings: number };

type TipRow = { label: string; value: string; hot?: boolean; swatch?: string };
type Tip = { left: number; top: number; title: string; kicker: string; rows: TipRow[] };

// 每个实验室一个色相；同一色相里，越晚的年份越亮
const labShade: Record<string, Record<number, string>> = {
  OpenAI: { 2023: "#398CB1", 2024: "#54BBE8", 2025: "#93DBFB" },
  "Google DeepMind": { 2023: "#AD7A3D", 2024: "#E3A459", 2025: "#F8CB96" },
  Anthropic: { 2023: "#5238B2", 2024: "#7253E9", 2025: "#A892FC" },
  "Meta Superintelligence Labs": { 2023: "#4C9F81", 2024: "#6BD1AC", 2025: "#A3EBD1" },
  SpaceXAI: { 2023: "#B2384A", 2024: "#E95369", 2025: "#FC92A1" },
};

function shade(lab: string, year: number) {
  return labShade[lab]?.[year] ?? "#94A3B8";
}

const hiringColors: Record<string, string> = {
  Research: "#60A5FA",
  Compute: "#34D399",
  Product: "#A78BFA",
  "Go-to-market": "#FBBF24",
  Corporate: "#94A3B8",
};

const categories = ["Research", "Compute", "Product", "Go-to-market", "Corporate"];
const hiringLabs = ["OpenAI", "Anthropic"];
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const countFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const shareFormat = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const dayFormat = d3.timeFormat("%b %-d, %Y");

function parseDay(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function dayKey(date: Date) {
  return d3.timeFormat("%Y-%m-%d")(date);
}

function placeTip(clientX: number, clientY: number, panel: HTMLElement, width = 230, height = 168): { left: number; top: number } {
  const box = panel.getBoundingClientRect();
  let left = clientX - box.left + 14;
  let top = clientY - box.top + 14;
  if (left + width > box.width) left = clientX - box.left - width - 8;
  const legend = panel.querySelector(".legend-row");
  const limit = legend ? legend.getBoundingClientRect().top - box.top - 8 : box.height - 8;
  if (top + height > limit) top = limit - height;
  return { left: Math.max(8, left), top: Math.max(8, top) };
}

function ChartTip({ tip }: { tip: Tip | null }) {
  if (!tip) return null;
  return (
    <div className="chart-tip" style={{ left: tip.left, top: tip.top }} role="tooltip">
      <strong>{tip.title}</strong>
      <p>{tip.kicker}</p>
      <dl>
        {tip.rows.map((row) => (
          <div key={row.label} className={row.hot ? "hot" : undefined}>
            <dt>
              {row.swatch && <i style={{ background: row.swatch }} />}
              {row.label}
            </dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function LabIntervals({ rows }: { rows: LabCompute[] }) {
  const panel = useRef<HTMLDivElement>(null);
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);
  const [yearFocus, setYearFocus] = useState<number | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const width = 980;
  const height = 580;
  const years = Array.from(new Set(rows.map((row) => row.year))).sort();
  const labs = Array.from(new Set(rows.map((row) => row.lab))).sort((a, b) => {
    const left = rows.find((row) => row.lab === a && row.year === 2025)?.median ?? 0;
    const right = rows.find((row) => row.lab === b && row.year === 2025)?.median ?? 0;
    return right - left;
  });
  const x = d3
    .scaleLog()
    .domain([(d3.min(rows, (row) => row.p5) || 1) / 1.2, (d3.max(rows, (row) => row.p95) || 10) * 1.12])
    .range([228, width - 36]);
  const ticks = [1e5, 2e5, 5e5, 1e6, 2e6].filter((tick) => tick >= x.domain()[0] && tick <= x.domain()[1]);
  const y = d3.scaleBand().domain(labs).range([36, height - 46]).padding(0.28);
  const activeKey = hoverKey ?? pinnedKey;

  function rowOpacity(row: LabCompute) {
    const key = `${row.lab}|${row.year}`;
    if (yearFocus != null && row.year !== yearFocus && key !== activeKey) return 0.16;
    if (!activeKey) return 1;
    return row.lab === activeKey.split("|")[0] ? 1 : 0.16;
  }

  function showTip(clientX: number, clientY: number, row: LabCompute) {
    const host = panel.current;
    if (!host) return;
    const prior = rows
      .filter((item) => item.lab === row.lab && item.year < row.year)
      .sort((a, b) => b.year - a.year)[0];
    const change = prior ? row.median / prior.median : null;
    const spot = placeTip(clientX, clientY, host, 240, 150);
    setHoverKey(`${row.lab}|${row.year}`);
    setTip({
      ...spot,
      title: row.lab,
      kicker: `${row.year} estimate · H100-equivalents`,
      rows: [
        { label: "P5", value: compact.format(row.p5) },
        { label: "Median", value: compact.format(row.median), hot: true },
        { label: "P95", value: compact.format(row.p95) },
        { label: "P95 / P5", value: `${(row.p95 / row.p5).toFixed(1)}×` },
        ...(change ? [{ label: `vs ${prior.year}`, value: `${change.toFixed(1)}× median` }] : []),
      ],
    });
  }

  function clearHover() {
    setHoverKey(null);
    setTip(null);
  }

  const detailYear = yearFocus ?? years[years.length - 1];
  const detail = labs
    .map((lab) => rows.find((row) => row.lab === lab && row.year === detailYear))
    .filter((row): row is LabCompute => !!row)
    .sort((a, b) => b.median - a.median);
  const widthMax = Math.max(1, ...detail.map((row) => row.p95 / row.p5));
  const growth = detail.map((row) => {
    const prior = rows.filter((item) => item.lab === row.lab && item.year < row.year).sort((a, b) => b.year - a.year)[0];
    return { row, prior, multiple: prior ? row.median / prior.median : null };
  });
  const growthMax = Math.max(1, ...growth.map((item) => item.multiple ?? 0));
  const crossed = detail.filter((row) => detail.some((other) => other.lab !== row.lab && other.median >= row.p5 && other.median <= row.p95)).length;

  const widthItems = detail
    .map((row) => ({ lab: row.lab, key: `${row.lab}|${row.year}`, value: row.p95 / row.p5, color: shade(row.lab, row.year) }))
    .sort((a, b) => b.value - a.value);
  const growthItems = growth
    .map(({ row, multiple }) => ({ lab: row.lab, key: `${row.lab}|${row.year}`, value: multiple, color: shade(row.lab, row.year) }))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));

  return (
    <div className="infra-fit" onMouseLeave={clearHover}>
    <div className="visual-panel" ref={panel}>
      <div className="panel-toolbar">
        <span>Hover an interval for the percentile detail. Click to pin it.</span>
        {(pinnedKey || yearFocus != null) && (
          <button
            onClick={() => {
              setPinnedKey(null);
              setYearFocus(null);
              clearHover();
            }}
          >
            Reset
          </button>
        )}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Estimated H100-equivalent chips by lab, with a 90 percent interval">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={x(tick)} x2={x(tick)} y1="28" y2={height - 46} className="grid-line" />
            <text x={x(tick)} y={height - 28} textAnchor="middle" className="axis-label">
              {compact.format(tick)}
            </text>
          </g>
        ))}
        <text x={width - 36} y="22" textAnchor="end" className="axis-label">
          H100e, log scale
        </text>
        {labs.map((lab) => {
          const band = y(lab) ?? 0;
          const hot = activeKey?.startsWith(`${lab}|`);
          return (
            <g key={lab}>
              <rect x="220" y={band} width={width - 256} height={y.bandwidth()} fill={shade(lab, 2025)} fillOpacity={hot ? 0.1 : 0} />
              <text x="18" y={band + y.bandwidth() / 2 + 4} className="row-label" style={{ fill: shade(lab, 2025) }}>
                {lab}
              </text>
            </g>
          );
        })}
        {labs.map((lab) => {
          const series = rows.filter((row) => row.lab === lab).sort((a, b) => a.year - b.year);
          const mid = (y(lab) ?? 0) + y.bandwidth() / 2;
          if (series.length < 2) return null;
          return (
            <path
              key={lab}
              d={series.map((row, index) => `${index === 0 ? "M" : "L"}${x(row.median)},${mid + (row.year - series[0].year - (series.length - 1) / 2) * 11}`).join("")}
              fill="none"
              stroke={shade(lab, 2024)}
              strokeDasharray="2 3"
              strokeWidth="1"
              opacity={activeKey && !activeKey.startsWith(`${lab}|`) ? 0.15 : 0.9}
            />
          );
        })}
        {rows.map((row) => {
          const siblings = rows.filter((item) => item.lab === row.lab).sort((a, b) => a.year - b.year);
          const index = siblings.findIndex((item) => item.year === row.year);
          const mid = (y(row.lab) ?? 0) + y.bandwidth() / 2;
          const yy = mid + (index - (siblings.length - 1) / 2) * 11;
          const key = `${row.lab}|${row.year}`;
          const color = shade(row.lab, row.year);
          return (
            <g
              key={key}
              opacity={rowOpacity(row)}
              tabIndex={0}
              className="interval-mark"
              onMouseMove={(event) => showTip(event.clientX, event.clientY, row)}
              onFocus={(event) => {
                const mark = event.currentTarget.getBoundingClientRect();
                showTip(mark.right, mark.top, row);
              }}
              onClick={() => setPinnedKey(pinnedKey === key ? null : key)}
              onKeyDown={(event: KeyboardEvent) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setPinnedKey(pinnedKey === key ? null : key);
                }
              }}
            >
              {/* 加宽透明描边，方便鼠标落在细区间上 */}
              <line x1={x(row.p5)} x2={x(row.p95)} y1={yy} y2={yy} stroke="transparent" strokeWidth="14" />
              <line x1={x(row.p5)} x2={x(row.p95)} y1={yy} y2={yy} stroke={color} strokeWidth={activeKey === key ? 3.2 : 2} />
              <line x1={x(row.p5)} x2={x(row.p5)} y1={yy - 5} y2={yy + 5} stroke={color} />
              <line x1={x(row.p95)} x2={x(row.p95)} y1={yy - 5} y2={yy + 5} stroke={color} />
              <circle cx={x(row.median)} cy={yy} r={activeKey === key ? 5.5 : 4} fill={color} stroke="#0A0E14" strokeWidth="1.5" />
              <title>{`${row.lab} ${row.year}: P5 ${compact.format(row.p5)}, median ${compact.format(row.median)}, P95 ${compact.format(row.p95)} H100e`}</title>
            </g>
          );
        })}
      </svg>
      <div className="legend-row legend-row-lg" aria-label="Lab and year legend" onMouseEnter={clearHover}>
        {labs.map((lab) => (
          <span key={lab} className="legend-chip lab-legend">
            <span className="shade-stack" aria-hidden="true">
              {years.map((year) => (
                <i key={year} style={{ background: shade(lab, year) }} />
              ))}
            </span>
            {lab}
          </span>
        ))}
        {years.map((year) => (
          <button
            key={year}
            className={`legend-chip${yearFocus === year ? " active" : ""}`}
            aria-pressed={yearFocus === year}
            onClick={() => setYearFocus(yearFocus === year ? null : year)}
          >
            {year}
          </button>
        ))}
        <span className="legend-note">One color per lab. Darker is earlier. Click a year to isolate it. Bar is P5–P95, dot is the median.</span>
      </div>
      <ChartTip tip={tip} />
    </div>
    <aside className="infra-side">
      <section className="infra-card">
        <p className="eyebrow">How wide</p>
        <h3>{detailYear} interval, as a multiple</h3>
        <p>{crossed} of {detail.length} labs have another lab’s median inside their own P5–P95 band.</p>
        <MultipleLollipop
          items={widthItems}
          max={widthMax}
          activeKey={activeKey}
          onHover={setHoverKey}
          onPick={(key) => setPinnedKey(pinnedKey === key ? null : key)}
        />
        <p className="infra-note">The stem starts at 1×, a point estimate. The dot is P95 divided by P5.</p>
      </section>
      <section className="infra-card">
        <p className="eyebrow">How it moved</p>
        <h3>Median versus the previous recorded year</h3>
        <MultipleLollipop
          items={growthItems}
          max={growthMax}
          activeKey={activeKey}
          onHover={setHoverKey}
          onPick={(key) => setPinnedKey(pinnedKey === key ? null : key)}
        />
        <p className="infra-note">{priorNote(growth)}</p>
      </section>
      </aside>
    </div>
  );
}

function MultipleLollipop({
  items,
  max,
  activeKey,
  onHover,
  onPick,
}: {
  items: { lab: string; key: string; value: number | null; color: string }[];
  max: number;
  activeKey: string | null;
  onHover: (key: string | null) => void;
  onPick: (key: string) => void;
}) {
  const width = 480;
  const rowH = 36;
  const labelW = 188;
  const plotRight = 412;
  const height = items.length * rowH + 18;
  const scale = (value: number) => {
    const span = Math.max(max - 1, 0.4) * 1.06;
    return labelW + ((value - 1) / span) * (plotRight - labelW);
  };
  const ticks = Array.from({ length: Math.floor(max) }, (_, index) => index + 1).filter((tick) => scale(tick) <= plotRight);
  return (
    <svg className="infra-lollipop" viewBox={`0 0 ${width} ${height}`} role="list">
      <line x1={scale(1)} x2={scale(1)} y1="4" y2={height - 6} stroke="#64748B" strokeWidth="1" />
      {ticks.filter((tick) => tick !== 1).map((tick) => (
        <line key={tick} x1={scale(tick)} x2={scale(tick)} y1="4" y2={height - 6} className="grid-line" />
      ))}
      {items.map((item, index) => {
        const y = 16 + index * rowH;
        const on = activeKey === item.key;
        const value = item.value;
        return (
          <g
            key={item.key}
            role="listitem"
            tabIndex={value == null ? -1 : 0}
            opacity={value == null ? 0.5 : on || !activeKey ? 1 : 0.38}
            style={{ cursor: value == null ? "default" : "pointer" }}
            onMouseEnter={() => value != null && onHover(item.key)}
            onClick={() => value != null && onPick(item.key)}
            onKeyDown={(event: KeyboardEvent) => {
              if (value == null) return;
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onPick(item.key);
              }
            }}
          >
            {on && <rect x="0" y={y - 14} width={width} height={rowH - 2} rx="7" fill="rgba(241,245,249,0.08)" />}
            <text x="2" y={y + 4} className="row-label">{item.lab}</text>
            {value == null ? (
              <text x={labelW + 8} y={y + 4} className="axis-label">no earlier year</text>
            ) : (
              <>
                <line x1={scale(1)} x2={scale(value)} y1={y} y2={y} stroke={item.color} strokeWidth={on ? 2.2 : 1.4} />
                <circle cx={scale(value)} cy={y} r={on ? 9 : 7} fill={item.color} opacity="0.22" />
                <circle cx={scale(value)} cy={y} r={on ? 4.6 : 3.6} fill={item.color} stroke="#0A0E14" strokeWidth="1.4" />
                <text x={width - 2} y={y + 4} textAnchor="end" className="infra-value">{value.toFixed(1)}×</text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function priorNote(growth: { prior?: LabCompute; multiple: number | null }[]) {
  const years = [...new Set(growth.flatMap((item) => (item.prior ? [item.prior.year] : [])))];
  if (!years.length) return "No earlier year is recorded for this selection.";
  return years.length === 1
    ? `Compared with ${years[0]}. The stem starts at 1×. Labs without an earlier row stay blank.`
    : "Each stem uses that lab’s own previous recorded year, and starts at 1×.";
}

type DayPoint = { date: Date; values: Record<string, number> };

function buildSeries(rows: HiringRow[], lab: string, smooth: boolean): DayPoint[] {
  const lookup = new Map<string, number>();
  for (const row of rows) {
    if (row.lab === lab) lookup.set(`${row.date}|${row.category}`, row.openPostings);
  }
  const dates = Array.from(new Set(rows.filter((row) => row.lab === lab).map((row) => row.date))).sort();
  const points: DayPoint[] = [];
  for (const iso of dates) {
    const date = parseDay(iso);
    const values: Record<string, number> = {};
    let complete = true;
    for (const category of categories) {
      if (!smooth) {
        const value = lookup.get(`${iso}|${category}`);
        if (value == null) {
          complete = false;
          break;
        }
        values[category] = value;
        continue;
      }
      // 缺口不补 0：窗口里只平均真正记录到的日子
      const window = d3.timeDay.range(d3.timeDay.offset(date, -6), d3.timeDay.offset(date, 1));
      const known = window
        .map((day) => lookup.get(`${dayKey(day)}|${category}`))
        .filter((value): value is number => value != null);
      if (!known.length) {
        complete = false;
        break;
      }
      values[category] = known.reduce((sum, value) => sum + value, 0) / known.length;
    }
    if (complete) points.push({ date, values });
  }
  return points;
}

export function HiringArea({ rows }: { rows: HiringRow[] }) {
  const panel = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"count" | "share">("count");
  const [smooth, setSmooth] = useState(true);
  const [categoryFocus, setCategoryFocus] = useState<string | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const [hover, setHover] = useState<{ lab: string; category: string | null; date: Date } | null>(null);
  const width = 980;
  const panelHeight = 268;
  const height = panelHeight * hiringLabs.length + 28;
  const series = useMemo(() => hiringLabs.map((lab) => ({ lab, points: buildSeries(rows, lab, smooth) })), [rows, smooth]);
  const dropped = useMemo(() => {
    return hiringLabs.reduce((sum, lab) => {
      const dates = new Set(rows.filter((row) => row.lab === lab).map((row) => row.date));
      const kept = new Set(buildSeries(rows, lab, false).map((point) => dayKey(point.date)));
      return sum + (dates.size - kept.size);
    }, 0);
  }, [rows]);
  const xDomain = d3.extent(series.flatMap((lab) => lab.points.map((point) => point.date))) as [Date, Date];
  const x = d3.scaleTime().domain(xDomain).range([72, width - 24]);
  const maxCount = d3.max(series, (lab) => d3.max(lab.points, (point) => categories.reduce((sum, category) => sum + point.values[category], 0))) || 1;
  const y = d3
    .scaleLinear()
    .domain([0, mode === "share" ? 1 : maxCount])
    .nice()
    .range([panelHeight - 36, 42]);
  const area = d3
    .area<d3.SeriesPoint<{ date: Date }>>()
    .x((point) => x(point.data.date))
    .y0((point) => y(point[0]))
    .y1((point) => y(point[1]))
    .curve(d3.curveMonotoneX);

  function onMove(event: MouseEvent<SVGRectElement>, lab: { lab: string; points: DayPoint[] }) {
    const host = panel.current;
    if (!host || !lab.points.length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const localX = x.range()[0] + ((event.clientX - rect.left) / Math.max(rect.width, 1)) * (x.range()[1] - x.range()[0]);
    const localY = y.range()[1] + ((event.clientY - rect.top) / Math.max(rect.height, 1)) * (y.range()[0] - y.range()[1]);
    const date = x.invert(localX);
    const point = lab.points.reduce((best, item) => (Math.abs(+item.date - +date) < Math.abs(+best.date - +date) ? item : best));
    const total = categories.reduce((sum, category) => sum + point.values[category], 0);
    const level = y.invert(localY);
    let cursor = 0;
    let hot: string | null = null;
    for (const category of categories) {
      const next = cursor + (mode === "share" ? point.values[category] / total : point.values[category]);
      if (level >= cursor && level <= next) hot = category;
      cursor = next;
    }
    const spot = placeTip(event.clientX, event.clientY, host, 250, 196);
    setHover({ lab: lab.lab, category: hot, date: point.date });
    setTip({
      ...spot,
      title: lab.lab,
      kicker: `${dayFormat(point.date)} · ${smooth ? "7-day average" : "that day"}`,
      rows: [
        ...categories.map((category) => ({
          label: category,
          swatch: hiringColors[category],
          hot: category === hot,
          value: mode === "share" ? shareFormat.format(point.values[category] / total) : `${countFormat.format(point.values[category])} · ${shareFormat.format(point.values[category] / total)}`,
        })),
        { label: "Total", value: countFormat.format(total) },
      ],
    });
  }

  return (
    <div
      className="visual-panel"
      ref={panel}
      onMouseLeave={() => {
        setTip(null);
        setHover(null);
      }}
    >
      <div className="panel-toolbar">
        <span>{smooth ? "7-day average of open postings" : "Daily open postings"}{mode === "share" ? ", as a share of that day" : ""}</span>
        <div className="segmented" role="group" aria-label="Hiring scales">
          <button className={mode === "count" ? "active" : ""} aria-pressed={mode === "count"} onClick={() => setMode("count")}>Count</button>
          <button className={mode === "share" ? "active" : ""} aria-pressed={mode === "share"} onClick={() => setMode("share")}>Share</button>
          <span className="segment-gap" aria-hidden="true" />
          <button className={!smooth ? "active" : ""} aria-pressed={!smooth} onClick={() => setSmooth(false)}>Daily</button>
          <button className={smooth ? "active" : ""} aria-pressed={smooth} onClick={() => setSmooth(true)}>7-day</button>
        </div>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Open postings by function for OpenAI and Anthropic">
        {series.map((lab, index) => {
          const top = index * panelHeight + 8;
          const stackedInput = lab.points.map((point) => {
            const total = categories.reduce((sum, category) => sum + point.values[category], 0);
            const value = (category: string) => (mode === "share" ? point.values[category] / total : point.values[category]);
            return {
              date: point.date,
              Research: value("Research"),
              Compute: value("Compute"),
              Product: value("Product"),
              "Go-to-market": value("Go-to-market"),
              Corporate: value("Corporate"),
            };
          });
          const visible = categoryFocus ? categories.filter((category) => category === categoryFocus) : categories;
          const stack = d3.stack<typeof stackedInput[number]>().keys(visible)(stackedInput);
          const guide = hover?.lab === lab.lab ? hover.date : undefined;
          return (
            <g key={lab.lab} transform={`translate(0 ${top})`}>
              <text x="16" y="18" className="row-label">{lab.lab}</text>
              {y.ticks(mode === "share" ? 3 : 4).map((tick) => (
                <g key={tick}>
                  <line x1="72" x2={width - 24} y1={y(tick)} y2={y(tick)} className="grid-line" />
                  <text x="66" y={y(tick) + 4} textAnchor="end" className="axis-label">
                    {mode === "share" ? shareFormat.format(tick) : compact.format(tick)}
                  </text>
                </g>
              ))}
              {stack.map((band) => {
                const isolated = categoryFocus && categoryFocus !== band.key;
                const dimmed = hover?.lab === lab.lab && hover.category && hover.category !== band.key;
                return (
                  <path
                    key={band.key}
                    d={area(band) ?? undefined}
                    fill={hiringColors[band.key]}
                    opacity={isolated ? 0.1 : dimmed ? 0.34 : 0.9}
                    stroke={hover?.lab === lab.lab && hover.category === band.key ? "#F8FAFC" : "transparent"}
                    strokeWidth="1.2"
                  />
                );
              })}
              {guide && <line x1={x(guide)} x2={x(guide)} y1={y.range()[1]} y2={y.range()[0]} className="hover-guide" />}
              {index === hiringLabs.length - 1 &&
                x.ticks(6).map((tick) => (
                  <text key={+tick} x={x(tick)} y={panelHeight - 8} textAnchor="middle" className="axis-label">
                    {d3.timeFormat("%b")(tick)}
                  </text>
                ))}
              <rect
                x={x.range()[0]}
                y={y.range()[1]}
                width={x.range()[1] - x.range()[0]}
                height={y.range()[0] - y.range()[1]}
                fill="transparent"
                onMouseMove={(event) => onMove(event, lab)}
              />
            </g>
          );
        })}
      </svg>
      <div className="legend-row" aria-label="Function legend">
        {categories.map((category) => (
          <button
            key={category}
            className={`legend-chip${categoryFocus === category ? " active" : ""}`}
            aria-pressed={categoryFocus === category}
            onClick={() => setCategoryFocus(categoryFocus === category ? null : category)}
          >
            <i style={{ background: hiringColors[category] }} />
            {category}
          </button>
        ))}
        {categoryFocus && <button onClick={() => setCategoryFocus(null)}>Show all</button>}
        <span className="legend-note">
          Hover a band for that day. Click a color to isolate it.
          {dropped > 0 ? ` ${dropped} day${dropped === 1 ? "" : "s"} with a missing function are left out.` : ""}
        </span>
      </div>
      <ChartTip tip={tip} />
    </div>
  );
}
