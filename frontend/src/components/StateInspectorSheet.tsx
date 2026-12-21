import { useEffect, useRef, useState } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type AnimationPlaybackControls,
} from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronLeft, ChevronRight, GripHorizontal, GripVertical, X } from "lucide-react";
import {
  LANGUAGE_LABELS,
  SOURCE_LABELS,
  type StatePulseItem,
  type VoicePost,
  describeMonthMove,
  fetchPosts,
  formatNairaBasket,
  formatSentiment,
  formatSigned,
  getMoodVerdict,
  isNbsMetrics,
} from "../api";
import {
  type PointerSample,
  SPRING_SHEET_MOMENTUM,
  SPRING_SHEET_PROGRAMMATIC,
  computeReleaseVelocity,
  project,
  rubberband,
} from "../physics";

interface StateInspectorSheetProps {
  item: StatePulseItem | null;
  allStates: StatePulseItem[];
  onSelectState: (item: StatePulseItem) => void;
  onClose: () => void;
}

function useIsMobile(breakpoint = 768): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < breakpoint : false
  );
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [breakpoint]);
  return isMobile;
}

export function StateInspectorSheet({
  item,
  allStates,
  onSelectState,
  onClose,
}: StateInspectorSheetProps) {
  const prefersReducedMotion = useReducedMotion();
  const isMobile = useIsMobile();

  const [renderedItem, setRenderedItem] = useState<StatePulseItem | null>(item);
  const [isMounted, setIsMounted] = useState(Boolean(item));
  const [stateVoices, setStateVoices] = useState<VoicePost[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(false);

  // Fetch real public posts from this state whenever the sheet opens or switches state
  useEffect(() => {
    if (!item || item.post_count === 0) {
      setStateVoices([]);
      setVoicesLoading(false);
      return;
    }
    const controller = new AbortController();
    setVoicesLoading(true);
    fetchPosts({ state: item.state, limit: 4 }, controller.signal)
      .then((res) => setStateVoices(res.posts))
      .catch((err) => {
        if ((err as Error).name !== "AbortError") setStateVoices([]);
      })
      .finally(() => setVoicesLoading(false));
    return () => controller.abort();
  }, [item]);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const activeAnimRef = useRef<AnimationPlaybackControls | null>(null);
  const isDraggingRef = useRef(false);
  const dragStartPointerRef = useRef(0);
  const dragStartOffsetRef = useRef(0);
  const samplesRef = useRef<PointerSample[]>([]);

  const getDismissDistance = () => {
    if (sheetRef.current) {
      return isMobile
        ? Math.max(360, sheetRef.current.getBoundingClientRect().height)
        : Math.max(420, sheetRef.current.getBoundingClientRect().width);
    }
    return isMobile ? 560 : 520;
  };

  const offset = useMotionValue(prefersReducedMotion ? 0 : 540);
  const scrimOpacity = useTransform(offset, [0, 480], [1, 0]);
  const sheetX = useTransform(offset, (v) => (isMobile || prefersReducedMotion ? 0 : v));
  const sheetY = useTransform(offset, (v) => (isMobile && !prefersReducedMotion ? v : 0));

  useEffect(() => {
    if (item) {
      setRenderedItem(item);
      setIsMounted(true);
      activeAnimRef.current?.stop();

      if (prefersReducedMotion) {
        offset.set(0);
      } else {
        if (!isMounted) {
          offset.set(getDismissDistance());
        }
        activeAnimRef.current = animate(offset, 0, SPRING_SHEET_PROGRAMMATIC);
      }

      requestAnimationFrame(() => {
        closeBtnRef.current?.focus({ preventScroll: true });
      });
    } else if (isMounted) {
      activeAnimRef.current?.stop();
      if (prefersReducedMotion) {
        setIsMounted(false);
        setRenderedItem(null);
      } else {
        const dist = getDismissDistance();
        activeAnimRef.current = animate(offset, dist, {
          ...SPRING_SHEET_PROGRAMMATIC,
          onComplete: () => {
            if (!isDraggingRef.current) {
              setIsMounted(false);
              setRenderedItem(null);
            }
          },
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, prefersReducedMotion, isMobile]);

  useEffect(() => {
    if (!item) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [item, onClose]);

  if (!isMounted || !renderedItem) return null;

  const nbs = isNbsMetrics(renderedItem.nbs_nov_2026) ? renderedItem.nbs_nov_2026 : null;
  const mood = getMoodVerdict(renderedItem.avg_economic_sentiment);
  const displayName =
    renderedItem.state === "National" ? "All Nigeria (national average)" : renderedItem.state;

  const currentIdx = allStates.findIndex((s) => s.state === renderedItem.state);
  const prevState = currentIdx > 0 ? allStates[currentIdx - 1] : null;
  const nextState =
    currentIdx >= 0 && currentIdx < allStates.length - 1 ? allStates[currentIdx + 1] : null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    if ((e.target as HTMLElement).closest("button")) return;

    activeAnimRef.current?.stop();
    isDraggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);

    const axisPos = isMobile ? e.clientY : e.clientX;
    dragStartPointerRef.current = axisPos;
    dragStartOffsetRef.current = offset.get();
    samplesRef.current = [{ position: axisPos, time: performance.now() }];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const axisPos = isMobile ? e.clientY : e.clientX;
    const delta = axisPos - dragStartPointerRef.current;
    const raw = dragStartOffsetRef.current + delta;
    const dimension = getDismissDistance();

    const nextOffset = raw < 0 ? rubberband(raw, dimension, 0.55) : raw;
    offset.set(nextOffset);

    samplesRef.current.push({ position: axisPos, time: performance.now() });
    if (samplesRef.current.length > 10) {
      samplesRef.current.shift();
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const releaseVelocity = computeReleaseVelocity(samplesRef.current);
    const currentPos = offset.get();
    const dimension = getDismissDistance();

    const projected = currentPos + project(releaseVelocity, 0.994);
    const shouldDismiss = projected > dimension * 0.36;

    if (shouldDismiss) {
      activeAnimRef.current = animate(offset, dimension, {
        ...SPRING_SHEET_PROGRAMMATIC,
        velocity: releaseVelocity,
        onComplete: () => {
          if (!isDraggingRef.current) {
            onClose();
          }
        },
      });
    } else {
      activeAnimRef.current = animate(offset, 0, {
        ...SPRING_SHEET_MOMENTUM,
        velocity: releaseVelocity,
      });
    }
  };

  const specialIndices = nbs
    ? [
        { name: "Farm crops", nov: nbs.farm_produce_mom_nov_2026_pct },
        { name: "Fuel & power", nov: nbs.energy_mom_nov_2026_pct },
        { name: "Services", nov: nbs.services_mom_nov_2026_pct },
        { name: "Shop goods", nov: nbs.goods_mom_nov_2026_pct },
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end md:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-state-title"
    >
      <motion.div
        aria-hidden="true"
        onClick={onClose}
        style={{
          backgroundColor: "var(--scrim)",
          opacity: prefersReducedMotion ? (item ? 1 : 0) : scrimOpacity,
        }}
        className="fixed inset-0 cursor-pointer transition-opacity duration-150"
      />

      <motion.div
        ref={sheetRef}
        style={{
          x: sheetX,
          y: sheetY,
          opacity: prefersReducedMotion ? (item ? 1 : 0) : 1,
        }}
        className="glass-sheet fixed right-0 bottom-0 left-0 z-10 flex max-h-[88dvh] flex-col rounded-t-[var(--radius-lg)] md:top-0 md:left-auto md:max-h-none md:w-[min(520px,92vw)] md:rounded-t-none md:rounded-l-[var(--radius-lg)]"
      >
        {/* Gesture Drag Header */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          className="flex touch-none flex-col px-5 pt-3 pb-4 select-none sm:px-6"
          style={{
            cursor: prefersReducedMotion ? "default" : "grab",
            borderBottom: "1px solid var(--line-subtle)",
          }}
        >
          <div className="mb-2 flex justify-center md:hidden" aria-hidden="true">
            <GripHorizontal size={20} style={{ color: "var(--text-muted)" }} />
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="hidden md:inline-flex"
                style={{ color: "var(--text-muted)" }}
                title="Drag right to close"
              >
                <GripVertical size={18} />
              </span>
              <div>
                <h2
                  id="sheet-state-title"
                  className="font-display m-0 text-[1.75rem] leading-tight font-medium tracking-[-0.02em]"
                >
                  {displayName}
                </h2>
                <p className="type-caption mt-0.5 mb-0 tabular-nums">
                  {renderedItem.post_count}{" "}
                  {renderedItem.post_count === 1 ? "public post" : "public posts"} read
                  {!prefersReducedMotion &&
                    (isMobile ? " — swipe down to close" : " — drag right to close")}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!prevState}
                onClick={() => prevState && onSelectState(prevState)}
                aria-label="Previous state"
                className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)]"
                style={{ color: "var(--text)" }}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                disabled={!nextState}
                onClick={() => nextState && onSelectState(nextState)}
                aria-label="Next state"
                className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)]"
                style={{ color: "var(--text)" }}
              >
                <ChevronRight size={18} />
              </button>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close state panel"
                className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)]"
                style={{
                  backgroundColor: "var(--surface-muted)",
                  color: "var(--text)",
                }}
              >
                <X size={18} />
              </button>
            </div>
          </div>
        </div>

        {/* Plain-English Dossier Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Plain-English Summary Callout */}
          {nbs && (
            <div
              className="rounded-[var(--radius-md)] p-4"
              style={{ backgroundColor: "var(--bg)" }}
            >
              <p className="type-body m-0" style={{ color: "var(--text)" }}>
                In <strong>{renderedItem.state === "National" ? "Nigeria overall" : renderedItem.state}</strong>,
                food costs{" "}
                <strong className="tabular-nums">{nbs.food_yoy_pct.toFixed(1)}% more</strong>{" "}
                than a year ago ({describeMonthMove(nbs.food_mom_pct)}). A{" "}
                <strong>₦10,000</strong> basket of food from 2024 now costs{" "}
                <strong className="tabular-nums" style={{ color: "var(--danger)" }}>
                  {formatNairaBasket(nbs.food_index_nov_2026)}
                </strong>
                .
              </p>
            </div>
          )}

          {renderedItem.post_count === 0 ? (
            <p
              className="m-0 rounded-[var(--radius-md)] px-3.5 py-2.5 text-[0.8125rem]"
              style={{
                backgroundColor: "var(--signal-blue-soft)",
                color: "var(--text)",
              }}
            >
              No social media posts have named this state yet. You can still inspect the full
              official November 2026 NBS price report for {renderedItem.state} below.
            </p>
          ) : renderedItem.post_count < 5 ? (
            <p
              className="m-0 rounded-[var(--radius-md)] px-3.5 py-2.5 text-[0.8125rem]"
              style={{
                backgroundColor: "var(--signal-blue-soft)",
                color: "var(--text)",
              }}
            >
              Only {renderedItem.post_count}{" "}
              {renderedItem.post_count === 1 ? "person" : "people"} explicitly named this
              state in our current sample, so focus on the official November 2026 price
              numbers below.
            </p>
          ) : null}

          {/* Voter Mood & Turnout */}
          <div>
            <h3 className="type-h3 m-0">What people are saying</h3>
            <dl className="mt-3 grid grid-cols-2 gap-3 tabular-nums">
              <div className="rounded-[var(--radius-md)] p-3" style={{ backgroundColor: "var(--bg)" }}>
                <dt className="type-caption">Economic mood</dt>
                <dd
                  className="mt-1 text-[1.125rem] font-semibold"
                  style={{
                    color:
                      renderedItem.post_count === 0
                        ? "var(--text-muted)"
                        : mood.tone === "danger"
                          ? "var(--danger)"
                          : mood.tone === "accent"
                            ? "var(--accent)"
                            : "var(--text)",
                  }}
                >
                  {renderedItem.post_count === 0 ? "No posts yet" : mood.label}
                </dd>
                <dd className="type-caption mt-0.5">
                  {renderedItem.post_count === 0
                    ? "Waiting for social voices"
                    : `Score: ${formatSentiment(renderedItem.avg_economic_sentiment)}`}
                </dd>
              </div>
              <div className="rounded-[var(--radius-md)] p-3" style={{ backgroundColor: "var(--bg)" }}>
                <dt className="type-caption">Planning to vote</dt>
                <dd
                  className="mt-1 text-[1.125rem] font-semibold"
                  style={{ color: "var(--accent)" }}
                >
                  {renderedItem.mobilized} {renderedItem.mobilized === 1 ? "post" : "posts"}
                </dd>
                <dd className="type-caption mt-0.5">
                  {renderedItem.apathetic} saying voting won’t help
                </dd>
              </div>
            </dl>
          </div>

          {nbs ? (
            <>
              {/* Official Price Changes */}
              <div>
                <h3 className="type-h3 m-0">Official November 2026 price changes</h3>
                <p className="type-caption mt-1 mb-0">
                  From the National Bureau of Statistics (urban and rural markets combined).
                </p>

                <div className="mt-3 grid grid-cols-2 gap-3 tabular-nums">
                  <div
                    className="rounded-[var(--radius-md)] p-3.5"
                    style={{
                      backgroundColor: "var(--surface)",
                      boxShadow: "0 0 0 1px var(--line-subtle)",
                    }}
                  >
                    <div className="type-caption">Food prices</div>
                    <div className="mt-1 text-[1.375rem] font-semibold">
                      +{nbs.food_yoy_pct.toFixed(1)}%
                    </div>
                    <div className="type-caption">higher than last year</div>
                    <div
                      className="mt-1.5 text-[0.875rem] font-medium"
                      style={{
                        color: nbs.food_mom_pct < 0 ? "var(--accent)" : "var(--danger)",
                      }}
                    >
                      {describeMonthMove(nbs.food_mom_pct)}
                    </div>
                  </div>

                  <div
                    className="rounded-[var(--radius-md)] p-3.5"
                    style={{
                      backgroundColor: "var(--surface)",
                      boxShadow: "0 0 0 1px var(--line-subtle)",
                    }}
                  >
                    <div className="type-caption">All goods & services</div>
                    <div className="mt-1 text-[1.375rem] font-semibold">
                      +{nbs.all_items_yoy_pct.toFixed(1)}%
                    </div>
                    <div className="type-caption">higher than last year</div>
                    <div
                      className="mt-1.5 text-[0.875rem] font-medium"
                      style={{
                        color:
                          nbs.all_items_mom_pct < 0
                            ? "var(--accent)"
                            : "var(--text-muted)",
                      }}
                    >
                      {describeMonthMove(nbs.all_items_mom_pct)}
                    </div>
                  </div>
                </div>

                {/* Intuitive ₦10,000 Basket Table */}
                {nbs.food_index_nov_2025 !== undefined && (
                  <div className="mt-4">
                    <div className="text-[0.875rem] font-medium">
                      What a ₦10,000 basket from 2024 costs over time
                    </div>
                    <table className="mt-2 w-full border-collapse text-left text-[0.875rem] tabular-nums">
                      <thead>
                        <tr
                          className="border-b text-[0.8125rem]"
                          style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}
                        >
                          <th className="py-2 font-medium">Basket</th>
                          <th className="py-2 text-right font-medium">Nov 2025</th>
                          <th className="py-2 text-right font-medium">Oct 2026</th>
                          <th className="py-2 text-right font-medium">Nov 2026</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b" style={{ borderColor: "var(--line-subtle)" }}>
                          <td className="py-2.5 font-medium">Food basket</td>
                          <td className="py-2.5 text-right">
                            {formatNairaBasket(nbs.food_index_nov_2025)}
                          </td>
                          <td className="py-2.5 text-right">
                            {formatNairaBasket(nbs.food_index_oct_2026)}
                          </td>
                          <td
                            className="py-2.5 text-right font-semibold"
                            style={{ color: "var(--danger)" }}
                          >
                            {formatNairaBasket(nbs.food_index_nov_2026)}
                          </td>
                        </tr>
                        <tr className="border-b" style={{ borderColor: "var(--line-subtle)" }}>
                          <td className="py-2.5 font-medium">All household items</td>
                          <td className="py-2.5 text-right">
                            {formatNairaBasket(nbs.all_items_index_nov_2025)}
                          </td>
                          <td className="py-2.5 text-right">
                            {formatNairaBasket(nbs.all_items_index_oct_2026)}
                          </td>
                          <td className="py-2.5 text-right font-semibold">
                            {formatNairaBasket(nbs.all_items_index_nov_2026)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Monthly Moves Bar Chart */}
              <div>
                <h3 className="type-h3 m-0">What rose or fell in November alone</h3>
                <p className="type-caption mt-1 mb-0">
                  Red bars mean prices went up in November; green bars mean prices dipped.
                </p>

                <div className="mt-3 h-[200px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={specialIndices}
                      layout="vertical"
                      margin={{ top: 6, right: 20, bottom: 6, left: 6 }}
                    >
                      <CartesianGrid stroke="#DCE4EC" horizontal={false} strokeDasharray="3 3" />
                      <XAxis
                        type="number"
                        tick={{ fill: "#445668", fontSize: 12 }}
                        stroke="#CBD6E1"
                        tickFormatter={(v: number) => `${v}%`}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={92}
                        tick={{ fill: "#0F1B26", fontSize: 12 }}
                        stroke="#CBD6E1"
                      />
                      <ReferenceLine x={0} stroke="#445668" />
                      <Tooltip
                        formatter={(val: number) => [formatSigned(val, 1, "%"), "Nov change"]}
                        contentStyle={{
                          backgroundColor: "#FFFFFF",
                          borderColor: "#CBD6E1",
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="nov" radius={[0, 4, 4, 0]} barSize={20}>
                        {specialIndices.map((entry) => (
                          <Cell
                            key={entry.name}
                            fill={entry.nov >= 0 ? "#B91C3C" : "#0B6E4F"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          ) : (
            <p className="type-body" style={{ color: "var(--text-muted)" }}>
              Official November 2026 price data was not found for this state.
            </p>
          )}

          {/* Real Public Voices from this State */}
          {renderedItem.post_count > 0 && (
            <div>
              <h3 className="type-h3 m-0">
                Real voices from{" "}
                {renderedItem.state === "National" ? "across Nigeria" : renderedItem.state}
              </h3>
              <p className="type-caption mt-1 mb-0">
                Sample public posts analyzed from YouTube, Nairaland, and X.
              </p>

              {voicesLoading ? (
                <div className="mt-3 space-y-2.5">
                  <div
                    className="h-20 rounded-[var(--radius-md)]"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  />
                  <div
                    className="h-20 rounded-[var(--radius-md)]"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  />
                </div>
              ) : stateVoices.length > 0 ? (
                <div className="mt-3 space-y-3">
                  {stateVoices.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-[var(--radius-md)] p-3.5"
                      style={{
                        backgroundColor: "var(--surface)",
                        boxShadow: "0 0 0 1px var(--line-subtle)",
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[0.75rem]">
                        <span style={{ color: "var(--text-muted)" }}>
                          {SOURCE_LABELS[v.source] ?? v.source} (
                          {LANGUAGE_LABELS[v.language] ?? v.language})
                        </span>
                        {v.is_sarcastic && (
                          <span
                            className="rounded-[var(--radius-sm)] px-2 py-0.5 font-semibold"
                            style={{
                              backgroundColor: "var(--signal-blue-soft)",
                              color: "var(--signal-blue)",
                            }}
                          >
                            Sarcasm caught
                          </span>
                        )}
                      </div>
                      <blockquote className="font-display m-0 mt-2 text-[1rem] leading-[1.45] text-pretty">
                        “{v.text}”
                      </blockquote>
                      <p className="type-caption mt-2 mb-0">{v.reasoning}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
