import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import {
  type SummaryResponse,
  type StatePulseItem,
  formatNairaBasket,
  formatSentiment,
  formatSigned,
  getMoodVerdict,
} from "../api";
import { SPRING_CRITICALLY_DAMPED } from "../physics";

interface RealityGapHeroProps {
  summary: SummaryResponse;
  nationalState?: StatePulseItem;
  onInspectState: (state: StatePulseItem) => void;
}

interface PriceCheckItem {
  id: string;
  label: string;
  timeframe: string;
  value: number;
  plainHeadline: string;
  plainDetail: string;
}

export function RealityGapHero({
  summary,
  nationalState,
  onInspectState,
}: RealityGapHeroProps) {
  const prefersReducedMotion = useReducedMotion();
  const nbs = summary.nbs_national_baseline;
  const mood = getMoodVerdict(summary.avg_economic_sentiment);

  const priceChecks: PriceCheckItem[] = useMemo(
    () => [
      {
        id: "headline",
        label: "All prices",
        timeframe: "vs. last year",
        value: nbs.all_items_yoy_pct,
        plainHeadline: `Prices are ${nbs.all_items_yoy_pct.toFixed(1)}% higher than a year ago`,
        plainDetail: `Even though official inflation slowed down, a ₦10,000 basket from 2024 now costs ${formatNairaBasket(nbs.all_items_index_nov_2026)} nationwide.`,
      },
      {
        id: "food",
        label: "Food",
        timeframe: "vs. last year",
        value: nbs.food_yoy_pct,
        plainHeadline: `Food costs ${nbs.food_yoy_pct.toFixed(1)}% more than last year`,
        plainDetail: `A ₦10,000 bag of staple foods from 2024 now costs ${formatNairaBasket(nbs.food_index_nov_2026)} — the top daily worry for voters.`,
      },
      {
        id: "energy",
        label: "Fuel & power",
        timeframe: "in Nov alone",
        value: nbs.energy_mom_nov_2026_pct,
        plainHeadline: `Fuel & power jumped ${nbs.energy_mom_nov_2026_pct.toFixed(1)}% in one month`,
        plainDetail:
          "That sudden November jump in energy costs immediately hit transport fares and generator bills.",
      },
      {
        id: "goods",
        label: "Shop goods",
        timeframe: "in Nov alone",
        value: nbs.goods_mom_nov_2026_pct,
        plainHeadline: `Everyday goods rose ${nbs.goods_mom_nov_2026_pct.toFixed(1)}% in November`,
        plainDetail:
          "Soap, household items, and everyday shop goods climbed faster than wages in November.",
      },
      {
        id: "farm",
        label: "Farm crops",
        timeframe: "in Nov alone",
        value: nbs.farm_produce_mom_nov_2026_pct,
        plainHeadline: `Farm produce rose ${nbs.farm_produce_mom_nov_2026_pct.toFixed(1)}% in November`,
        plainDetail:
          "Fresh crops reversed October’s small dip and moved upward again heading into December.",
      },
    ],
    [nbs]
  );

  const [selectedId, setSelectedId] = useState<string>("food");
  const activeCheck = priceChecks.find((b) => b.id === selectedId) ?? priceChecks[0];

  const mobilized = summary.voter_intent_breakdown.mobilized ?? 0;
  const apathetic = summary.voter_intent_breakdown.apathetic ?? 0;
  const mobilizationRatio = apathetic > 0 ? (mobilized / apathetic).toFixed(1) : "—";

  // Map -1..+1 sentiment onto a simple 0..100% physical gauge
  const sentimentPosPct = Math.min(
    100,
    Math.max(0, ((summary.avg_economic_sentiment + 1) / 2) * 100)
  );
  const isOneMonth = activeCheck.timeframe === "in Nov alone";
  const barScaleMax = isOneMonth ? 6 : 30;
  const barFillPct = Math.min(100, Math.max(8, (Math.abs(activeCheck.value) / barScaleMax) * 100));

  return (
    <section
      id="reality-gap"
      aria-labelledby="hero-heading"
      className="mx-auto max-w-[1440px] px-4 pb-16 pt-8 sm:px-6 md:pt-12 lg:px-10 lg:pb-24"
    >
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left 7 columns: Clear voter-first headline & plain summary */}
        <div className="lg:col-span-7">
          <h1 id="hero-heading" className="type-display m-0" style={{ color: "var(--text)" }}>
            Official inflation slowed to{" "}
            <span className="reality-mark tabular-nums">
              {nbs.all_items_yoy_pct.toFixed(1)}%
            </span>
            , yet Nigerians say life still{" "}
            <span className="reality-mark-strain">{mood.label.toLowerCase()}</span>.
          </h1>

          <p className="type-lead mt-5 mb-0">
            We listened to{" "}
            <strong className="font-semibold tabular-nums" style={{ color: "var(--text)" }}>
              {summary.total_posts_analyzed.toLocaleString()}
            </strong>{" "}
            everyday public posts across YouTube, Nairaland, and X and placed them side by
            side with Nigeria’s official November 2026 price report. Even where official
            inflation cooled, families still feel squeezed at the market — and frustration is
            pushing people to vote on January 16, 2027.
          </p>

          {/* 3 plain-English takeaways */}
          <dl className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3 sm:gap-8">
            <div className="flex flex-col">
              <dt className="type-caption">₦10,000 food basket (2024)</dt>
              <dd
                className="font-display mt-1 text-[2rem] leading-[1.05] font-medium tracking-[-0.02em] tabular-nums"
                style={{ color: "var(--danger)" }}
              >
                {formatNairaBasket(nbs.food_index_nov_2026)}
              </dd>
              <dd className="type-caption mt-1">
                What that same 2024 basket of food costs in November 2026
              </dd>
            </div>

            <div className="flex flex-col">
              <dt className="type-caption">Ready to vote vs. staying home</dt>
              <dd
                className="font-display mt-1 text-[2rem] leading-[1.05] font-medium tracking-[-0.02em] tabular-nums"
                style={{ color: "var(--accent)" }}
              >
                {mobilizationRatio} to 1
              </dd>
              <dd className="type-caption mt-1 tabular-nums">
                {mobilized} people urging votes versus {apathetic} saying voting won’t help
              </dd>
            </div>

            <div className="flex flex-col">
              <dt className="type-caption">Public conversations read</dt>
              <dd className="font-display mt-1 text-[2rem] leading-[1.05] font-medium tracking-[-0.02em] tabular-nums">
                {summary.total_posts_analyzed.toLocaleString()}
              </dd>
              <dd className="type-caption mt-1">
                From YouTube, Nairaland, and X (including {summary.sarcastic_posts} sarcastic jokes caught)
              </dd>
            </div>
          </dl>
        </div>

        {/* Right 5 columns: Plain-English Price vs. Public Mood Card */}
        <aside
          aria-label="Official prices compared with public mood"
          className="ledger-card p-5 sm:p-6 lg:col-span-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="type-h3 m-0" style={{ color: "var(--text)" }}>
                Official report vs. how people feel
              </h2>
              <p className="type-caption mt-1 mb-0">
                Tap any category to see what official prices did in November 2026.
              </p>
            </div>
            {nationalState && (
              <button
                type="button"
                onClick={() => onInspectState(nationalState)}
                className="pressable inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-[var(--radius-sm)] px-2.5 text-[0.8125rem] font-medium"
                style={{ color: "var(--accent)", backgroundColor: "var(--accent-soft)" }}
              >
                Nigeria details
                <ArrowUpRight size={14} strokeWidth={2.2} aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Interactive category switcher */}
          <div
            role="tablist"
            aria-label="Price categories"
            className="ledger-well mt-4 grid grid-cols-2 gap-1 p-1 sm:grid-cols-3"
          >
            {priceChecks.map((item) => {
              const selected = item.id === activeCheck.id;
              return (
                <button
                  key={item.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setSelectedId(item.id)}
                  className="pressable relative z-10 min-h-[44px] rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-[0.8125rem] font-medium leading-tight"
                  style={{
                    color: selected ? "var(--text)" : "var(--text-muted)",
                  }}
                >
                  {selected && (
                    <motion.span
                      layoutId={prefersReducedMotion ? undefined : "hero-benchmark-pill"}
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
                  <span className="block">{item.label}</span>
                  <span className="mt-0.5 block text-[0.75rem] font-semibold tabular-nums">
                    {item.timeframe === "in Nov alone"
                      ? formatSigned(item.value, 1, "%")
                      : `+${item.value.toFixed(1)}%`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Official price change readout */}
          <div className="mt-5 space-y-5">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[0.9375rem] font-semibold" style={{ color: "var(--text)" }}>
                  {activeCheck.plainHeadline}
                </span>
              </div>
              <div
                className="mt-2 h-2.5 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: "var(--surface-muted)" }}
              >
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: "var(--signal-blue)" }}
                  initial={false}
                  animate={{ width: `${barFillPct}%` }}
                  transition={
                    prefersReducedMotion ? { duration: 0.15 } : SPRING_CRITICALLY_DAMPED
                  }
                />
              </div>
              <p className="type-caption mt-2 mb-0">{activeCheck.plainDetail}</p>
            </div>

            {/* Public Mood Gauge in plain language */}
            <div className="rounded-[var(--radius-md)] p-3.5" style={{ backgroundColor: "var(--bg)" }}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[0.875rem] font-medium" style={{ color: "var(--text)" }}>
                  Everyday public mood on the economy
                </span>
                <span
                  className="text-[1rem] font-semibold"
                  style={{ color: "var(--danger)" }}
                >
                  {mood.label}
                </span>
              </div>

              <div
                className="relative mt-3 h-3 rounded-full"
                style={{ backgroundColor: "var(--surface-muted)" }}
              >
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-1/2 w-[2px] -translate-x-1/2"
                  style={{ backgroundColor: "var(--line)" }}
                />
                <motion.span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 rounded-full"
                  style={{
                    backgroundColor: "var(--danger)",
                    left: `${Math.min(50, sentimentPosPct)}%`,
                    width: `${Math.abs(50 - sentimentPosPct)}%`,
                  }}
                  initial={false}
                  animate={{
                    left: `${Math.min(50, sentimentPosPct)}%`,
                    width: `${Math.abs(50 - sentimentPosPct)}%`,
                  }}
                  transition={
                    prefersReducedMotion ? { duration: 0.15 } : SPRING_CRITICALLY_DAMPED
                  }
                />
                <motion.span
                  aria-hidden="true"
                  className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    backgroundColor: "var(--surface)",
                    border: "2.5px solid var(--danger)",
                    boxShadow: "0 1px 4px rgba(15, 27, 38, 0.22)",
                  }}
                  initial={false}
                  animate={{ left: `${sentimentPosPct}%` }}
                  transition={
                    prefersReducedMotion ? { duration: 0.15 } : SPRING_CRITICALLY_DAMPED
                  }
                />
              </div>

              <div
                className="mt-1.5 flex justify-between text-[0.75rem]"
                style={{ color: "var(--text-muted)" }}
              >
                <span>Very hard</span>
                <span>Mixed</span>
                <span>Relieved</span>
              </div>
              <p className="type-caption mt-2 mb-0 tabular-nums">
                Score: {formatSentiment(summary.avg_economic_sentiment)} (where −1.00 is
                hardest and +1.00 is easiest).
              </p>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
