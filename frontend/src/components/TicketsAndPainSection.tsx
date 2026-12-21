import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  type SummaryResponse,
  type TicketPulseItem,
  PAIN_POINT_META,
  TICKET_META,
  formatSentiment,
  formatSigned,
  getMoodVerdict,
} from "../api";
import { SPRING_CRITICALLY_DAMPED } from "../physics";

interface TicketsAndPainSectionProps {
  summary: SummaryResponse;
  tickets: TicketPulseItem[];
}

type TicketMetric = "mentions" | "sentiment";

export function TicketsAndPainSection({ summary, tickets }: TicketsAndPainSectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const [ticketMetric, setTicketMetric] = useState<TicketMetric>("mentions");

  const painEntries = useMemo(
    () => Object.entries(summary.top_economic_pain_points),
    [summary.top_economic_pain_points]
  );

  const [focusedPainKey, setFocusedPainKey] = useState<string>(
    painEntries[0]?.[0] ?? "food_prices"
  );

  const maxMentions = useMemo(
    () => Math.max(1, ...tickets.map((t) => t.mentions)),
    [tickets]
  );

  const maxPainCount = useMemo(
    () => Math.max(1, ...painEntries.map(([, count]) => count)),
    [painEntries]
  );

  const totalPainMentions = useMemo(
    () => painEntries.reduce((acc, [, c]) => acc + c, 0),
    [painEntries]
  );

  const mobilized = summary.voter_intent_breakdown.mobilized ?? 0;
  const apathetic = summary.voter_intent_breakdown.apathetic ?? 0;
  const unstated = summary.voter_intent_breakdown.unstated ?? 0;
  const fearViolence = summary.voter_intent_breakdown.fear_violence ?? 0;
  const totalIntent = Math.max(1, mobilized + apathetic + unstated + fearViolence);

  const nbs = summary.nbs_national_baseline;
  const activePainMeta = PAIN_POINT_META[focusedPainKey] ?? PAIN_POINT_META.food_prices;
  const activeNbsVal = Number(nbs[activePainMeta.nbsKey] ?? 0);

  return (
    <>
      {/* SECTION: Presidential Candidates */}
      <section
        id="tickets"
        aria-labelledby="tickets-heading"
        className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10 lg:py-20"
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h2 id="tickets-heading" className="type-h2 m-0">
              How voters talk about the 2027 candidates
            </h2>
            <p className="type-lead mt-2 mb-0">
              See which candidates come up most often, how many posts urge people to vote,
              and how tough the economic mood is in each conversation.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Candidate comparison view"
            className="ledger-well inline-flex self-start p-1"
          >
            {(
              [
                { id: "mentions", label: "Mentions and readiness to vote" },
                { id: "sentiment", label: "Economic mood" },
              ] as const
            ).map((tab) => {
              const active = ticketMetric === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setTicketMetric(tab.id)}
                  className="pressable relative z-10 min-h-[44px] rounded-[var(--radius-sm)] px-4 text-[0.875rem] font-medium"
                  style={{ color: active ? "var(--text)" : "var(--text-muted)" }}
                >
                  {active && (
                    <motion.span
                      layoutId={prefersReducedMotion ? undefined : "ticket-metric-pill"}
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

        <div className="ledger-card mt-8 overflow-hidden p-5 sm:p-6">
          <div className="divide-y" style={{ borderColor: "var(--line-subtle)" }}>
            {tickets.map((t) => {
              const meta = TICKET_META[t.ticket] ?? {
                label: t.ticket,
                party: "Independent",
                candidates: t.ticket,
              };
              const mood = getMoodVerdict(t.avg_economic_sentiment);
              const mentionPct = (t.mentions / maxMentions) * 100;
              const mobPctOfMax = (t.mobilized / maxMentions) * 100;
              const mobConversion =
                t.mentions > 0 ? Math.round((t.mobilized / t.mentions) * 100) : 0;
              const sentimentWidth = Math.min(100, Math.abs(t.avg_economic_sentiment) * 100);

              return (
                <div
                  key={t.ticket}
                  className="grid grid-cols-1 items-center gap-4 py-5 first:pt-1 last:pb-1 lg:grid-cols-12"
                  style={{ borderColor: "var(--line-subtle)" }}
                >
                  <div className="lg:col-span-4">
                    <div className="flex items-baseline gap-2.5">
                      <h3 className="font-display m-0 text-[1.375rem] leading-tight font-medium tracking-[-0.015em]">
                        {meta.label}
                      </h3>
                      <span
                        className="text-[0.8125rem] font-semibold"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {meta.party}
                      </span>
                    </div>
                    <p className="type-caption mt-0.5 mb-0">{meta.candidates}</p>
                  </div>

                  <div className="lg:col-span-5">
                    {ticketMetric === "mentions" ? (
                      <div>
                        <div className="mb-1.5 flex items-baseline justify-between text-[0.8125rem] tabular-nums">
                          <span style={{ color: "var(--text-muted)" }}>
                            Mentions (green section = explicitly urging votes)
                          </span>
                          <span className="font-semibold">{t.mentions} posts</span>
                        </div>
                        <div
                          className="relative h-4 w-full overflow-hidden rounded-full"
                          style={{ backgroundColor: "var(--surface-muted)" }}
                        >
                          <motion.div
                            className="absolute inset-y-0 left-0 rounded-full"
                            style={{ backgroundColor: "var(--signal-blue-soft)" }}
                            initial={false}
                            animate={{ width: `${mentionPct}%` }}
                            transition={
                              prefersReducedMotion
                                ? { duration: 0.15 }
                                : SPRING_CRITICALLY_DAMPED
                            }
                          />
                          <motion.div
                            className="absolute inset-y-0 left-0 rounded-full"
                            style={{ backgroundColor: "var(--accent)" }}
                            initial={false}
                            animate={{
                              width: `${Math.max(mobPctOfMax, t.mobilized > 0 ? 2 : 0)}%`,
                            }}
                            transition={
                              prefersReducedMotion
                                ? { duration: 0.15 }
                                : SPRING_CRITICALLY_DAMPED
                            }
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="mb-1.5 flex items-baseline justify-between text-[0.8125rem] tabular-nums">
                          <span style={{ color: "var(--text-muted)" }}>
                            Mood in posts mentioning {meta.label}
                          </span>
                          <span
                            className="font-semibold"
                            style={{ color: "var(--danger)" }}
                          >
                            {mood.label} ({formatSentiment(t.avg_economic_sentiment)})
                          </span>
                        </div>
                        <div
                          className="relative h-4 w-full overflow-hidden rounded-full"
                          style={{ backgroundColor: "var(--surface-muted)" }}
                        >
                          <motion.div
                            className="absolute inset-y-0 left-0 rounded-full"
                            style={{ backgroundColor: "var(--danger)" }}
                            initial={false}
                            animate={{ width: `${sentimentWidth}%` }}
                            transition={
                              prefersReducedMotion
                                ? { duration: 0.15 }
                                : SPRING_CRITICALLY_DAMPED
                            }
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-left tabular-nums lg:col-span-3 lg:text-right">
                    <div>
                      <span className="type-caption block">Urging votes</span>
                      <span
                        className="text-[1rem] font-semibold"
                        style={{ color: "var(--accent)" }}
                      >
                        {t.mobilized} ({mobConversion}%)
                      </span>
                    </div>
                    <div>
                      <span className="type-caption block">Staying home</span>
                      <span className="text-[1rem] font-semibold">{t.apathetic}</span>
                    </div>
                    <div>
                      <span className="type-caption block">Mood</span>
                      <span
                        className="text-[0.9375rem] font-semibold"
                        style={{ color: "var(--danger)" }}
                      >
                        {mood.label.replace("Feels ", "")}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION: What Hurts Most & Voter Turnout Mood */}
      <section
        id="pain-points"
        aria-labelledby="pain-heading"
        className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10 lg:py-20"
      >
        <div className="max-w-2xl">
          <h2 id="pain-heading" className="type-h2 m-0">
            What Nigerians complain about most
          </h2>
          <p className="type-lead mt-2 mb-0">
            Power and NEPA, food prices, fuel and transport fares, and jobs lead everyday
            complaints — and people are turning that pressure into plans to vote.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Interactive Pain Point Explorer */}
          <div className="ledger-card p-5 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="type-h3 m-0">Top everyday pressures</h3>
              <span className="type-caption tabular-nums">
                Tap any issue to match it with official prices
              </span>
            </div>

            <div className="mt-4 space-y-2">
              {painEntries.map(([key, count]) => {
                const meta = PAIN_POINT_META[key] ?? {
                  label: key.replace(/_/g, " "),
                  nbsKey: "all_items_yoy_pct" as const,
                  nbsLabel: "Official price rise (1 yr)",
                  note: "Matched against official national prices.",
                };
                const selected = key === focusedPainKey;
                const pct = (count / maxPainCount) * 100;
                const share =
                  totalPainMentions > 0 ? Math.round((count / totalPainMentions) * 100) : 0;

                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setFocusedPainKey(key)}
                    className="pressable w-full rounded-[var(--radius-md)] p-3 text-left"
                    style={{
                      backgroundColor: selected ? "var(--bg)" : "transparent",
                      boxShadow: selected
                        ? "0 0 0 1.5px var(--accent)"
                        : "0 0 0 1px transparent",
                    }}
                  >
                    <div className="flex items-baseline justify-between gap-3 tabular-nums">
                      <span className="text-[0.9375rem] font-medium">{meta.label}</span>
                      <span className="text-[0.875rem]">
                        <strong className="font-semibold">{count}</strong>{" "}
                        <span style={{ color: "var(--text-muted)" }}>({share}%)</span>
                      </span>
                    </div>
                    <div
                      className="mt-2 h-2.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: "var(--surface-muted)" }}
                    >
                      <motion.div
                        className="h-full rounded-full"
                        style={{
                          backgroundColor: selected
                            ? "var(--accent)"
                            : "var(--signal-blue)",
                        }}
                        initial={false}
                        animate={{ width: `${pct}%` }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0.15 }
                            : SPRING_CRITICALLY_DAMPED
                        }
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Matched Official Signal */}
            <div
              className="mt-5 rounded-[var(--radius-md)] p-4"
              style={{ backgroundColor: "var(--bg)" }}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[0.875rem] font-semibold">
                  {activePainMeta.nbsLabel}
                </span>
                <span
                  className="text-[1.125rem] font-semibold tabular-nums"
                  style={{ color: "var(--danger)" }}
                >
                  {activePainMeta.nbsKey.includes("mom")
                    ? formatSigned(activeNbsVal, 1, "%")
                    : `+${activeNbsVal.toFixed(1)}%`}
                </span>
              </div>
              <p className="type-caption mt-1.5 mb-0">{activePainMeta.note}</p>
            </div>
          </div>

          {/* Voter Turnout Mood */}
          <div className="ledger-card flex flex-col justify-between p-5 sm:p-6 lg:col-span-5">
            <div>
              <h3 className="type-h3 m-0">Are people planning to vote?</h3>
              <p className="type-caption mt-1 mb-0">
                What all {summary.total_posts_analyzed.toLocaleString()} public posts say
                about turning out on election day.
              </p>

              <div
                aria-label="Breakdown of voter turnout intentions"
                className="mt-5 flex h-4 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: "var(--surface-muted)" }}
              >
                <div
                  style={{
                    width: `${(mobilized / totalIntent) * 100}%`,
                    backgroundColor: "var(--accent)",
                  }}
                  title={`Planning to vote: ${mobilized}`}
                />
                <div
                  style={{
                    width: `${(apathetic / totalIntent) * 100}%`,
                    backgroundColor: "var(--danger)",
                  }}
                  title={`Saying voting won’t help: ${apathetic}`}
                />
                <div
                  style={{
                    width: `${(unstated / totalIntent) * 100}%`,
                    backgroundColor: "var(--line)",
                  }}
                  title={`General discussion: ${unstated}`}
                />
              </div>

              <dl className="mt-5 space-y-3.5 tabular-nums">
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2.5 text-[0.9375rem]">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 rounded-[3px]"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                    Planning or urging others to vote
                  </dt>
                  <dd className="m-0 font-semibold">
                    {mobilized}{" "}
                    <span className="font-normal" style={{ color: "var(--text-muted)" }}>
                      ({((mobilized / totalIntent) * 100).toFixed(1)}%)
                    </span>
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2.5 text-[0.9375rem]">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 rounded-[3px]"
                      style={{ backgroundColor: "var(--danger)" }}
                    />
                    Saying voting won’t change things
                  </dt>
                  <dd className="m-0 font-semibold">
                    {apathetic}{" "}
                    <span className="font-normal" style={{ color: "var(--text-muted)" }}>
                      ({((apathetic / totalIntent) * 100).toFixed(1)}%)
                    </span>
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2.5 text-[0.9375rem]">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 rounded-[3px]"
                      style={{ backgroundColor: "var(--line)" }}
                    />
                    Discussing issues without naming vote plan
                  </dt>
                  <dd className="m-0 font-semibold">
                    {unstated}{" "}
                    <span className="font-normal" style={{ color: "var(--text-muted)" }}>
                      ({((unstated / totalIntent) * 100).toFixed(1)}%)
                    </span>
                  </dd>
                </div>
              </dl>
            </div>

            <div
              className="mt-6 rounded-[var(--radius-md)] p-4"
              style={{ backgroundColor: "var(--bg)" }}
            >
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-[0.875rem] font-semibold">
                  Nigerian sarcasm understood
                </span>
                <span className="text-[1.125rem] font-semibold">
                  {summary.sarcastic_posts} posts
                </span>
              </div>
              <p className="type-caption mt-1.5 mb-0">
                When someone writes “government is trying o” sarcastically to mock high
                prices, our reader counts the real frustration instead of treating it as
                praise.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
