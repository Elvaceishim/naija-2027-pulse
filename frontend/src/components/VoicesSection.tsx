import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  LANGUAGE_LABELS,
  PAIN_POINT_META,
  SOURCE_LABELS,
  type VoicePost,
  fetchPosts,
  getMoodVerdict,
} from "../api";
import { SPRING_CRITICALLY_DAMPED } from "../physics";

type VoiceFilterId =
  | "all"
  | "sarcastic"
  | "electricity_power"
  | "food_prices"
  | "fuel_transport"
  | "mobilized";

const VOICE_FILTERS: { id: VoiceFilterId; label: string }[] = [
  { id: "all", label: "Featured voices" },
  { id: "sarcastic", label: "Sarcasm caught" },
  { id: "electricity_power", label: "Power and NEPA" },
  { id: "food_prices", label: "Food prices" },
  { id: "fuel_transport", label: "Fuel and fares" },
  { id: "mobilized", label: "Planning to vote" },
];

export function VoicesSection() {
  const prefersReducedMotion = useReducedMotion();
  const [filter, setFilter] = useState<VoiceFilterId>("all");
  const [posts, setPosts] = useState<VoicePost[]>([]);
  const [totalMatching, setTotalMatching] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const queryParams =
      filter === "sarcastic"
        ? { sarcastic_only: true, limit: 8 }
        : filter === "mobilized"
          ? { voter_intent: "mobilized", limit: 8 }
          : filter === "all"
            ? { limit: 8 }
            : { pain_point: filter, limit: 8 };

    fetchPosts(queryParams, controller.signal)
      .then((res) => {
        setPosts(res.posts);
        setTotalMatching(res.total_matching);
      })
      .catch((err) => {
        if ((err as Error).name !== "AbortError") {
          setError("Could not load sample voices right now.");
        }
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [filter]);

  return (
    <section
      id="voices"
      aria-labelledby="voices-heading"
      className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10 lg:py-20"
    >
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <h2 id="voices-heading" className="type-h2 m-0">
            Hear what Nigerians are actually saying
          </h2>
          <p className="type-lead mt-2 mb-0">
            Real public posts from YouTube, Nairaland, and X—including Nigerian Pidgin and
            sarcasm—paired with plain explanations of what each voice signals.
          </p>
        </div>

        <p className="type-caption m-0 tabular-nums">
          {loading
            ? "Loading voices…"
            : `Showing ${posts.length} of ${totalMatching.toLocaleString()} matching posts`}
        </p>
      </div>

      {/* Filter Tabs with Critically Damped Spring Pill */}
      <div
        role="tablist"
        aria-label="Filter public voices"
        className="ledger-well mt-6 inline-flex max-w-full flex-wrap gap-1 p-1"
      >
        {VOICE_FILTERS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className="pressable relative z-10 min-h-[44px] rounded-[var(--radius-sm)] px-3.5 text-[0.875rem] font-medium"
              style={{ color: active ? "var(--text)" : "var(--text-muted)" }}
            >
              {active && (
                <motion.span
                  layoutId={prefersReducedMotion ? undefined : "voices-filter-pill"}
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

      {/* Quote Grid */}
      {error ? (
        <div className="ledger-card mt-6 p-6">
          <p className="type-body m-0" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        </div>
      ) : loading && posts.length === 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-44 rounded-[var(--radius-lg)]"
              style={{ backgroundColor: "var(--surface-muted)" }}
            />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="ledger-card mt-6 p-6">
          <p className="type-body m-0" style={{ color: "var(--text-muted)" }}>
            No matching voices found for this filter yet.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          {posts.map((post) => {
            const mood = getMoodVerdict(post.sentiment_toward_economy);
            const sourceName = SOURCE_LABELS[post.source] ?? post.source;
            const langName = LANGUAGE_LABELS[post.language] ?? post.language;
            const painLabel =
              post.economic_pain_point !== "none"
                ? PAIN_POINT_META[post.economic_pain_point]?.label ??
                  post.economic_pain_point
                : null;

            return (
              <article
                key={post.id}
                className="ledger-card flex flex-col justify-between p-5 sm:p-6"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem]">
                    <span style={{ color: "var(--text-muted)" }}>
                      {sourceName} ({langName}
                      {post.inferred_state ? `, ${post.inferred_state}` : ""})
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {post.is_sarcastic && (
                        <span
                          className="rounded-[var(--radius-sm)] px-2 py-0.5 text-[0.75rem] font-semibold"
                          style={{
                            backgroundColor: "var(--signal-blue-soft)",
                            color: "var(--signal-blue)",
                          }}
                        >
                          Sarcasm caught
                        </span>
                      )}
                      {painLabel && (
                        <span
                          className="rounded-[var(--radius-sm)] px-2 py-0.5 text-[0.75rem] font-medium"
                          style={{
                            backgroundColor: "var(--surface-muted)",
                            color: "var(--text)",
                          }}
                        >
                          {painLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Typographic quotation treatment (no thick left borders) */}
                  <blockquote className="font-display m-0 mt-3 text-[1.125rem] leading-[1.45] font-normal text-pretty">
                    “{post.text}”
                  </blockquote>
                </div>

                <div
                  className="mt-4 rounded-[var(--radius-md)] p-3 text-[0.8125rem]"
                  style={{ backgroundColor: "var(--bg)" }}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold" style={{ color: "var(--text)" }}>
                      How it reads
                    </span>
                    <span
                      className="font-semibold"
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
                  </div>
                  <p className="m-0 mt-1" style={{ color: "var(--text-muted)" }}>
                    {post.reasoning}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
