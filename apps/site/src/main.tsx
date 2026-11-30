import React, {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowDown,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Box,
  Braces,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Command,
  Database,
  Files,
  GitBranch,
  Globe2,
  House,
  Layers3,
  LockKeyhole,
  Menu,
  Orbit,
  Rotate3D,
  Terminal,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { links } from "./config";
import "@fontsource-variable/manrope/wght.css";
import "@fontsource-variable/space-grotesk/wght.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./style.css";

gsap.registerPlugin(ScrollTrigger);
const World = lazy(() => import("./World"));
const art = `${import.meta.env.BASE_URL}field-station.jpg`;
const mark = `${import.meta.env.BASE_URL}mark.svg`;
const nav = [
  ["Product", "#product"],
  ["How it works", "#how-it-works"],
  ["Features", "#features"],
  ["Open source", "#open-source"],
  ["Documentation", links.documentation || "#documentation"],
];
function Brand() {
  return (
    <a className="brand" href="#top">
      <img src={mark} width="31" height="31" alt="" /> bomvo<span>.</span>
    </a>
  );
}
function Button({
  href,
  children,
  secondary = false,
}: {
  href: string;
  children: React.ReactNode;
  secondary?: boolean;
}) {
  return (
    <a className={`button ${secondary ? "secondary" : ""}`} href={href}>
      {children}
    </a>
  );
}
function Header() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  return (
    <header className="header">
      <div className="wrap header-inner">
        <Brand />
        <button
          className="menu"
          aria-expanded={open}
          aria-controls="navigation"
          aria-label={open ? "Close navigation" : "Open navigation"}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav
          id="navigation"
          className={open ? "open" : ""}
          aria-label="Main navigation"
        >
          {nav.map(([label, href]) => (
            <a key={label} href={href} onClick={() => setOpen(false)}>
              {label}
            </a>
          ))}
        </nav>
        <a className="header-cta" href={links.getStarted}>
          Get started <ArrowUpRight size={15} />
        </a>
      </div>
    </header>
  );
}
class SceneBoundary extends Component<
  { children: React.ReactNode; onFail: () => void },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}
function useMotion() {
  const [on, setOn] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setOn(!q.matches);
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  return on;
}
function Viewer({
  stage = 0,
  task = 0,
  motion,
  active = true,
}: {
  stage?: number;
  task?: number;
  motion: boolean;
  active?: boolean;
}) {
  const [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const [turn, setTurn] = useState(0);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!view.current) return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    observer.observe(view.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!active) return;
    try {
      if (!document.createElement("canvas").getContext("webgl2"))
        setFailed(true);
    } catch {
      setFailed(true);
    }
  }, [active]);
  return (
    <div ref={view} className={"viewer " + (ready && !failed ? "ready" : "")}>
      <img
        className="world-art"
        src={art}
        alt={
          ready && !failed
            ? ""
            : "Illustration of a floating wooded island with terracotta-roofed buildings"
        }
        draggable={false}
      />
      {active && !failed && (
        <div className="canvas">
          <SceneBoundary onFail={() => setFailed(true)}>
            <Suspense fallback={null}>
              <World
                stage={stage}
                task={task}
                turn={turn}
                motion={motion}
                visible={visible}
                onReady={() => setReady(true)}
                onFail={() => setFailed(true)}
              />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
      <span className="viewer-hint">
        {ready && !failed ? (
          <>
            <Rotate3D size={14} /> Drag to orbit
          </>
        ) : failed ? (
          <>
            <Layers3 size={14} /> Static illustration
          </>
        ) : active ? (
          "Preparing 3D preview…"
        ) : (
          "Preview illustration"
        )}
      </span>
      {ready && !failed && (
        <div className="orbit-buttons">
          <button
            aria-label="Rotate island left"
            onClick={() => setTurn((t) => t - 1)}
          >
            <ChevronLeft size={14} />
          </button>
          <button
            aria-label="Rotate island right"
            onClick={() => setTurn((t) => t + 1)}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
const chapters = [
  {
    title: "A universe for your work",
    tag: "Universe",
    icon: Orbit,
    text: "The universe is a map of your coding sessions, built from activity an agent reports and file changes Bomvo can observe.",
  },
  {
    title: "One session, one planet",
    tag: "Sessions",
    icon: Globe2,
    text: "Each coding session gets its own miniature island. The terrain gives that session a home you can return to.",
  },
  {
    title: "Every task leaves a landmark",
    tag: "Tasks",
    icon: House,
    text: "Small tasks take shape as houses. Larger tasks become office buildings. Completed work changes how its building looks.",
  },
  {
    title: "Files shape the terrain",
    tag: "Files",
    icon: Files,
    text: "New files and directories can add land; deletions can shrink it. Edits are recorded as activity without automatically expanding the island.",
  },
  {
    title: "Go from landmark to detail",
    tag: "Inspect",
    icon: CircleDot,
    text: "Select a building to inspect the task it represents: reported events, touched files, and completion status. Not hidden model reasoning.",
  },
  {
    title: "See sessions side by side",
    tag: "Multi-session",
    icon: Layers3,
    text: "Separate sessions can coexist as neighboring planets. Switch between them instead of untangling several streams of activity.",
  },
];
const records = [
  ["Build project explorer", "src/explorer/Tree.tsx", "Completed"],
  ["Add event filtering", "src/activity/filter.ts", "In progress"],
  ["Update project notes", "README.md", "Completed"],
];
const workflow = [
  [
    "Connect an agent",
    "Use MCP or a supported integration to connect a coding agent.",
  ],
  ["Receive activity", "The agent reports task activity and tool events."],
  [
    "Record what changed",
    "Observable events and file changes are recorded locally.",
  ],
  ["Build the world", "Meaningful tasks are represented by buildings."],
  [
    "Explore the work",
    "Orbit a session planet and inspect its individual tasks.",
  ],
];
function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="eyebrow">
      <i />
      {children}
    </p>
  );
}
function Showcase({ motion }: { motion: boolean }) {
  const [stage, setStage] = useState(0),
    [task, setTask] = useState(0),
    [active, setActive] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setActive(true);
          observer.disconnect();
        }
      },
      { rootMargin: "320px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!motion || !ref.current) return;
    const triggers = Array.from(
      ref.current.querySelectorAll("[data-stage]"),
    ).map((el, i) =>
      ScrollTrigger.create({
        trigger: el,
        start: "top 62%",
        end: "bottom 62%",
        onEnter: () => setStage(i),
        onEnterBack: () => setStage(i),
      }),
    );
    return () => triggers.forEach((t) => t.kill());
  }, [motion]);
  const select = (i: number) => {
    setStage(i);
  };
  return (
    <section className="showcase section" ref={ref} id="showcase">
      <div className="wrap">
        <Eyebrow>03 / Interactive field guide</Eyebrow>
        <div className="section-intro">
          <h2>Take the controls.</h2>
          <p>
            Orbit a sample session and inspect a task. This interactive
            landing-page demo uses example data, not a live agent connection.
          </p>
        </div>
        <div className="story">
          <div className="instrument">
            <div className="instrument-top">
              <span>
                <Box size={16} /> BOMVO / MISSION CONTROL
              </span>
              <span className="sample">
                <i /> SAMPLE DATA
              </span>
            </div>
            <div className="instrument-body">
              <div className="instrument-world">
                <Viewer
                  motion={motion}
                  stage={stage}
                  task={task}
                  active={active}
                />
                <span className="session">
                  <Orbit size={15} /> SESSION 001 · FIELD STATION
                </span>
              </div>
              <aside className="inspector">
                <div className="micro">TASK INSPECTOR</div>
                <div className="task-list">
                  {records.map(([name], i) => (
                    <button
                      key={name}
                      aria-pressed={task === i}
                      onClick={() => {
                        setTask(i);
                        setStage(4);
                      }}
                    >
                      <House size={14} />
                      {name}
                    </button>
                  ))}
                </div>
                <div className="task-detail" aria-live="polite">
                  <span>
                    <i /> {records[task][2]}
                  </span>
                  <p>{records[task][0]}</p>
                  <code>{records[task][1]}</code>
                </div>
              </aside>
            </div>
            <div className="instrument-tabs" aria-label="Explore demo views">
              {chapters.map(({ tag }, i) => (
                <button
                  key={tag}
                  aria-pressed={stage === i}
                  onClick={() => select(i)}
                >
                  {tag}
                </button>
              ))}
            </div>
            <p className="sr-only" aria-live="polite">
              {chapters[stage].text}
            </p>
          </div>
          <div className="story-steps">
            {chapters.map(({ title, text, icon: Icon }, i) => (
              <article
                data-stage={i}
                key={title}
                className={i === stage ? "current" : ""}
              >
                <span className="story-num">
                  <Icon size={17} /> 0{i + 1}
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
const features: { icon: LucideIcon; name: string; text: string }[] = [
  {
    icon: Orbit,
    name: "Multi-session universe",
    text: "See different coding sessions as separate planets.",
  },
  {
    icon: CircleDot,
    name: "Task inspection",
    text: "Inspect a building for status, events and touched files.",
  },
  {
    icon: Files,
    name: "File change tracking",
    text: "Distinguish additions, edits and deletions.",
  },
  {
    icon: Terminal,
    name: "Live activity",
    text: "Follow observable events as agents report them.",
  },
  {
    icon: Database,
    name: "Session history",
    text: "Return to previously recorded work.",
  },
  {
    icon: Command,
    name: "Agent connections",
    text: "Connect through MCP and supported adapters.",
  },
];
function Optional({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return href ? (
    <a href={href}>
      {children} <ArrowUpRight size={13} />
    </a>
  ) : (
    <span>
      {children} <small>Not linked yet</small>
    </span>
  );
}
function App() {
  const motion = useMotion();
  return (
    <>
      <a href="#main" className="skip">
        Skip to content
      </a>
      <div id="top" className="dark">
        <Header />
        <main id="main">
          <section className="hero">
            <div className="hero-grid wrap">
              <div className="hero-copy">
                <Eyebrow>
                  OPEN SOURCE <b>/</b> LOCAL-FIRST
                </Eyebrow>
                <h1>
                  See what your
                  <br className="desktop" /> agents <em>build.</em>
                </h1>
                <p>
                  Bomvo turns AI coding sessions into a living 3D universe.
                  Explore the work, inspect what changed, and see your agents’
                  progress take shape.
                </p>
                <div className="actions">
                  <Button href={links.getStarted}>
                    Get started <ArrowUpRight size={17} />
                  </Button>
                  <Button href={links.explore} secondary>
                    Explore the universe <ArrowDownRight size={17} />
                  </Button>
                </div>
              </div>
              <div className="hero-world">
                <div className="grid-art" />
                <span className="cross c1">+</span>
                <span className="cross c2">+</span>
                <span className="cross c3">+</span>
                <span className="cross c4">+</span>
                <div className="orbit-ring ring-1" />
                <div className="orbit-ring ring-2" />
                <div className="world-label">
                  <i /> WORLD 001 <span> / </span> FIELD STATION
                </div>
                <Viewer motion={motion} />
                <span className="world-coord">
                  SYS. 01 <span>—</span> SESSION PLANET
                </span>
              </div>
            </div>
            <div className="wrap hero-foot">
              <a href="#product">
                <ArrowDown size={14} /> SCROLL TO EXPLORE
              </a>
              <span>01 — THE BOMVO UNIVERSE</span>
            </div>
          </section>
          <section className="section paper" id="product">
            <div className="wrap">
              <Eyebrow>01 / A different perspective</Eyebrow>
              <div className="section-intro">
                <h2>
                  From log lines
                  <br /> to <em>landmarks.</em>
                </h2>
                <p>
                  Agent logs tell you what happened one line at a time. When
                  several tasks and files change at once, it’s hard to see how
                  the work fits together. Bomvo gives that activity a place in a
                  world you can explore.
                </p>
              </div>
              <div className="concepts">
                <article>
                  <Globe2 />
                  <span>01 / SESSION</span>
                  <h3>One session, one planet.</h3>
                  <p>Every coding session has an island of its own.</p>
                </article>
                <article>
                  <House />
                  <span>02 / TASK</span>
                  <h3>Work becomes architecture.</h3>
                  <p>
                    Houses mark small tasks; office buildings mark larger ones.
                  </p>
                </article>
                <article>
                  <Layers3 />
                  <span>03 / CHANGE</span>
                  <h3>Changes shape the land.</h3>
                  <p>
                    Additions can expand the island, deletions can shrink it,
                    and edits don’t automatically add land.
                  </p>
                </article>
              </div>
            </div>
          </section>
          <section className="section workflow" id="how-it-works">
            <div className="wrap">
              <Eyebrow>02 / The workflow</Eyebrow>
              <div className="section-intro">
                <h2>
                  From a tool event
                  <br /> to a tiny town.
                </h2>
                <p>
                  Bomvo’s design turns reported activity and observable changes
                  into something you can navigate. It does not read an agent’s
                  hidden reasoning.
                </p>
              </div>
              <ol>
                {workflow.map(([name, text], i) => (
                  <li key={name}>
                    <span>0{i + 1}</span>
                    <h3>{name}</h3>
                    <p>{text}</p>
                    <ArrowUpRight size={19} />
                  </li>
                ))}
              </ol>
            </div>
          </section>
          <Showcase motion={motion} />
          <section className="section paper" id="features">
            <div className="wrap">
              <Eyebrow>04 / The roadmap</Eyebrow>
              <div className="section-intro">
                <h2>
                  A clearer view
                  <br /> of agent work.
                </h2>
                <p>
                  The 3D scene and example task inspector are available in this
                  demo. The capabilities below describe the planned product, not
                  features shipped with this site.
                </p>
              </div>
              <div className="feature-grid">
                {features.map(({ icon: Icon, name, text }) => (
                  <article key={name}>
                    <Icon size={22} />
                    <span>PLANNED</span>
                    <h3>{name}</h3>
                    <p>{text}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
          <section className="section principles">
            <div className="wrap principle-grid">
              <article>
                <Braces size={25} />
                <Eyebrow>05 / Compatibility</Eyebrow>
                <h2>Built around MCP.</h2>
                <p>
                  Bomvo is designed around the Model Context Protocol and
                  supported integrations, rather than one agent vendor.
                  Compatibility depends on what each agent or integration can
                  report. This site does not verify specific agents.
                </p>
              </article>
              <article>
                <LockKeyhole size={25} />
                <Eyebrow>06 / Local-first</Eyebrow>
                <h2>Your project stays yours.</h2>
                <p>
                  The core experience is designed to keep project activity on
                  your machine, with explicit project access and no hosted
                  service required to store that activity. Connected agents may
                  have their own data practices.
                </p>
              </article>
            </div>
          </section>
          <section className="section open-source" id="open-source">
            <div className="wrap source-inner">
              <div>
                <Eyebrow>07 / Open source</Eyebrow>
                <h2>Open by design.</h2>
                <p>
                  Bomvo uses the MIT License. Read the code, make it your own,
                  or help shape what comes next.
                </p>
              </div>
              <div className="source-links">
                <GitBranch size={27} />
                <Optional href={links.github}>GitHub</Optional>
                <Optional href={links.license}>MIT License</Optional>
              </div>
            </div>
          </section>
          <section className="closing" id="get-started">
            <div className="wrap closing-inner">
              <div>
                <Eyebrow>08 / Back to orbit</Eyebrow>
                <h2>
                  What will your
                  <br /> agents <em>build?</em>
                </h2>
                <p>Take one more look around the Bomvo universe.</p>
                <div className="actions">
                  <Button href={links.installation || "#showcase"}>
                    {links.installation ? "Get started" : "Explore the demo"}{" "}
                    <ArrowRight size={17} />
                  </Button>
                  {links.github && (
                    <Button href={links.github} secondary>
                      View on GitHub <ArrowUpRight size={17} />
                    </Button>
                  )}
                </div>
              </div>
              <img src={art} loading="lazy" alt="" />
            </div>
          </section>
        </main>
      </div>
      <footer id="documentation">
        <div className="wrap footer-inner">
          <div>
            <Brand />
            <p>An open-source field guide to agent work.</p>
          </div>
          <div className="footer-links">
            <a href="#product">Product</a>
            <Optional href={links.github}>GitHub</Optional>
            <Optional href={links.documentation}>Documentation</Optional>
            <Optional href={links.installation}>Installation</Optional>
            <Optional href={links.license}>License</Optional>
            {links.community && (
              <Optional href={links.community}>Community</Optional>
            )}
          </div>
        </div>
        <div className="wrap footer-bottom">
          <span>© BOMVO · MIT LICENSE</span>
          <a href="#top">
            BACK TO TOP <ArrowUpRight size={13} />
          </a>
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
