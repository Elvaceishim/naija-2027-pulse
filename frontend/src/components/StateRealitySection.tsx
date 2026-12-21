import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronRight, Search } from "lucide-react";
import {
  GEOPOLITICAL_ZONES,
  type StatePulseItem,
  describeMonthMove,
  formatNairaBasket,
  formatSentiment,
  formatSigned,
  getMoodVerdict,
  isNbsMetrics,
} from "../api";
import { SPRING_CRITICALLY_DAMPED } from "../physics";

interface StateRealitySectionProps {
  states: StatePulseItem[];
  selectedStateName: string | null;
  onInspectState: (item: StatePulseItem) => void;
}

type ViewMode = "browse" | "chart";
type SortKey =
  | "post_count"
  | "avg_economic_sentiment"
  | "food_yoy_pct"
  | "food_mom_pct"
  | "energy_mom_nov_2026_pct";

interface ScatterDatum {
  state: string;
  post_count: number;
  avg_economic_sentiment: number;
  food_yoy_pct: number;
  food_mom_pct: number;
  energy_mom_nov_2026_pct: number;
  isNational: boolean;
  label: string;
  raw: StatePulseItem;
}

const LABELED_STATES = new Set(["Adamawa", "Lagos", "FCT", "Kano", "Delta", "National"]);

export function StateRealitySection({
  states,
  selectedStateName,
  onInspectState,
}: StateRealitySectionProps) {
  const prefersReducedMotion = useReducedMotion();
  // Default to the plain-English state browser so everyday voters immediately find their state
  const [viewMode, setViewMode] = useState<ViewMode>("browse");
  const [includeNeutral, setIncludeNeutral] = useState(false);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("post_count");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const zoneSummaries = useMemo(() => {
    return GEOPOLITICAL_ZONES.map((zone) => {
      const members = states.filter((s) => s.zone === zone);
      const nbsMembers = members.filter((s) => isNbsMetrics(s.nbs_nov_2026));
      const avgFoodYoy =
        nbsMembers.length > 0
          ? nbsMembers.reduce(
              (acc, s) => acc + (isNbsMetrics(s.nbs_nov_2026) ? s.nbs_nov_2026.food_yoy_pct : 0),
              0
            ) / nbsMembers.length
          : 0;
      const avgFoodIdx =
        nbsMembers.length > 0
          ? nbsMembers.reduce(
              (acc, s) =>
                acc +
                (isNbsMetrics(s.nbs_nov_2026) ? (s.nbs_nov_2026.food_index_nov_2026 ?? 100) : 100),
              0
            ) / nbsMembers.length
          : 100;
      const totalPosts = members.reduce((acc, s) => acc + s.post_count, 0);
      return {
        zone,
        stateCount: members.length,
        avgFoodYoy,
        avgFoodIdx,
        totalPosts,
      };
    });
  }, [states]);

  const nationalItem = useMemo(
    () => states.find((s) => s.state.toLowerCase() === "national"),
    [states]
  );

  const adamawa = useMemo(
    () => states.find((s) => s.state.toLowerCase() === "adamawa"),
    [states]
  );
  const lagos = useMemo(
    () => states.find((s) => s.state.toLowerCase() === "lagos"),
    [states]
  );

  const scatterData = useMemo<ScatterDatum[]>(() => {
    return states
      .filter((s) => isNbsMetrics(s.nbs_nov_2026) && s.post_count > 0)
      .filter((s) => includeNeutral || s.avg_economic_sentiment !== 0)
      .map((s) => {
        const nbs = s.nbs_nov_2026;
        if (!isNbsMetrics(nbs)) return null;
        const isNational = s.state.toLowerCase() === "national";
        return {
          state: s.state,
          post_count: s.post_count,
          avg_economic_sentiment: s.avg_economic_sentiment,
          food_yoy_pct: nbs.food_yoy_pct,
          food_mom_pct: nbs.food_mom_pct,
          energy_mom_nov_2026_pct: nbs.energy_mom_nov_2026_pct,
          isNational,
          label: LABELED_STATES.has(s.state) ? s.state : "",
          raw: s,
        };
      })
      .filter((d): d is ScatterDatum => d !== null);
  }, [states, includeNeutral]);

  const stateScatterPoints = useMemo(
    () => scatterData.filter((d) => !d.isNational),
    [scatterData]
  );
  const nationalScatterPoints = useMemo(
    () => scatterData.filter((d) => d.isNational),
    [scatterData]
  );

  const filteredStates = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = states.filter((s) => {
      if (selectedZone && s.zone !== selectedZone) return false;
      if (q && !s.state.toLowerCase().includes(q) && !(s.zone ?? "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const getVal = (item: StatePulseItem, key: SortKey): number => {
      if (key === "post_count") return item.post_count;
      if (key === "avg_economic_sentiment") return item.avg_economic_sentiment;
      if (!isNbsMetrics(item.nbs_nov_2026)) return -999;
      return item.nbs_nov_2026[key] ?? -999;
    };

    return [...list].sort((a, b) => {
      const diff = getVal(a, sortKey) - getVal(b, sortKey);
      return sortDir === "desc" ? -diff : diff;
    });
  }, [states, query, selectedZone, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir(key === "avg_economic_sentiment" ? "asc" : "desc");
    }
  };

  const nationalFoodYoy =
    nationalItem && isNbsMetrics(nationalItem.nbs_nov_2026)
      ? nationalItem.nbs_nov_2026.food_yoy_pct
      : 17.94;
  const nationalSentiment = nationalItem ? nationalItem.avg_economic_sentiment : -0.538;

  return (
    <section
      id="states"
      aria-labelledby="states-heading"
      className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10 lg:py-20"
    >
      {/* Section Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h2 id="states-heading" className="type-h2 m-0" style={{ color: "var(--text)" }}>
            How prices and mood look in your state
          </h2>
          <p className="type-lead mt-2 mb-0">
            Find your state below to see what a ₦10,000 food basket costs today and how
            people there feel ahead of the election.
          </p>
        </div>

        {/* Segmented control: voter-first list vs analyst chart */}
        <div
          role="tablist"
          aria-label="State view format"
          className="ledger-well inline-flex self-start p-1"
        >
          {(
            [
              { id: "browse", label: `Check your state (${states.length})` },
              { id: "chart", label: "Analyst chart" },
            ] as const
          ).map((tab) => {
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setViewMode(tab.id)}
                className="pressable relative z-10 min-h-[44px] rounded-[var(--radius-sm)] px-4 text-[0.875rem] font-medium"
                style={{ color: active ? "var(--text)" : "var(--text-muted)" }}
              >
                {active && (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : "state-view-pill"}
                    transition={
                      prefersReducedMotion ? { duration: 0.15 } : SPRING_CRITICALLY_DAMPED
                    }
                    className="absolute inset-0 -z-10 rounded-[var(--radius-sm)]"
                    style={{
                      backgroundColor: "var(--surface)",
                      boxShadow:
                        "0 1px 3px rgba(15, 27, 38, 0.08), 0 0 0 1px var(--line-subtle)",
                    }}
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Two Plain-English State Stories: Adamawa vs Lagos */}
      {(adamawa || lagos) && (
        <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {adamawa && isNbsMetrics(adamawa.nbs_nov_2026) && (
            <button
              type="button"
              onClick={() => onInspectState(adamawa)}
              className="pressable ledger-card group flex flex-col justify-between p-5 text-left sm:p-6 lg:col-span-7"
              style={{
                boxShadow:
                  selectedStateName === adamawa.state
                    ? "0 0 0 2px var(--accent)"
                    : undefined,
              }}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display m-0 text-[1.5rem] leading-tight font-medium tracking-[-0.02em]">
                    Adamawa has Nigeria’s steepest food rise
                  </h3>
                  <p className="type-body mt-2 mb-0" style={{ color: "var(--text-muted)" }}>
                    Food prices in Adamawa rose{" "}
                    <strong className="font-semibold tabular-nums" style={{ color: "var(--text)" }}>
                      {adamawa.nbs_nov_2026.food_yoy_pct.toFixed(1)}% in one year
                    </strong>{" "}
                    and jumped{" "}
                    <strong className="font-semibold tabular-nums" style={{ color: "var(--danger)" }}>
                      {adamawa.nbs_nov_2026.food_mom_pct.toFixed(1)}% in November alone
                    </strong>
                    . People speaking from Adamawa report the hardest mood in our dataset.
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] transition-colors group-hover:bg-[var(--accent-soft)]"
                  style={{ color: "var(--accent)" }}
                >
                  <ArrowUpRight size={18} strokeWidth={2} />
                </span>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-4 pt-2 tabular-nums">
                <div>
                  <span className="type-caption block">Public mood</span>
                  <span
                    className="mt-0.5 block text-[1.125rem] font-semibold"
                    style={{ color: "var(--danger)" }}
                  >
                    {getMoodVerdict(adamawa.avg_economic_sentiment).label}
                  </span>
                </div>
                <div>
                  <span className="type-caption block">₦10k food now</span>
                  <span className="mt-0.5 block text-[1.125rem] font-semibold">
                    {formatNairaBasket(adamawa.nbs_nov_2026.food_index_nov_2026)}
                  </span>
                </div>
                <div>
                  <span className="type-caption block">November change</span>
                  <span
                    className="mt-0.5 block text-[1.125rem] font-semibold"
                    style={{ color: "var(--danger)" }}
                  >
                    {formatSigned(adamawa.nbs_nov_2026.food_mom_pct, 1, "%")}
                  </span>
                </div>
              </div>
            </button>
          )}

          {lagos && isNbsMetrics(lagos.nbs_nov_2026) && (
            <button
              type="button"
              onClick={() => onInspectState(lagos)}
              className="pressable ledger-card group flex flex-col justify-between p-5 text-left sm:p-6 lg:col-span-5"
              style={{
                boxShadow:
                  selectedStateName === lagos.state
                    ? "0 0 0 2px var(--accent)"
                    : undefined,
              }}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display m-0 text-[1.5rem] leading-tight font-medium tracking-[-0.02em]">
                    Lagos still feels tight despite a food dip
                  </h3>
                  <p className="type-body mt-2 mb-0" style={{ color: "var(--text-muted)" }}>
                    Food dipped{" "}
                    <strong className="font-semibold tabular-nums" style={{ color: "var(--accent)" }}>
                      {Math.abs(lagos.nbs_nov_2026.food_mom_pct).toFixed(1)}% in November
                    </strong>
                    , yet Lagos residents still say life feels hard because food is{" "}
                    {lagos.nbs_nov_2026.food_yoy_pct.toFixed(1)}% above last year and fuel
                    and power climbed another{" "}
                    {lagos.nbs_nov_2026.energy_mom_nov_2026_pct.toFixed(1)}%.
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] transition-colors group-hover:bg-[var(--accent-soft)]"
                  style={{ color: "var(--accent)" }}
                >
                  <ArrowUpRight size={18} strokeWidth={2} />
                </span>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-4 pt-2 tabular-nums">
                <div>
                  <span className="type-caption block">Public mood</span>
                  <span
                    className="mt-0.5 block text-[1.125rem] font-semibold"
                    style={{ color: "var(--danger)" }}
                  >
                    {getMoodVerdict(lagos.avg_economic_sentiment).label}
                  </span>
                </div>
                <div>
                  <span className="type-caption block">₦10k food now</span>
                  <span className="mt-0.5 block text-[1.125rem] font-semibold">
                    {formatNairaBasket(lagos.nbs_nov_2026.food_index_nov_2026)}
                  </span>
                </div>
                <div>
                  <span className="type-caption block">Voices heard</span>
                  <span className="mt-0.5 block text-[1.125rem] font-semibold">
                    {lagos.post_count}
                  </span>
                </div>
              </div>
            </button>
          )}
        </div>
      )}

      {/* 6 Geopolitical Zones Comparison Strip — click any region to filter */}
      <div className="mt-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="type-h3 m-0">Compare Nigeria’s six regions</h3>
          <span className="type-caption">
            {selectedZone
              ? `Filtering table by ${selectedZone} — click again to show all states`
              : "Tap any region to filter the state list below"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {zoneSummaries.map((z) => {
            const active = selectedZone === z.zone;
            return (
              <button
                key={z.zone}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedZone((prev) => (prev === z.zone ? null : z.zone));
                  setViewMode("browse");
                }}
                className="pressable ledger-card flex flex-col justify-between p-3.5 text-left tabular-nums"
                style={{
                  backgroundColor: active ? "var(--accent)" : "var(--surface)",
                  color: active ? "#FFFFFF" : "var(--text)",
                  boxShadow: active ? "0 2px 10px rgba(11, 110, 79, 0.2)" : undefined,
                }}
              >
                <span className="text-[0.875rem] font-semibold leading-snug">{z.zone}</span>
                <span
                  className="mt-2 block text-[1.125rem] font-semibold"
                  style={{ color: active ? "#FFFFFF" : "var(--text)" }}
                >
                  {formatNairaBasket(z.avgFoodIdx)}
                </span>
                <span
                  className="mt-0.5 block text-[0.75rem]"
                  style={{ color: active ? "rgba(255,255,255,0.88)" : "var(--text-muted)" }}
                >
                  Food +{z.avgFoodYoy.toFixed(1)}% ({z.totalPosts} posts)
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Panel: Plain-English State Table OR Analyst Scatter Chart */}
      <div className="ledger-card mt-6 p-5 sm:p-6">
        {viewMode === "browse" ? (
          <div>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="w-full max-w-xs">
                <label
                  htmlFor="state-filter-input"
                  className="mb-1.5 block text-[0.875rem] font-medium"
                  style={{ color: "var(--text)" }}
                >
                  Find your state
                </label>
                <div className="relative">
                  <Search
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <input
                    id="state-filter-input"
                    type="search"
                    inputMode="search"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Type Lagos, Adamawa, Kano…"
                    className="min-h-[44px] w-full rounded-[var(--radius-sm)] border py-2 pr-3 pl-9 text-[0.9375rem]"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--line)",
                      color: "var(--text)",
                    }}
                  />
                </div>
              </div>
              <p className="type-caption m-0 tabular-nums">
                Showing {filteredStates.length} of {states.length} places. Tap any row to
                see full price details.
              </p>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left tabular-nums">
                <thead>
                  <tr
                    className="border-b text-[0.8125rem] font-medium"
                    style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}
                  >
                    <th className="py-3 pr-4">State</th>
                    {(
                      [
                        { key: "avg_economic_sentiment", label: "Public mood" },
                        { key: "food_yoy_pct", label: "Food rise (1 yr)" },
                        { key: "food_mom_pct", label: "Food in Nov" },
                        { key: "energy_mom_nov_2026_pct", label: "Fuel & power (Nov)" },
                        { key: "post_count", label: "Posts" },
                      ] as const
                    ).map((col) => {
                      const active = sortKey === col.key;
                      return (
                        <th
                          key={col.key}
                          aria-sort={
                            active
                              ? sortDir === "desc"
                                ? "descending"
                                : "ascending"
                              : "none"
                          }
                          className="py-2 pr-4"
                        >
                          <button
                            type="button"
                            onClick={() => handleSort(col.key)}
                            className="pressable inline-flex min-h-[40px] items-center gap-1 font-medium"
                            style={{ color: active ? "var(--text)" : "var(--text-muted)" }}
                          >
                            {col.label}
                            {active &&
                              (sortDir === "desc" ? (
                                <ArrowDown size={13} aria-hidden="true" />
                              ) : (
                                <ArrowUp size={13} aria-hidden="true" />
                              ))}
                          </button>
                        </th>
                      );
                    })}
                    <th className="py-3 pr-4">₦10k food now</th>
                    <th className="py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStates.map((item) => {
                    const nbs = isNbsMetrics(item.nbs_nov_2026) ? item.nbs_nov_2026 : null;
                    const mood = getMoodVerdict(item.avg_economic_sentiment);
                    const isSelected = selectedStateName === item.state;
                    return (
                      <tr
                        key={item.state}
                        tabIndex={0}
                        role="button"
                        onClick={() => onInspectState(item)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onInspectState(item);
                          }
                        }}
                        className="cursor-pointer border-b text-[0.9375rem] transition-colors hover:bg-[var(--bg)]"
                        style={{
                          borderColor: "var(--line-subtle)",
                          backgroundColor: isSelected ? "var(--accent-soft)" : undefined,
                        }}
                      >
                        <td className="py-3.5 pr-4 font-medium">
                          {item.state === "National" ? "All Nigeria" : item.state}
                          {item.state === "National" && (
                            <span
                              className="ml-2 text-[0.75rem] font-normal"
                              style={{ color: "var(--text-muted)" }}
                            >
                              (No state named)
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4">
                          {item.post_count === 0 ? (
                            <span style={{ color: "var(--text-muted)" }}>No posts yet</span>
                          ) : (
                            <span
                              className="font-medium"
                              style={{
                                color:
                                  mood.tone === "danger"
                                    ? "var(--danger)"
                                    : mood.tone === "accent"
                                      ? "var(--accent)"
                                      : "var(--text-muted)",
                              }}
                            >
                              {mood.label}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 font-medium">
                          {nbs ? `+${nbs.food_yoy_pct.toFixed(1)}%` : "—"}
                        </td>
                        <td
                          className="py-3.5 pr-4"
                          style={{
                            color: nbs
                              ? nbs.food_mom_pct < 0
                                ? "var(--accent)"
                                : nbs.food_mom_pct > 5
                                  ? "var(--danger)"
                                  : "var(--text)"
                              : "var(--text-muted)",
                          }}
                        >
                          {nbs ? describeMonthMove(nbs.food_mom_pct) : "—"}
                        </td>
                        <td className="py-3.5 pr-4">
                          {nbs ? formatSigned(nbs.energy_mom_nov_2026_pct, 1, "%") : "—"}
                        </td>
                        <td className="py-3.5 pr-4">{item.post_count}</td>
                        <td className="py-3.5 pr-4 font-medium">
                          {nbs ? formatNairaBasket(nbs.food_index_nov_2026) : "—"}
                        </td>
                        <td className="py-3.5 text-right">
                          <span
                            className="inline-flex items-center gap-1 text-[0.8125rem] font-medium"
                            style={{ color: "var(--accent)" }}
                          >
                            See full view
                            <ChevronRight size={15} aria-hidden="true" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredStates.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-8 text-center text-[0.9375rem]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        No state matches “{query}”. Clear the search box to see every state.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="type-h3 m-0">
                  Comparing food price rises with public mood across states
                </h3>
                <p className="type-caption mt-1 mb-0">
                  How to read this chart: states further right had higher food price rises;
                  states lower down have harder public mood. Tap any circle to open that
                  state.
                </p>
              </div>
              <label className="pressable inline-flex min-h-[44px] items-center gap-2.5 text-[0.875rem]">
                <input
                  type="checkbox"
                  checked={includeNeutral}
                  onChange={(e) => setIncludeNeutral(e.target.checked)}
                  className="h-4 w-4 accent-[#0B6E4F]"
                />
                <span>Show states with quiet mood too</span>
              </label>
            </div>

            <div className="mt-6 h-[340px] w-full sm:h-[400px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 20, right: 28, bottom: 26, left: 6 }}>
                  <CartesianGrid stroke="#DCE4EC" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="food_yoy_pct"
                    name="Food rise (1 yr)"
                    unit="%"
                    domain={[6, 32]}
                    tick={{ fill: "#445668", fontSize: 12 }}
                    stroke="#CBD6E1"
                    label={{
                      value: "Food price rise over 1 year (%)",
                      position: "insideBottom",
                      offset: -16,
                      fill: "#445668",
                      fontSize: 12,
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="avg_economic_sentiment"
                    name="Public mood"
                    domain={[-1, 0.1]}
                    ticks={[-1, -0.75, -0.5, -0.25, 0]}
                    tick={{ fill: "#445668", fontSize: 12 }}
                    stroke="#CBD6E1"
                    tickFormatter={(v: number) =>
                      v === -1 ? "Hardest" : v === 0 ? "Mixed" : formatSentiment(v)
                    }
                    label={{
                      value: "Public mood",
                      angle: -90,
                      position: "insideLeft",
                      offset: 8,
                      fill: "#445668",
                      fontSize: 12,
                    }}
                  />
                  <ZAxis type="number" dataKey="post_count" range={[90, 560]} name="Posts" />
                  <ReferenceLine
                    x={nationalFoodYoy}
                    stroke="#1D4E89"
                    strokeDasharray="4 4"
                    label={{
                      value: `Nigeria average ${nationalFoodYoy.toFixed(1)}%`,
                      position: "insideTopRight",
                      fill: "#1D4E89",
                      fontSize: 11,
                    }}
                  />
                  <ReferenceLine
                    y={nationalSentiment}
                    stroke="#445668"
                    strokeDasharray="4 4"
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: "3 3", stroke: "#445668" }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as ScatterDatum;
                      const mood = getMoodVerdict(d.avg_economic_sentiment);
                      return (
                        <div
                          className="rounded-[var(--radius-md)] p-3 text-[0.8125rem] tabular-nums"
                          style={{
                            backgroundColor: "var(--surface)",
                            boxShadow:
                              "0 8px 24px rgba(15, 27, 38, 0.14), 0 0 0 1px var(--line)",
                            color: "var(--text)",
                          }}
                        >
                          <div className="font-semibold">
                            {d.state} ({d.post_count} {d.post_count === 1 ? "post" : "posts"})
                          </div>
                          <div className="mt-1 space-y-0.5" style={{ color: "var(--text-muted)" }}>
                            <div>
                              Public mood:{" "}
                              <strong style={{ color: "var(--danger)" }}>{mood.label}</strong> (
                              {formatSentiment(d.avg_economic_sentiment)})
                            </div>
                            <div>
                              Food rise (1 yr):{" "}
                              <strong style={{ color: "var(--text)" }}>
                                +{d.food_yoy_pct.toFixed(1)}%
                              </strong>
                            </div>
                            <div>
                              Food in Nov:{" "}
                              <strong style={{ color: "var(--text)" }}>
                                {describeMonthMove(d.food_mom_pct)}
                              </strong>
                            </div>
                            <div>
                              Fuel & power in Nov:{" "}
                              <strong style={{ color: "var(--text)" }}>
                                {formatSigned(d.energy_mom_nov_2026_pct, 1, "%")}
                              </strong>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter
                    name="States"
                    data={stateScatterPoints}
                    fill="#B91C3C"
                    fillOpacity={0.82}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                    className="cursor-pointer"
                    onClick={(node: ScatterDatum & { payload?: ScatterDatum }) => {
                      const target = node?.raw ?? node?.payload?.raw;
                      if (target) onInspectState(target);
                    }}
                  >
                    <LabelList
                      dataKey="label"
                      position="top"
                      offset={10}
                      style={{ fill: "#0F1B26", fontSize: 12, fontWeight: 500 }}
                    />
                  </Scatter>
                  <Scatter
                    name="All Nigeria"
                    data={nationalScatterPoints}
                    fill="#0B6E4F"
                    fillOpacity={0.9}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                    className="cursor-pointer"
                    onClick={(node: ScatterDatum & { payload?: ScatterDatum }) => {
                      const target = node?.raw ?? node?.payload?.raw;
                      if (target) onInspectState(target);
                    }}
                  >
                    <LabelList
                      dataKey="label"
                      position="top"
                      offset={12}
                      style={{ fill: "#0B6E4F", fontSize: 12, fontWeight: 600 }}
                    />
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
