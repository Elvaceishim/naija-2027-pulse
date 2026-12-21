"""
Generates 6 publication-grade, 300-DPI PNG charts in charts/ using the same
cool editorial broadsheet palette as the Naija 2027 Pulse web dashboard.

Usage:
    MPLCONFIGDIR=/tmp/mpl python scripts/generate_charts.py
"""

import csv
import os
import sys
from pathlib import Path

os.environ.setdefault("MPLCONFIGDIR", "/tmp/mpl")

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app, SessionLocal, PostExtractionRecord  # noqa: E402

CHARTS_DIR = ROOT / "charts"
CHARTS_DIR.mkdir(parents=True, exist_ok=True)

# Exact editorial palette matching frontend/src/index.css
BG = "#F4F7F9"
SURFACE = "#FFFFFF"
TEXT = "#0F1B26"
MUTED = "#445668"
LINE = "#CBD6E1"
ACCENT = "#0B6E4F"
DANGER = "#B91C3C"
BLUE = "#1D4E89"
SOFT_BLUE = "#D7E4F2"

plt.rcParams.update({
    "figure.facecolor": BG,
    "axes.facecolor": SURFACE,
    "axes.edgecolor": LINE,
    "axes.labelcolor": MUTED,
    "xtick.color": MUTED,
    "ytick.color": TEXT,
    "text.color": TEXT,
    "font.family": "DejaVu Sans",
    "axes.spines.top": False,
    "axes.spines.right": False,
    "grid.color": "#DCE4EC",
    "grid.linestyle": "--",
    "grid.linewidth": 0.7,
})


def add_header_footer(fig, title: str, subtitle: str, source: str):
    fig.text(0.06, 0.94, title, fontsize=16, fontweight="bold", color=TEXT, ha="left", va="top")
    fig.text(0.06, 0.885, subtitle, fontsize=10.5, color=MUTED, ha="left", va="top")
    fig.text(0.06, 0.02, source, fontsize=8.5, color=MUTED, ha="left", va="bottom")


def compute_current_eval_metrics() -> dict[str, float] | None:
    golden_path = ROOT / "eval" / "golden_set.csv"
    if not golden_path.exists():
        return None
    db = SessionLocal()
    try:
        preds = {r.raw_post_id: r for r in db.query(PostExtractionRecord).all()}
    finally:
        db.close()

    def score_dir(s: float) -> str:
        return "negative" if s <= -0.1 else ("positive" if s >= 0.1 else "neutral")

    total = 0
    correct = {"voter_intent": 0, "mentioned_ticket": 0, "pain_point": 0, "econ_direction": 0}
    tp = fp = fn = 0
    with golden_path.open("r", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            if not row["gold_voter_intent"].strip():
                continue
            pred = preds.get(int(row["raw_post_id"]))
            if not pred:
                continue
            total += 1
            gold_sarc = row["gold_is_sarcastic"].strip().lower() in ("true", "1", "yes")
            if pred.is_sarcastic and gold_sarc:
                tp += 1
            elif pred.is_sarcastic and not gold_sarc:
                fp += 1
            elif not pred.is_sarcastic and gold_sarc:
                fn += 1
            if pred.voter_intent == row["gold_voter_intent"].strip().lower():
                correct["voter_intent"] += 1
            if pred.mentioned_ticket == row["gold_mentioned_ticket"].strip().lower():
                correct["mentioned_ticket"] += 1
            if pred.economic_pain_point == row["gold_pain_point"].strip().lower():
                correct["pain_point"] += 1
            if score_dir(pred.sentiment_toward_economy) == row["gold_econ_direction"].strip().lower():
                correct["econ_direction"] += 1

    if total == 0:
        return None
    prec = tp / (tp + fp) if (tp + fp) else 0.0
    rec = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
    return {
        "Voter intent": round(correct["voter_intent"] / total * 100, 1),
        "Candidate ticket": round(correct["mentioned_ticket"] / total * 100, 1),
        "Pain point": round(correct["pain_point"] / total * 100, 1),
        "Econ direction": round(correct["econ_direction"] / total * 100, 1),
        "Sarcasm F1": round(f1 * 100, 1),
    }


def main():
    client = TestClient(app)
    summary = client.get("/summary").json()
    states = client.get("/states").json()["states"]
    tickets = client.get("/tickets").json()["tickets"]
    insights = client.get("/insights").json()

    total_posts = summary["total_posts_analyzed"]

    # 1. 4-Year Basket Cost vs YoY Inflation (2-panel editorial chart)
    ts = insights["timeseries"]
    labels = [p["label"] for p in ts]
    x = np.arange(len(ts))
    food_naira = [p["food_index"] * 100 for p in ts]
    all_naira = [p["all_items_index"] * 100 for p in ts]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13, 5.6))
    fig.subplots_adjust(left=0.07, right=0.96, top=0.78, bottom=0.14, wspace=0.22)

    ax1.plot(x, food_naira, color=DANGER, lw=2.5, label="Food basket")
    ax1.plot(x, all_naira, color=BLUE, lw=2.0, label="All household items")
    ax1.axhline(10000, color=ACCENT, ls="--", lw=1.1, alpha=0.8)
    ax1.text(1, 10280, "2024 Base (N10,000)", fontsize=8.5, color=ACCENT, fontweight="bold")
    ax1.annotate(f"N{int(round(food_naira[0])):,}", (0, food_naira[0]), xytext=(6, -14), textcoords="offset points", fontsize=8.5, color=DANGER, fontweight="bold")
    ax1.annotate(f"N{int(round(food_naira[-1])):,}", (x[-1], food_naira[-1]), xytext=(-44, 11), textcoords="offset points", fontsize=9.5, color=DANGER, fontweight="bold")
    ax1.set_title("A. Cost of a 2024 N10,000 basket (Jan 2023 - Nov 2026)", fontsize=10.5, fontweight="bold", loc="left", pad=10)
    ax1.set_xticks(x[::8])
    ax1.set_xticklabels([labels[i] for i in range(0, len(labels), 8)], fontsize=8.5)
    ax1.set_ylim(5000, 17500)
    ax1.yaxis.set_major_formatter(lambda v, _: f"N{int(v/1000)}k")
    ax1.grid(axis="y")
    ax1.legend(frameon=False, fontsize=9, loc="upper left")

    yoy_pts = [p for p in ts if p["all_items_yoy_pct"] is not None]
    x2 = np.arange(len(yoy_pts))
    ax2.plot(x2, [p["food_yoy_pct"] for p in yoy_pts], color=DANGER, lw=2.5, label="Food YoY (%)")
    ax2.plot(x2, [p["all_items_yoy_pct"] for p in yoy_pts], color=BLUE, lw=2.0, label="Headline YoY (%)")
    ax2.annotate(f"{yoy_pts[-1]['food_yoy_pct']:.1f}%", (x2[-1], yoy_pts[-1]["food_yoy_pct"]), xytext=(-26, 14), textcoords="offset points", fontsize=9.5, color=DANGER, fontweight="bold")
    ax2.annotate(f"{yoy_pts[-1]['all_items_yoy_pct']:.1f}%", (x2[-1], yoy_pts[-1]["all_items_yoy_pct"]), xytext=(-32, -14), textcoords="offset points", fontsize=9.5, color=BLUE, fontweight="bold")
    ax2.set_title("B. Official Yearly Inflation Rate (Jan 2024 - Nov 2026)", fontsize=10.5, fontweight="bold", loc="left", pad=10)
    ax2.set_xticks(x2[::6])
    ax2.set_xticklabels([yoy_pts[i]["label"] for i in range(0, len(yoy_pts), 6)], fontsize=8.5)
    ax2.set_ylim(0, 44)
    ax2.yaxis.set_major_formatter(lambda v, _: f"{int(v)}%")
    ax2.grid(axis="y")
    ax2.legend(frameon=False, fontsize=9, loc="upper right")

    add_header_footer(
        fig,
        "Why 13.9% inflation still feels heavy in Nigeria",
        "Yearly inflation cooled, but a food basket that cost N6,286 in Jan 2023 now costs N15,131 (more than 2.4x).",
        "Source: National Bureau of Statistics (NBS) Composite CPI, Base 2024 = 100 | Naija 2027 Pulse",
    )
    fig.savefig(CHARTS_DIR / "01_four_year_basket.png", dpi=300)
    plt.close(fig)

    # 2. Pain Point Volume vs Emotional Severity
    pain_map = {
        "electricity_power": "Power & NEPA",
        "food_prices": "Food prices",
        "fuel_transport": "Fuel & transport",
        "jobs_income": "Jobs & low pay",
        "rent_housing": "House rent",
    }
    pains = [p for p in insights["pain_severity"] if p["count"] >= 2]
    p_labels = [pain_map.get(p["pain_point"], p["pain_point"]) for p in pains]
    p_counts = [p["count"] for p in pains]
    p_anger = [abs(p["avg_sentiment"]) for p in pains]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 5.0))
    fig.subplots_adjust(left=0.14, right=0.95, top=0.77, bottom=0.14, wspace=0.28)
    y = np.arange(len(pains))[::-1]

    ax1.barh(y, p_counts, color=BLUE, height=0.55)
    for yi, c in zip(y, p_counts):
        ax1.text(c + 1.5, yi, f"{c} posts", va="center", fontsize=9.5, fontweight="bold")
    ax1.set_yticks(y)
    ax1.set_yticklabels(p_labels, fontsize=10, fontweight="bold")
    ax1.set_xlim(0, max(p_counts) * 1.25)
    ax1.set_title("A. How often each issue comes up", fontsize=10.5, fontweight="bold", loc="left", pad=8)
    ax1.grid(axis="x")

    ax2.barh(y, p_anger, color=DANGER, height=0.55)
    for yi, a in zip(y, p_anger):
        ax2.text(a + 0.02, yi, f"-{a:.2f}", va="center", fontsize=9.5, fontweight="bold", color=DANGER)
    ax2.set_yticks(y)
    ax2.set_yticklabels(["" for _ in p_labels])
    ax2.set_xlim(0, 1.05)
    ax2.set_title("B. How harsh the mood is (0 to -1.0)", fontsize=10.5, fontweight="bold", loc="left", pad=8)
    ax2.grid(axis="x")

    add_header_footer(
        fig,
        "Power & NEPA comes up most, but food prices trigger the harshest anger",
        f"Comparison of mention volume vs. average economic sentiment across {total_posts:,} analyzed posts.",
        "Source: Naija 2027 Pulse (YouTube, Nairaland, X) structured via Gemini 3.5 Flash Lite + Pydantic",
    )
    fig.savefig(CHARTS_DIR / "02_pain_volume_vs_severity.png", dpi=300)
    plt.close(fig)

    # 3. Platform Personalities & Pidgin Sarcasm
    plats = insights["platforms"]
    p_names = [{"nairaland": "Nairaland", "youtube": "YouTube", "x": "X (Twitter)"}.get(p["source"], p["source"]) for p in plats]
    langs = [l for l in insights["languages"] if l["language"] in ("english", "pidgin", "code_switched")]
    l_names = [{"english": "English", "pidgin": "Nigerian Pidgin", "code_switched": "Mixed language"}.get(l["language"], l["language"]) for l in langs]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.5, 5.2))
    fig.subplots_adjust(left=0.07, right=0.96, top=0.77, bottom=0.15, wspace=0.25)

    px = np.arange(len(plats))
    w = 0.34
    ax1.bar(px - w / 2, [p["mobilization_pct"] for p in plats], width=w, color=ACCENT, label="Urging votes (%)")
    ax1.bar(px + w / 2, [p["sarcasm_pct"] for p in plats], width=w, color=DANGER, label="Sarcasm rate (%)")
    for i, p in enumerate(plats):
        ax1.text(i - w / 2, p["mobilization_pct"] + 0.6, f"{p['mobilization_pct']:.1f}%", ha="center", fontsize=8.5, fontweight="bold", color=ACCENT)
        ax1.text(i + w / 2, p["sarcasm_pct"] + 0.6, f"{p['sarcasm_pct']:.1f}%", ha="center", fontsize=8.5, fontweight="bold", color=DANGER)
    ax1.set_xticks(px)
    ax1.set_xticklabels([f"{n}\n(n={p['posts']})" for n, p in zip(p_names, plats)], fontsize=9.5)
    ax1.set_ylim(0, max(p["mobilization_pct"] for p in plats) * 1.3)
    ax1.set_title("A. Mobilization & sarcasm by platform", fontsize=10.5, fontweight="bold", loc="left", pad=8)
    ax1.grid(axis="y")
    ax1.legend(frameon=False, fontsize=9)

    lx = np.arange(len(langs))
    l_vals = [l["sarcasm_pct"] for l in langs]
    colors = [DANGER if l["language"] == "pidgin" else BLUE for l in langs]
    ax2.bar(lx, l_vals, width=0.5, color=colors)
    for i, l in enumerate(langs):
        ax2.text(i, l["sarcasm_pct"] + 0.6, f"{l['sarcasm_pct']:.1f}%\n({l['sarcastic']}/{l['posts']})", ha="center", fontsize=8.5, fontweight="bold")
    ax2.set_xticks(lx)
    ax2.set_xticklabels(l_names, fontsize=9.5)
    ax2.set_ylim(0, max(l_vals) * 1.35)
    ax2.set_title("B. Sarcasm rate by language", fontsize=10.5, fontweight="bold", loc="left", pad=8)
    ax2.grid(axis="y")

    add_header_footer(
        fig,
        "X leads voter mobilization; Nigerian Pidgin is nearly 3x more sarcastic than English",
        f"Cross-platform and multilingual breakdown across {total_posts:,} Nigerian civic posts.",
        "Source: Naija 2027 Pulse | https://naijapulse2027.netlify.app",
    )
    fig.savefig(CHARTS_DIR / "03_platform_and_pidgin_sarcasm.png", dpi=300)
    plt.close(fig)

    # 4. 2027 Candidates: Mentions vs Mobilization Conversion
    t_map = {"tinubu_apc": "Bola Tinubu\n(APC)", "obi_ndc": "Peter Obi\n(NDC)", "atiku_adc": "Atiku Abubakar\n(ADC)", "other": "Other\nparties"}
    top_t = [t for t in tickets if t["mentions"] >= 5]
    fig, ax = plt.subplots(figsize=(10.5, 5.2))
    fig.subplots_adjust(left=0.17, right=0.92, top=0.77, bottom=0.14)
    ty = np.arange(len(top_t))[::-1]
    mentions = [t["mentions"] for t in top_t]
    mobs = [t["mobilized"] for t in top_t]

    ax.barh(ty, mentions, color=SOFT_BLUE, height=0.58, label="Total mentions")
    ax.barh(ty, mobs, color=ACCENT, height=0.58, label="Explicitly urging votes (mobilized)")
    for yi, t in zip(ty, top_t):
        conv = (t["mobilized"] / t["mentions"] * 100) if t["mentions"] else 0
        ax.text(t["mentions"] + 5, yi, f"{t['mentions']} mentions  ({t['mobilized']} mobilized = {conv:.1f}%)", va="center", fontsize=9.5, fontweight="bold")
    ax.set_yticks(ty)
    ax.set_yticklabels([t_map.get(t["ticket"], t["ticket"]) for t in top_t], fontsize=10, fontweight="bold")
    ax.set_xlim(0, max(mentions) * 1.48)
    ax.grid(axis="x")
    ax.legend(frameon=False, fontsize=9.5, loc="lower right")

    add_header_footer(
        fig,
        "2027 Presidential Race: Mention volume vs. voter mobilization",
        "Tinubu/APC draws the most total discussion, while Obi/NDC converts the highest share into explicit calls to vote.",
        f"Source: Naija 2027 Pulse ({total_posts:,} posts across YouTube, Nairaland, X)",
    )
    fig.savefig(CHARTS_DIR / "04_candidates_mobilization.png", dpi=300)
    plt.close(fig)

    # 5. All 37 States: November 2026 Monthly Food Price Shock (Top 10 rises vs Bottom 10 dips)
    st_only = [s for s in states if s["state"] != "National" and isinstance(s["nbs_nov_2026"], dict)]
    st_sorted = sorted(st_only, key=lambda s: s["nbs_nov_2026"]["food_mom_pct"], reverse=True)
    extremes = st_sorted[:10] + st_sorted[-10:]
    ey = np.arange(len(extremes))[::-1]
    evals = [s["nbs_nov_2026"]["food_mom_pct"] for s in extremes]

    fig, ax = plt.subplots(figsize=(11, 7.6))
    fig.subplots_adjust(left=0.16, right=0.94, top=0.84, bottom=0.09)
    ax.barh(ey, evals, color=[DANGER if v >= 0 else ACCENT for v in evals], height=0.68)
    ax.axvline(0, color=TEXT, lw=1.0)
    for yi, s in zip(ey, extremes):
        v = s["nbs_nov_2026"]["food_mom_pct"]
        basket = int(round(s["nbs_nov_2026"]["food_index_nov_2026"] * 100))
        if v >= 0:
            ax.text(v + 0.3, yi, f"+{v:.1f}%  (N{basket:,})", va="center", ha="left", fontsize=8.5, fontweight="bold", color=DANGER)
        else:
            ax.text(v - 0.3, yi, f"{v:.1f}%  (N{basket:,})", va="center", ha="right", fontsize=8.5, fontweight="bold", color=ACCENT)
    ax.set_yticks(ey)
    ax.set_yticklabels([f"{s['state']} ({s['zone']})" for s in extremes], fontsize=9)
    ax.set_xlim(-14.5, 17.5)
    ax.xaxis.set_major_formatter(lambda v, _: f"{v:+.0f}%")
    ax.grid(axis="x")
    add_header_footer(
        fig,
        "Biggest November 2026 food price jumps vs. dips across Nigeria",
        "Month-on-month NBS food price change (with current cost of a 2024 N10,000 food basket in parentheses).",
        "Source: NBS November 2026 State CPI (Base 2024 = 100) | Naija 2027 Pulse",
    )
    fig.savefig(CHARTS_DIR / "05_states_nov_food_shock.png", dpi=300)
    plt.close(fig)

    # 6. Eval Before vs After Prompt Tuning
    before = {
        "Voter intent": 90.0,
        "Candidate ticket": 88.0,
        "Pain point": 76.0,
        "Econ direction": 78.0,
        "Sarcasm F1": 62.1,
    }
    after = compute_current_eval_metrics()
    if after:
        metrics = list(before.keys())
        bx = np.arange(len(metrics))
        bw = 0.35
        fig, ax = plt.subplots(figsize=(11, 5.2))
        fig.subplots_adjust(left=0.07, right=0.96, top=0.77, bottom=0.14)
        ax.bar(bx - bw / 2, [before[m] for m in metrics], width=bw, color=SOFT_BLUE, edgecolor=BLUE, lw=1.0, label="Prompt v1 (Baseline)")
        ax.bar(bx + bw / 2, [after[m] for m in metrics], width=bw, color=ACCENT, label="Prompt v3 (Few-shot + rules)")
        for i, m in enumerate(metrics):
            b_v, a_v = before[m], after[m]
            delta = a_v - b_v
            sign = "+" if delta >= 0 else ""
            ax.text(i - bw / 2, b_v + 1.5, f"{b_v:.1f}%", ha="center", fontsize=8.5, color=MUTED)
            ax.text(i + bw / 2, a_v + 1.5, f"{a_v:.1f}%\n({sign}{delta:.1f})", ha="center", fontsize=8.5, fontweight="bold", color=ACCENT if delta >= 0 else DANGER)
        ax.set_xticks(bx)
        ax.set_xticklabels(metrics, fontsize=10, fontweight="bold")
        ax.set_ylim(0, 112)
        ax.yaxis.set_major_formatter(lambda v, _: f"{int(v)}%")
        ax.grid(axis="y")
        ax.legend(frameon=False, fontsize=9.5, loc="upper right")
        add_header_footer(
            fig,
            "Prompt engineering impact: Before vs. After on 50-post blind benchmark",
            "Measured on identical stratified sample (Nigerian Pidgin, sarcasm, economic pain points) with Gemini 3.5 Flash Lite.",
            "Source: eval/evaluate.py against eval/golden_set.csv (n = 50)",
        )
        fig.savefig(CHARTS_DIR / "06_eval_before_after.png", dpi=300)
        plt.close(fig)

    print("Generated charts in charts/:", sorted(p.name for p in CHARTS_DIR.glob("*.png")))


if __name__ == "__main__":
    main()
