import csv
import os
from collections import Counter, defaultdict
from pathlib import Path
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models import PostExtractionRecord, RawPost

app = FastAPI(title="Naija 2027 Pulse API")

_raw_origins = os.environ.get(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
)
ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)

engine = create_engine("sqlite:///pulse.db")
SessionLocal = sessionmaker(bind=engine)

NBS_CSV_PATH = Path("data/nbs_nov_2026.csv")
NBS_TS_PATH = Path("data/nbs_timeseries_2023_2026.csv")

STATE_ALIASES = {
    "abuja": "fct",
    "fct abuja": "fct",
    "federal capital territory": "fct",
    "nassarawa": "nasarawa",
}

STATE_TO_ZONE = {
    "jigawa": "North-West",
    "kaduna": "North-West",
    "kano": "North-West",
    "katsina": "North-West",
    "kebbi": "North-West",
    "sokoto": "North-West",
    "zamfara": "North-West",
    "adamawa": "North-East",
    "bauchi": "North-East",
    "borno": "North-East",
    "gombe": "North-East",
    "taraba": "North-East",
    "yobe": "North-East",
    "benue": "North-Central",
    "fct": "North-Central",
    "kogi": "North-Central",
    "kwara": "North-Central",
    "nasarawa": "North-Central",
    "niger": "North-Central",
    "plateau": "North-Central",
    "ekiti": "South-West",
    "lagos": "South-West",
    "ogun": "South-West",
    "ondo": "South-West",
    "osun": "South-West",
    "oyo": "South-West",
    "abia": "South-East",
    "anambra": "South-East",
    "ebonyi": "South-East",
    "enugu": "South-East",
    "imo": "South-East",
    "akwa ibom": "South-South",
    "bayelsa": "South-South",
    "cross river": "South-South",
    "delta": "South-South",
    "edo": "South-South",
    "rivers": "South-South",
    "national": "National",
}


def normalize_state(name: str | None) -> str:
    if not name:
        return "national"
    cleaned = name.strip().lower().replace(" state", "")
    return STATE_ALIASES.get(cleaned, cleaned)


def load_nbs_data() -> dict[str, dict]:
    """Loads data/nbs_nov_2026.csv into a lookup dict keyed by lowercase state name."""
    data = {}
    if not NBS_CSV_PATH.exists():
        return data

    with NBS_CSV_PATH.open(mode="r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for row in reader:
            # Find the state column regardless of capitalization (e.g., 'state' or 'State')
            state_key = next((k for k in row.keys() if k and "state" in k.lower()), None)
            if not state_key or not row[state_key]:
                continue

            norm = normalize_state(row[state_key])
            parsed = {}
            for k, v in row.items():
                if k == state_key:
                    parsed["state"] = v.strip()
                else:
                    try:
                        parsed[k] = float(v.replace("%", "").strip())
                    except (ValueError, AttributeError):
                        parsed[k] = v
            data[norm] = parsed
    return data


NBS_DATA = load_nbs_data()


def load_nbs_timeseries() -> list[dict]:
    rows: list[dict] = []
    if not NBS_TS_PATH.exists():
        return rows
    with NBS_TS_PATH.open("r", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            def opt_float(k: str):
                val = (r.get(k) or "").strip()
                return float(val) if val != "" else None
            rows.append({
                "period": r["period"],
                "label": r["label"],
                "all_items_index": opt_float("all_items_index"),
                "all_items_yoy_pct": opt_float("all_items_yoy_pct"),
                "food_index": opt_float("food_index"),
                "food_yoy_pct": opt_float("food_yoy_pct"),
                "core_index": opt_float("core_index"),
                "core_yoy_pct": opt_float("core_yoy_pct"),
            })
    return rows


NBS_TIMESERIES = load_nbs_timeseries()


@app.get("/health")
def health_check():
    return {"status": "ok", "nbs_geographies": len(NBS_DATA)}


@app.get("/summary")
def get_summary():
    """High-level pulse: voter intent, top economic pain points, and national NBS baseline."""
    db = SessionLocal()
    try:
        rows = db.query(PostExtractionRecord).all()
    finally:
        db.close()

    total = len(rows)
    if total == 0:
        return {"message": "No processed posts yet. Run app/extractor.py first."}

    intents = Counter(r.voter_intent for r in rows)
    pains = Counter(r.economic_pain_point for r in rows if r.economic_pain_point != "none")
    econ_scores = [r.sentiment_toward_economy for r in rows if r.sentiment_toward_economy != 0.0]

    return {
        "total_posts_analyzed": total,
        "sarcastic_posts": sum(1 for r in rows if r.is_sarcastic),
        "avg_economic_sentiment": round(sum(econ_scores) / len(econ_scores), 3) if econ_scores else 0.0,
        "voter_intent_breakdown": dict(intents),
        "top_economic_pain_points": dict(pains.most_common()),
        "nbs_national_baseline": NBS_DATA.get("national", {}),
    }


@app.get("/states")
def get_state_pulse():
    """Joins state-level AI sentiment & voter intent with NBS November 2026 inflation data."""
    db = SessionLocal()
    try:
        rows = db.query(PostExtractionRecord).all()
    finally:
        db.close()

    grouped = defaultdict(list)
    for r in rows:
        key = normalize_state(r.inferred_state)
        grouped[key].append(r)

    # Include every geography in NBS_DATA (National + all 36 states + FCT) plus any extra keys
    all_keys = set(NBS_DATA.keys()) | set(grouped.keys())

    results = []
    for state_key in all_keys:
        items = grouped.get(state_key, [])
        intents = Counter(i.voter_intent for i in items)
        econ_scores = [i.sentiment_toward_economy for i in items if i.sentiment_toward_economy != 0.0]
        nbs_entry = NBS_DATA.get(state_key, "Not found in CSV")
        display_name = (
            "FCT"
            if state_key == "fct"
            else (
                nbs_entry["state"]
                if isinstance(nbs_entry, dict) and nbs_entry.get("state")
                else state_key.title()
            )
        )
        results.append({
            "state": display_name,
            "zone": STATE_TO_ZONE.get(state_key, "National"),
            "post_count": len(items),
            "avg_economic_sentiment": round(sum(econ_scores) / len(econ_scores), 3) if econ_scores else 0.0,
            "mobilized": intents.get("mobilized", 0),
            "apathetic": intents.get("apathetic", 0),
            "fear_violence": intents.get("fear_violence", 0),
            "nbs_nov_2026": nbs_entry,
        })

    # Sort by most discussed states first, then alphabetically for 0-post states
    results.sort(key=lambda x: (-x["post_count"], x["state"]))
    return {"states": results}


@app.get("/tickets")
def get_ticket_pulse():
    """Breaks down mentions, economic sentiment, and mobilization by 2027 presidential ticket."""
    db = SessionLocal()
    try:
        rows = db.query(PostExtractionRecord).all()
    finally:
        db.close()

    grouped = defaultdict(list)
    for r in rows:
        if r.mentioned_ticket and r.mentioned_ticket != "none":
            grouped[r.mentioned_ticket].append(r)

    results = []
    for ticket, items in grouped.items():
        intents = Counter(i.voter_intent for i in items)
        econ_scores = [i.sentiment_toward_economy for i in items if i.sentiment_toward_economy != 0.0]
        results.append({
            "ticket": ticket,
            "mentions": len(items),
            "avg_economic_sentiment": round(sum(econ_scores) / len(econ_scores), 3) if econ_scores else 0.0,
            "mobilized": intents.get("mobilized", 0),
            "apathetic": intents.get("apathetic", 0),
        })

    results.sort(key=lambda x: x["mentions"], reverse=True)
    return {"tickets": results}


@app.get("/posts")
def get_sample_posts(
    state: str | None = Query(default=None),
    pain_point: str | None = Query(default=None),
    voter_intent: str | None = Query(default=None),
    sarcastic_only: bool = Query(default=False),
    limit: int = Query(default=12, ge=1, le=40),
):
    """Returns real analyzed public posts with filters for state, pain point, intent, or sarcasm."""
    db = SessionLocal()
    try:
        rows = (
            db.query(RawPost, PostExtractionRecord)
            .join(PostExtractionRecord, RawPost.id == PostExtractionRecord.raw_post_id)
            .order_by(RawPost.id.desc())
            .all()
        )
    finally:
        db.close()

    target_state = normalize_state(state) if state else None
    matched = []
    for raw, ext in rows:
        ext_state = normalize_state(ext.inferred_state)
        if target_state and ext_state != target_state:
            continue
        if pain_point and ext.economic_pain_point != pain_point:
            continue
        if voter_intent and ext.voter_intent != voter_intent:
            continue
        if sarcastic_only and not ext.is_sarcastic:
            continue

        # Clean up leading Nairaland thread prefix slightly for readable display while preserving full context
        clean_text = (raw.text or "").replace("\n", " ").strip()
        if len(clean_text) < 25:
            continue

        matched.append({
            "id": raw.id,
            "source": raw.source,
            "text": clean_text[:360] + ("…" if len(clean_text) > 360 else ""),
            "language": ext.language,
            "is_sarcastic": ext.is_sarcastic,
            "economic_pain_point": ext.economic_pain_point,
            "mentioned_ticket": ext.mentioned_ticket,
            "sentiment_toward_economy": ext.sentiment_toward_economy,
            "voter_intent": ext.voter_intent,
            "inferred_state": (
                "FCT"
                if ext_state == "fct"
                else (
                    NBS_DATA[ext_state]["state"]
                    if ext_state in NBS_DATA and ext_state != "national"
                    else None
                )
            ),
            "reasoning": ext.reasoning,
        })

    # Prioritize posts with rich economic/civic signal (non-zero sentiment or explicit intent/sarcasm)
    matched.sort(
        key=lambda p: (
            1 if p["is_sarcastic"] else 0,
            1 if p["sentiment_toward_economy"] != 0.0 else 0,
            1 if p["economic_pain_point"] != "none" else 0,
            1 if p["voter_intent"] != "unstated" else 0,
            p["id"],
        ),
        reverse=True,
    )

    return {"total_matching": len(matched), "posts": matched[:limit]}


@app.get("/insights")
def get_insights():
    """Returns 4-year NBS basket timeseries, platform personality, language sarcasm, and pain severity."""
    db = SessionLocal()
    try:
        rows = (
            db.query(RawPost, PostExtractionRecord)
            .join(PostExtractionRecord, RawPost.id == PostExtractionRecord.raw_post_id)
            .all()
        )
    finally:
        db.close()

    by_source = defaultdict(list)
    by_lang = defaultdict(list)
    by_pain = defaultdict(list)

    for raw, ext in rows:
        by_source[raw.source or "other"].append(ext)
        by_lang[ext.language or "english"].append(ext)
        if ext.economic_pain_point and ext.economic_pain_point != "none":
            by_pain[ext.economic_pain_point].append(ext)

    platforms = []
    for src, items in sorted(by_source.items(), key=lambda kv: -len(kv[1])):
        econ = [i.sentiment_toward_economy for i in items if i.sentiment_toward_economy != 0.0]
        sarc = sum(1 for i in items if i.is_sarcastic)
        mob = sum(1 for i in items if i.voter_intent == "mobilized")
        platforms.append({
            "source": src,
            "posts": len(items),
            "avg_sentiment": round(sum(econ) / len(econ), 3) if econ else 0.0,
            "sarcastic": sarc,
            "sarcasm_pct": round((sarc / len(items)) * 100, 1) if items else 0.0,
            "mobilized": mob,
            "mobilization_pct": round((mob / len(items)) * 100, 1) if items else 0.0,
        })

    languages = []
    for lang, items in sorted(by_lang.items(), key=lambda kv: -len(kv[1])):
        sarc = sum(1 for i in items if i.is_sarcastic)
        languages.append({
            "language": lang,
            "posts": len(items),
            "sarcastic": sarc,
            "sarcasm_pct": round((sarc / len(items)) * 100, 1) if items else 0.0,
        })

    pain_severity = []
    for pain, items in sorted(by_pain.items(), key=lambda kv: -len(kv[1])):
        econ = [i.sentiment_toward_economy for i in items if i.sentiment_toward_economy != 0.0]
        pain_severity.append({
            "pain_point": pain,
            "count": len(items),
            "avg_sentiment": round(sum(econ) / len(econ), 3) if econ else 0.0,
        })

    return {
        "timeseries": NBS_TIMESERIES,
        "platforms": platforms,
        "languages": languages,
        "pain_severity": pain_severity,
    }
