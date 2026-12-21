import { useEffect, useState } from "react";
import { motion, useReducedMotion, useScroll } from "motion/react";
import { RefreshCw } from "lucide-react";
import { SPRING_CRITICALLY_DAMPED } from "../physics";

export type SectionId =
  | "reality-gap"
  | "trends"
  | "states"
  | "tickets"
  | "pain-points"
  | "voices";

interface TopNavProps {
  activeSection: SectionId;
  onSelectSection: (id: SectionId) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  lastUpdated: Date | null;
}

const NAV_ITEMS: { id: SectionId; label: string }[] = [
  { id: "reality-gap", label: "Big picture" },
  { id: "trends", label: "4-year trend" },
  { id: "states", label: "Your state" },
  { id: "tickets", label: "Candidates" },
  { id: "pain-points", label: "What hurts most" },
  { id: "voices", label: "Voices" },
];

function daysUntilElection(): number {
  const electionDate = new Date("2027-01-16T08:00:00+01:00");
  const now = new Date();
  const diffMs = electionDate.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function TopNav({
  activeSection,
  onSelectSection,
  onRefresh,
  isRefreshing,
  lastUpdated,
}: TopNavProps) {
  const prefersReducedMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    return scrollY.on("change", (latest) => {
      setScrolled(latest > 10);
    });
  }, [scrollY]);

  const daysLeft = daysUntilElection();
  const timeLabel = lastUpdated
    ? lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "Connecting";

  return (
    <header
      className="glass-bar sticky top-0 z-30 transition-shadow duration-200"
      style={{
        boxShadow: scrolled
          ? "0 4px 20px rgba(15, 27, 38, 0.07), 0 1px 0 rgba(203, 214, 225, 0.7)"
          : "0 0 0 transparent",
      }}
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
        {/* Brand mark & title */}
        <a
          href="#reality-gap"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection("reality-gap");
          }}
          className="pressable inline-flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-sm)] pr-2 text-left no-underline"
          style={{ color: "var(--text)" }}
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)]"
            style={{ backgroundColor: "var(--accent)", color: "#FFFFFF" }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M2.5 13H7L9.6 6.5L13.5 17.5L16.5 10.2L18.4 13H21.5"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-[1.125rem] font-semibold tracking-[-0.02em]">
              Naija 2027 Pulse
            </span>
            <span className="text-[0.75rem]" style={{ color: "var(--text-muted)" }}>
              {daysLeft > 0
                ? `${daysLeft} days to Jan 16, 2027 poll`
                : "Election day, Jan 16, 2027"}
            </span>
          </span>
        </a>

        {/* Primary Section Navigation */}
        <nav
          aria-label="Dashboard sections"
          className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 md:order-2 md:w-auto md:pb-0"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? "location" : undefined}
                onClick={() => onSelectSection(item.id)}
                className="pressable relative inline-flex min-h-[44px] shrink-0 items-center rounded-[var(--radius-sm)] px-3.5 text-[0.875rem] font-medium"
                style={{
                  color: isActive ? "#FFFFFF" : "var(--text)",
                }}
              >
                {isActive && (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : "nav-active-pill"}
                    transition={
                      prefersReducedMotion ? { duration: 0.15 } : SPRING_CRITICALLY_DAMPED
                    }
                    className="absolute inset-0 -z-10 rounded-[var(--radius-sm)]"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Live Sync Control */}
        <div className="order-2 flex items-center gap-3 md:order-3">
          <span
            className="hidden text-[0.8125rem] tabular-nums lg:inline"
            style={{ color: "var(--text-muted)" }}
          >
            Synced {timeLabel}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh live API data"
            className="pressable inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3.5 text-[0.875rem] font-medium"
            style={{
              backgroundColor: "var(--surface)",
              color: "var(--text)",
              boxShadow: "0 1px 2px rgba(15, 27, 38, 0.06), 0 0 0 1px var(--line)",
            }}
          >
            <RefreshCw
              size={15}
              strokeWidth={2}
              className={isRefreshing && !prefersReducedMotion ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">
              {isRefreshing ? "Syncing…" : "Refresh data"}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
