import { LabIntervals, HiringArea } from "./AddedCharts";
import { GeographyAtlas } from "./GeographyAtlas";
import { CapabilityCompute, CapabilityTime, DisclosureChart } from "./MeasureCharts";
import { useEffect, useRef, useState, type ReactNode } from "react";

type RaceModel = {
  name: string;
  date: string;
  year: number;
  compute: number;
  params: number | null;
  domain: string[];
  organization: string[];
  frontier: boolean;
};

type ECIModel = {
  name: string;
  model: string;
  date: string;
  year: number;
  organization: string;
  country: string;
  access: "Open weights" | "Closed weights" | "Other" | string;
  eci: number | null;
  ciLow: number | null;
  ciHigh: number | null;
  flop: number | null;
  parameters: number | null;
};

type MapRecord = {
  country: string;
  lon: number;
  lat: number;
  models: number;
  notable?: number;
  eci: number;
  centers: number;
  h100: number;
};

type LabCompute = {
  lab: string;
  year: number;
  p5: number;
  median: number;
  p95: number;
};

type HiringRow = {
  date: string;
  lab: "OpenAI" | "Anthropic" | string;
  category: string;
  openPostings: number;
};

type MathDisclosureRow = {
  field: string;
  population: "all" | "panel" | string;
  period: string;
  rate: number | null;
  numerator: number;
  denominator: number;
  partial: boolean;
};

type DemoData = {
  raceModels: RaceModel[];
  eciModels: ECIModel[];
  mapRecords: MapRecord[];
  labCompute: LabCompute[];
  hiring: HiringRow[];
  mathDisclosure: { rows: MathDisclosureRow[]; fields: string[] };
};

function Kept({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((part) => (
        <span className="kept-line" key={part}>{part}</span>
      ))}
    </>
  );
}

function StorySlide({ kicker, title, lines, note, children }: { kicker: string; title: string; lines: string[]; note?: string; children?: ReactNode }) {
  return (
    <section className="slide title-slide story-slide">
      <p className="eyebrow">{kicker}</p>
      <h1><Kept text={title} /></h1>
      {lines.map((line) => (
        <p className="lede" key={line}><Kept text={line} /></p>
      ))}
      {note && <p className="story-note"><Kept text={note} /></p>}
      {children}
    </section>
  );
}

function CloseSlide() {
  return (
    <section className="slide title-slide story-slide close-slide">
      <p className="eyebrow">Close</p>
      <h1><Kept text="What the Track Could Not Hold......" /></h1>
      <div className="close-body">
        <p>It began with a single runner on an empty track.</p>
        <p>Seventy-six years later, the track is crowded. Yet compute alone cannot tell the whole story.</p>
        <p>Beyond the track, capabilities rise unevenly. Infrastructure concentrates across borders. Estimates reveal both scale and uncertainty. Laboratories recruit beyond research, and traces of AI emerge in scientific disclosures.</p>
        <p className="close-portrait">What began as a record of training compute has become a portrait of a system.</p>
        <hr className="close-rule" />
        <p className="close-end">The race is what we could see.</p>
        <p className="close-end">The system is what the race alone could never explain.</p>
      </div>
      <ExploreWorkbench />
    </section>
  );
}

function ExploreWorkbench() {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="explore" ref={menu}>
      <button type="button" aria-expanded={open} aria-controls="explore-menu" onClick={() => setOpen((value) => !value)}>
        Explore Workbench
      </button>
      {open && (
        <div id="explore-menu" className="explore-menu" role="menu">
          <a role="menuitem" href="https://epoch.ai/data" target="_blank" rel="noreferrer">Epoch AI</a>
          <a role="menuitem" href="https://github.com/muzhuang33/EpochAI_Vis/tree/main/data" target="_blank" rel="noreferrer">Project data</a>
        </div>
      )}
    </div>
  );
}

function Chapter({
  id,
  eyebrow,
  title,
  question,
  questionLine,
  children,
  conclusion,
  limitation,
}: {
  id: string;
  eyebrow: string;
  title: string;
  question: string;
  questionLine?: boolean;
  children: React.ReactNode;
  conclusion: string;
  limitation: string;
}) {
  return (
    <section className="chapter" id={id}>
      <div className="chapter-copy">
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        <p className={questionLine ? "question question-line" : "question"}>{question}</p>
      </div>
      {children}
      <div className="reading-note">
        <div>
          <strong>What to read</strong>
          <p>{conclusion}</p>
        </div>
        <div>
          <strong>Boundary</strong>
          <p>{limitation}</p>
        </div>
      </div>
    </section>
  );
}

function FrontierRace() {
  return (
    <section className="chapter race-page" id="race-original">
      <div className="race-intro">
        <p className="eyebrow">01 / Race · 1950–2026</p>
        <h2>Running the <span>frontier</span></h2>
        <p>The track is empty in 1950. Then a lone runner appears. Over the next seventy-six years, others will catch up, surge ahead, and open entirely new paths. Crowded compute ranges are stretched, so distance is not a direct ratio.</p>
      </div>
      <iframe
        title="Running the Frontier"
        src="./frontier-race/index.html?embed=1&v=6"
        className="race-frame"
      />
    </section>
  );
}

export default function App() {
  const [data, setData] = useState<DemoData | null>(null);
  const [error, setError] = useState("");
  const [selectedModel, setSelectedModel] = useState<string | null>("Llama 3-70B");
  const [page, setPage] = useState(0);
  const [accessFilter, setAccessFilter] = useState("All");
  const [organizationFilter, setOrganizationFilter] = useState("All");
  const [modelSearch, setModelSearch] = useState("");
  const pageCount = useRef(1);

  useEffect(() => {
    fetch("./data/demo-data.json")
      .then((response) => {
        if (!response.ok) throw new Error("Unable to load prepared data");
        return response.json();
      })
      .then(setData)
      .catch((reason) => setError(reason instanceof Error ? reason.message : String(reason)));
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName) || target.closest("[data-chart-keys]"))) return;
      if (event.key === "ArrowRight") setPage((value) => Math.min(pageCount.current - 1, value + 1));
      if (event.key === "ArrowLeft") setPage((value) => Math.max(0, value - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (error) {
    return (
      <main className="loading">
        <h1>Unable to load the demo</h1>
        <p>{error}</p>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="loading">
        <h1>Opening the system map…</h1>
        <p>Loading compact Epoch AI snapshots.</p>
      </main>
    );
  }
  const organizations = Array.from(new Set(data.eciModels.map((model) => model.organization).filter(Boolean))).sort();
  const capabilityModels = data.eciModels.filter((model) => {
    if (accessFilter !== "All" && model.access !== accessFilter) return false;
    if (organizationFilter !== "All" && model.organization !== organizationFilter) return false;
    return true;
  });

  const capabilityFilters = {
    models: capabilityModels,
    organizations,
    access: accessFilter,
    setAccess: setAccessFilter,
    organization: organizationFilter,
    setOrganization: setOrganizationFilter,
    search: modelSearch,
    setSearch: setModelSearch,
    onReset: () => {
      setAccessFilter("All");
      setOrganizationFilter("All");
      setModelSearch("");
    },
    selected: selectedModel,
    onSelect: setSelectedModel,
  };
  const pages = [
    {
      label: "Opening",
      node: (
        <section className="slide title-slide">
          <p className="eyebrow">CSC_51052 Data Visualization · Epoch AI</p>
          <h1><Kept text={"From a Model Race\nto an AI Industrial System"} /></h1>
          <p className="lede"><Kept text={"Use the arrows to move through one view at a time.\nEach chapter opens with a question, then the evidence."} /></p>
        </section>
      ),
    },
    {
      label: "01 · The race",
      node: (
        <StorySlide
          kicker="01 · 1950–2026"
          title={"One runner becomes\na crowded race"}
          lines={["How did a recorded training run turn from\na solitary experiment into a crowded track?"]}
        />
      ),
    },
    {
      label: "01 Race · original",
      node: <FrontierRace />,
    },
    {
      label: "02 · Capability",
      node: (
        <StorySlide
          kicker="02 · 2023–2026"
          title={"Does more compute bring\na stronger score?"}
          lines={["Since 2023, how has measured capability moved,\nand does a similar training effort land on a similar score?"]}
        />
      ),
    },
    {
      label: "02 Capability · time",
      node: (
        <section className="chapter measure-page" id="eci">
          <CapabilityTime {...capabilityFilters} />
        </section>
      ),
    },
    {
      label: "02 Capability · compute",
      node: (
        <section className="chapter measure-page measure-flow-page" id="compute">
          <CapabilityCompute {...capabilityFilters} />
        </section>
      ),
    },
    {
      label: "03 · Geography",
      node: (
        <StorySlide
          kicker="03"
          title="Where does the race actually sit?"
          lines={["Do the organizations that build the models,\nthe countries with the highest scores,\nand the rooms that house the machines belong to the same places?"]}
        />
      ),
    },
    {
      label: "03 Geography",
      node: (
        <section className="chapter geography-page" id="geography">
          <GeographyAtlas />
        </section>
      ),
    },
    {
      label: "04 · Estimated chips",
      node: (
        <StorySlide
          kicker="04"
          title={"An interval behind\nthe facility numbers"}
          lines={["How much compute can the frontier labs actually use,\nand how wide is the uncertainty around that estimate?"]}
        />
      ),
    },
    {
      label: "04 Estimated chips",
      node: (
        <Chapter id="infrastructure" eyebrow="04 / Estimated Chips" title="The infrastructure layer is an interval, not a single number" question="How large is the estimated compute available to frontier labs, and how wide are the bands?" questionLine conclusion="Available compute grows, but wide percentile ranges make precise rankings fragile." limitation="These are H100-equivalent usage estimates, not ownership.">
          <LabIntervals rows={data.labCompute} />
        </Chapter>
      ),
    },
    {
      label: "05 · The shadow",
      node: (
        <StorySlide
          kicker="05"
          title="The shadow beside the expansion"
          lines={[
            "Hiring ads and disclosed papers look out\nfrom the same years, through different windows.",
            "Where are the labs advertising,\nand when do mathematics papers say they used AI?",
          ]}
        />
      ),
    },
    {
      label: "05 Hiring",
      node: (
        <Chapter id="hiring" eyebrow="05 / Adoption · 1 of 2" title="Hiring ads show where the labs are looking" question="Which functions are OpenAI and Anthropic advertising?" conclusion="The advertised work is broader than research alone." limitation="An open posting is an advertisement, not a hire or a headcount.">
          <HiringArea rows={data.hiring} />
        </Chapter>
      ),
    },
    {
      label: "05 Disclosure",
      node: (
        <section className="chapter measure-page" id="math">
          <DisclosureChart rows={data.mathDisclosure.rows} />
        </section>
      ),
    },
    {
      label: "Close",
      node: <CloseSlide />,
    },
  ];
  pageCount.current = pages.length;
  const current = pages[page];

  return (
    <div className="app">
      <main className="deck">{current.node}</main>
      <footer className="pager">
        <button disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</button>
        <div className="pager-dots" aria-label="Pages">
          {pages.map((item, index) => (
            <button key={item.label} className={index === page ? "active" : ""} aria-label={item.label} onClick={() => setPage(index)} />
          ))}
        </div>
        <span className="pager-label">{current.label}</span>
        <button disabled={page === pages.length - 1} onClick={() => setPage((value) => value + 1)}>Next</button>
      </footer>
    </div>
  );
}
