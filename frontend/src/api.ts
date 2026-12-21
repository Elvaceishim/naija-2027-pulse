export interface NbsMetrics {
  state: string;
  scope?: string;
  food_index_nov_2025?: number;
  all_items_index_nov_2025?: number;
  food_index_oct_2026?: number;
  all_items_index_oct_2026?: number;
  food_index_nov_2026?: number;
  all_items_index_nov_2026?: number;
  food_yoy_pct: number;
  all_items_yoy_pct: number;
  food_mom_pct: number;
  all_items_mom_pct: number;
  farm_produce_index_nov_2026?: number;
  farm_produce_mom_oct_2026_pct?: number;
  farm_produce_mom_nov_2026_pct: number;
  energy_index_nov_2026?: number;
  energy_mom_oct_2026_pct?: number;
  energy_mom_nov_2026_pct: number;
  services_index_nov_2026?: number;
  services_mom_oct_2026_pct?: number;
  services_mom_nov_2026_pct: number;
  goods_index_nov_2026?: number;
  goods_mom_oct_2026_pct?: number;
  goods_mom_nov_2026_pct: number;
}

export interface SummaryResponse {
  total_posts_analyzed: number;
  sarcastic_posts: number;
  avg_economic_sentiment: number;
  voter_intent_breakdown: Record<string, number>;
  top_economic_pain_points: Record<string, number>;
  nbs_national_baseline: NbsMetrics;
}

export interface StatePulseItem {
  state: string;
  zone?: string;
  post_count: number;
  avg_economic_sentiment: number;
  mobilized: number;
  apathetic: number;
  fear_violence: number;
  nbs_nov_2026: NbsMetrics | string;
}

export interface StatesResponse {
  states: StatePulseItem[];
}

export interface VoicePost {
  id: number;
  source: string;
  text: string;
  language: string;
  is_sarcastic: boolean;
  economic_pain_point: string;
  mentioned_ticket: string;
  sentiment_toward_economy: number;
  voter_intent: string;
  inferred_state: string | null;
  reasoning: string;
}

export interface PostsResponse {
  total_matching: number;
  posts: VoicePost[];
}

export const GEOPOLITICAL_ZONES = [
  "North-East",
  "North-West",
  "North-Central",
  "South-East",
  "South-West",
  "South-South",
] as const;

export const SOURCE_LABELS: Record<string, string> = {
  youtube: "YouTube",
  nairaland: "Nairaland",
  x: "X",
  facebook: "Facebook",
};

export const LANGUAGE_LABELS: Record<string, string> = {
  english: "English",
  pidgin: "Nigerian Pidgin",
  hausa: "Hausa",
  yoruba: "Yoruba",
  igbo: "Igbo",
  code_switched: "Mixed language",
};

export interface TicketPulseItem {
  ticket: string;
  mentions: number;
  avg_economic_sentiment: number;
  mobilized: number;
  apathetic: number;
}

export interface TicketsResponse {
  tickets: TicketPulseItem[];
}

export interface TimeseriesPoint {
  period: string;
  label: string;
  all_items_index: number | null;
  all_items_yoy_pct: number | null;
  food_index: number | null;
  food_yoy_pct: number | null;
  core_index: number | null;
  core_yoy_pct: number | null;
}

export interface PlatformStat {
  source: string;
  posts: number;
  avg_sentiment: number;
  sarcastic: number;
  sarcasm_pct: number;
  mobilized: number;
  mobilization_pct: number;
}

export interface LanguageStat {
  language: string;
  posts: number;
  sarcastic: number;
  sarcasm_pct: number;
}

export interface PainSeverityStat {
  pain_point: string;
  count: number;
  avg_sentiment: number;
}

export interface InsightsResponse {
  timeseries: TimeseriesPoint[];
  platforms: PlatformStat[];
  languages: LanguageStat[];
  pain_severity: PainSeverityStat[];
}

export interface DashboardPayload {
  summary: SummaryResponse;
  states: StatePulseItem[];
  tickets: TicketPulseItem[];
  insights: InsightsResponse;
  fetchedAt: Date;
}

export function isNbsMetrics(val: NbsMetrics | string | undefined): val is NbsMetrics {
  return typeof val === "object" && val !== null && typeof val.food_yoy_pct === "number";
}

const EXPLICIT_API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");
const IS_LOCALHOST =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

export const API_BASE = EXPLICIT_API_URL || (IS_LOCALHOST ? "http://127.0.0.1:8000" : "");

// Tracks whether we fell back to static Netlify JSON snapshots (/data/*.json)
let usingStaticSnapshot = !EXPLICIT_API_URL && !IS_LOCALHOST;
let cachedStaticPosts: VoicePost[] | null = null;

function normalizeStateKey(name: string | null | undefined): string {
  if (!name) return "national";
  const cleaned = name.trim().toLowerCase().replace(" state", "");
  if (cleaned === "abuja" || cleaned === "fct abuja" || cleaned === "federal capital territory") {
    return "fct";
  }
  return cleaned;
}

async function fetchStaticSnapshot(signal?: AbortSignal): Promise<DashboardPayload> {
  const [summaryRes, statesRes, ticketsRes, insightsRes] = await Promise.all([
    fetch("/data/summary.json", { signal }),
    fetch("/data/states.json", { signal }),
    fetch("/data/tickets.json", { signal }),
    fetch("/data/insights.json", { signal }),
  ]);

  if (!summaryRes.ok || !statesRes.ok || !ticketsRes.ok || !insightsRes.ok) {
    throw new Error("Could not load bundled dashboard snapshot from /data/*.json.");
  }

  const [summary, statesData, ticketsData, insights]: [
    SummaryResponse,
    StatesResponse,
    TicketsResponse,
    InsightsResponse,
  ] = await Promise.all([
    summaryRes.json(),
    statesRes.json(),
    ticketsRes.json(),
    insightsRes.json(),
  ]);

  usingStaticSnapshot = true;
  return {
    summary,
    states: statesData.states ?? [],
    tickets: ticketsData.tickets ?? [],
    insights,
    fetchedAt: new Date(),
  };
}

export async function fetchPosts(
  params: {
    state?: string;
    pain_point?: string;
    voter_intent?: string;
    sarcastic_only?: boolean;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<PostsResponse> {
  const limit = params.limit ?? 12;

  if (!usingStaticSnapshot && API_BASE) {
    try {
      const qs = new URLSearchParams();
      if (params.state) qs.set("state", params.state);
      if (params.pain_point) qs.set("pain_point", params.pain_point);
      if (params.voter_intent) qs.set("voter_intent", params.voter_intent);
      if (params.sarcastic_only) qs.set("sarcastic_only", "true");
      qs.set("limit", String(limit));

      const res = await fetch(`${API_BASE}/posts?${qs.toString()}`, { signal });
      if (res.ok) return res.json();
    } catch (err) {
      if ((err as Error).name === "AbortError") throw err;
      // Fall through to static snapshot if local API isn't running
    }
  }

  if (!cachedStaticPosts) {
    const res = await fetch("/data/posts.json", { signal });
    if (!res.ok) throw new Error(`Static posts snapshot returned ${res.status}`);
    const data: PostsResponse = await res.json();
    cachedStaticPosts = data.posts ?? [];
  }

  const targetState = params.state ? normalizeStateKey(params.state) : null;
  const filtered = cachedStaticPosts.filter((p) => {
    if (targetState && normalizeStateKey(p.inferred_state) !== targetState) return false;
    if (params.pain_point && p.economic_pain_point !== params.pain_point) return false;
    if (params.voter_intent && p.voter_intent !== params.voter_intent) return false;
    if (params.sarcastic_only && !p.is_sarcastic) return false;
    return true;
  });

  return {
    total_matching: filtered.length,
    posts: filtered.slice(0, limit),
  };
}

export async function fetchDashboardData(signal?: AbortSignal): Promise<DashboardPayload> {
  // On Netlify without an explicit VITE_API_URL, load directly from /data/*.json with zero failed API calls
  if (!EXPLICIT_API_URL && !IS_LOCALHOST) {
    return fetchStaticSnapshot(signal);
  }

  try {
    const [summaryRes, statesRes, ticketsRes, insightsRes] = await Promise.all([
      fetch(`${API_BASE}/summary`, { signal }),
      fetch(`${API_BASE}/states`, { signal }),
      fetch(`${API_BASE}/tickets`, { signal }),
      fetch(`${API_BASE}/insights`, { signal }),
    ]);

    if (!summaryRes.ok || !statesRes.ok || !ticketsRes.ok || !insightsRes.ok) {
      throw new Error(
        `API returned status ${summaryRes.status}/${statesRes.status}/${ticketsRes.status}/${insightsRes.status}`
      );
    }

    const [summary, statesData, ticketsData, insights]: [
      SummaryResponse,
      StatesResponse,
      TicketsResponse,
      InsightsResponse,
    ] = await Promise.all([
      summaryRes.json(),
      statesRes.json(),
      ticketsRes.json(),
      insightsRes.json(),
    ]);

    usingStaticSnapshot = false;
    return {
      summary,
      states: statesData.states ?? [],
      tickets: ticketsData.tickets ?? [],
      insights,
      fetchedAt: new Date(),
    };
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    // Graceful fallback to static snapshot if local backend is stopped
    if (!EXPLICIT_API_URL) {
      return fetchStaticSnapshot(signal);
    }
    throw err;
  }
}

export function formatSigned(val: number, decimals = 2, suffix = ""): string {
  const abs = Math.abs(val).toFixed(decimals);
  if (val < 0) return `−${abs}${suffix}`;
  if (val > 0) return `+${abs}${suffix}`;
  return `${abs}${suffix}`;
}

export function formatSentiment(val: number): string {
  if (val === 0) return "0.00";
  const abs = Math.abs(val).toFixed(2);
  return val < 0 ? `−${abs}` : `+${abs}`;
}

export interface MoodVerdict {
  label: string;
  detail: string;
  tone: "danger" | "neutral" | "accent";
}

/**
 * Translates the technical -1.0..+1.0 sentiment score into plain language
 * any everyday voter understands immediately.
 */
export function getMoodVerdict(score: number): MoodVerdict {
  if (score <= -0.65) {
    return {
      label: "Feels very hard",
      detail: "Strong frustration over everyday bills and prices",
      tone: "danger",
    };
  }
  if (score <= -0.35) {
    return {
      label: "Feels hard",
      detail: "Clear strain on household budgets",
      tone: "danger",
    };
  }
  if (score <= -0.1) {
    return {
      label: "Slightly strained",
      detail: "More worry than relief in public talk",
      tone: "danger",
    };
  }
  if (score < 0.1) {
    return {
      label: "Mixed or quiet",
      detail: "Few direct comments on prices or income yet",
      tone: "neutral",
    };
  }
  if (score < 0.4) {
    return {
      label: "Cautiously hopeful",
      detail: "More signs of easing than worry",
      tone: "accent",
    };
  }
  return {
    label: "Feels better",
    detail: "Broad relief over living costs",
    tone: "accent",
  };
}

/**
 * NBS CPI uses Base 2024 = 100, so multiplying by 100 turns any index
 * into what a ₦10,000 shopping basket from 2024 costs today.
 */
export function formatNairaBasket(index?: number): string {
  if (typeof index !== "number" || Number.isNaN(index)) return "—";
  return `₦${Math.round(index * 100).toLocaleString("en-NG")}`;
}

export function describeMonthMove(pct: number): string {
  if (pct > 0.25) return `up ${pct.toFixed(1)}% in Nov`;
  if (pct < -0.25) return `down ${Math.abs(pct).toFixed(1)}% in Nov`;
  return "flat in Nov";
}

export const TICKET_META: Record<string, { label: string; party: string; candidates: string }> = {
  obi_ndc: {
    label: "Peter Obi",
    party: "NDC",
    candidates: "Peter Obi and Rabiu Kwankwaso",
  },
  tinubu_apc: {
    label: "Bola Tinubu",
    party: "APC",
    candidates: "Bola Tinubu and Kashim Shettima",
  },
  atiku_adc: {
    label: "Atiku Abubakar",
    party: "ADC",
    candidates: "Atiku Abubakar and Rotimi Amaechi",
  },
  onor_pdp: {
    label: "Sandy Onor",
    party: "PDP",
    candidates: "Sandy Onor and Emana Amawhe",
  },
  other: {
    label: "Other candidates",
    party: "Other parties",
    candidates: "Other parties and regional leaders",
  },
};

export const PAIN_POINT_META: Record<
  string,
  { label: string; nbsKey: keyof NbsMetrics; nbsLabel: string; note: string }
> = {
  food_prices: {
    label: "Food prices",
    nbsKey: "food_yoy_pct",
    nbsLabel: "Official food price rise (1 year)",
    note: "Staples like rice, garri, beef, and pepper still cost much more than a year ago.",
  },
  fuel_transport: {
    label: "Fuel and transport fares",
    nbsKey: "energy_mom_nov_2026_pct",
    nbsLabel: "Official fuel & energy jump (Nov alone)",
    note: "Energy jumped sharply in November, pushing daily bus, okada, and delivery fares up.",
  },
  jobs_income: {
    label: "Jobs and low pay",
    nbsKey: "goods_mom_nov_2026_pct",
    nbsLabel: "Everyday goods rise (Nov alone)",
    note: "Salaries and small-business profits buy less as everyday goods keep creeping up.",
  },
  electricity_power: {
    label: "Power and NEPA",
    nbsKey: "energy_mom_nov_2026_pct",
    nbsLabel: "Official fuel & energy jump (Nov alone)",
    note: "Unsteady electricity pushes homes and shops onto costly fuel and generators.",
  },
  rent_housing: {
    label: "House rent",
    nbsKey: "services_mom_nov_2026_pct",
    nbsLabel: "Services & housing bills (Nov alone)",
    note: "Urban rent and service charges continued climbing in November.",
  },
};
