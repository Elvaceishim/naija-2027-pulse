import { useCallback, useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import { AlertCircle, RefreshCw } from "lucide-react";
import {
  API_BASE,
  type DashboardPayload,
  type StatePulseItem,
  fetchDashboardData,
} from "./api";
import { TopNav, type SectionId } from "./components/TopNav";
import { RealityGapHero } from "./components/RealityGapHero";
import { InsightsSection } from "./components/InsightsSection";
import { StateRealitySection } from "./components/StateRealitySection";
import { StateInspectorSheet } from "./components/StateInspectorSheet";
import { TicketsAndPainSection } from "./components/TicketsAndPainSection";
import { VoicesSection } from "./components/VoicesSection";

const SECTION_IDS: SectionId[] = [
  "reality-gap",
  "trends",
  "states",
  "tickets",
  "pain-points",
  "voices",
];

export default function App() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>("reality-gap");
  const [selectedState, setSelectedState] = useState<StatePulseItem | null>(null);

  const loadData = useCallback(async (background = false) => {
    const controller = new AbortController();
    if (background) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const payload = await fetchDashboardData(controller.signal);
      setData(payload);
      // Keep open inspector sheet synced with fresh figures
      setSelectedState((prev) =>
        prev ? payload.states.find((s) => s.state === prev.state) ?? prev : null
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError(
          err instanceof Error
            ? err.message
            : "Could not reach the Naija 2027 Pulse FastAPI server."
        );
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Wayfinding scroll spy so nav always answers "Where am I?"
  useEffect(() => {
    if (!data) return;
    const elements = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (el): el is HTMLElement => el !== null
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) {
          setActiveSection(visible[0].target.id as SectionId);
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: [0.1, 0.35, 0.6] }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [data]);

  const scrollToSection = (id: SectionId) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const nationalState = data?.states.find((s) => s.state.toLowerCase() === "national");

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen" style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}>
        <TopNav
          activeSection={activeSection}
          onSelectSection={scrollToSection}
          onRefresh={() => void loadData(Boolean(data))}
          isRefreshing={isRefreshing}
          lastUpdated={data?.fetchedAt ?? null}
        />

        <main>
          {isLoading && !data ? (
            <div
              aria-busy="true"
              aria-label="Loading Naija 2027 Pulse data"
              className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10"
            >
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <div
                    className="h-12 w-4/5 rounded-[var(--radius-sm)]"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  />
                  <div
                    className="h-12 w-3/5 rounded-[var(--radius-sm)]"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  />
                  <div
                    className="h-20 w-full max-w-[60ch] rounded-[var(--radius-sm)]"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  />
                </div>
                <div
                  className="h-[320px] rounded-[var(--radius-lg)] lg:col-span-5"
                  style={{ backgroundColor: "var(--surface-muted)" }}
                />
              </div>
            </div>
          ) : error && !data ? (
            <section className="mx-auto max-w-xl px-4 py-20 sm:px-6">
              <div className="ledger-card p-6 sm:p-8">
                <div className="flex items-start gap-3">
                  <AlertCircle
                    size={22}
                    style={{ color: "var(--danger)" }}
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <h1 className="type-h2 m-0">Backend server unavailable</h1>
                    <p className="type-body mt-2 mb-0" style={{ color: "var(--text-muted)" }}>
                      Could not fetch live intelligence from{" "}
                      <code className="font-mono text-[0.875rem]">{API_BASE}</code> ({error}).
                    </p>
                    <p className="type-caption mt-3 mb-0">
                      Start the FastAPI backend from the project root with{" "}
                      <code
                        className="rounded px-1.5 py-0.5 font-mono"
                        style={{ backgroundColor: "var(--surface-muted)", color: "var(--text)" }}
                      >
                        uvicorn app.main:app --reload
                      </code>{" "}
                      then retry.
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadData(false)}
                      className="pressable mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] px-4 text-[0.9375rem] font-medium"
                      style={{ backgroundColor: "var(--accent)", color: "#FFFFFF" }}
                    >
                      <RefreshCw size={15} aria-hidden="true" />
                      Retry connection
                    </button>
                  </div>
                </div>
              </div>
            </section>
          ) : data ? (
            <>
              {error && (
                <div className="mx-auto max-w-[1440px] px-4 pt-4 sm:px-6 lg:px-10">
                  <div
                    role="status"
                    className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] px-4 py-3 text-[0.875rem]"
                    style={{
                      backgroundColor: "var(--danger-soft)",
                      color: "var(--text)",
                    }}
                  >
                    <span>Showing last synced snapshot. Refresh failed: {error}</span>
                    <button
                      type="button"
                      onClick={() => void loadData(true)}
                      className="pressable min-h-[44px] px-2 font-semibold"
                      style={{ color: "var(--danger)" }}
                    >
                      Try again
                    </button>
                  </div>
                </div>
              )}

              <RealityGapHero
                summary={data.summary}
                nationalState={nationalState}
                onInspectState={setSelectedState}
              />

              <InsightsSection insights={data.insights} />

              <StateRealitySection
                states={data.states}
                selectedStateName={selectedState?.state ?? null}
                onInspectState={setSelectedState}
              />

              <TicketsAndPainSection summary={data.summary} tickets={data.tickets} />

              <VoicesSection />
            </>
          ) : null}
        </main>

        {/* Designed Editorial Footer */}
        <footer
          className="mt-16 py-10"
          style={{ backgroundColor: "var(--surface)" }}
        >
          <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-4 px-4 sm:px-6 md:flex-row md:items-center lg:px-10">
            <div>
              <div className="font-display text-[1.125rem] font-semibold tracking-[-0.02em]">
                Naija 2027 Pulse
              </div>
              <p className="type-caption mt-1 mb-0 max-w-xl">
                Built to help everyday Nigerian voters compare official National Bureau of
                Statistics (November 2026) price reports with real public conversations from
                YouTube, Nairaland, and X ahead of January 16, 2027.
              </p>
            </div>
            <p className="type-caption m-0 shrink-0">
              Prices based on NBS 2024 = ₦10,000 basket
            </p>
          </div>
        </footer>

        {/* Gesture-driven translucent State Inspector Sheet */}
        <StateInspectorSheet
          item={selectedState}
          allStates={data?.states ?? []}
          onSelectState={setSelectedState}
          onClose={() => setSelectedState(null)}
        />
      </div>
    </MotionConfig>
  );
}
