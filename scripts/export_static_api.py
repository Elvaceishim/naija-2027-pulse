"""
Exports live FastAPI responses (/summary, /states, /tickets, /posts) from pulse.db
and data/nbs_nov_2026.csv into frontend/public/data/*.json so the dashboard deploys
zero-cost on Netlify with instant CDN loads and no backend cold starts.

Run anytime after extracting new posts:
    python scripts/export_static_api.py
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402

OUT_DIR = ROOT / "frontend" / "public" / "data"


def export_snapshot() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    client = TestClient(app)

    summary = client.get("/summary").json()
    states = client.get("/states").json()
    tickets = client.get("/tickets").json()
    insights = client.get("/insights").json()
    # Export a rich sample pool (up to 400 prioritized posts) for instant client-side filtering
    posts_resp = client.get("/posts?limit=40")
    assert posts_resp.status_code == 200

    # Pull broader pool directly via DB join (using same logic as /posts) so every state & filter has quotes
    from app.main import SessionLocal, RawPost, PostExtractionRecord, normalize_state, NBS_DATA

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

    all_posts = []
    for raw, ext in rows:
        clean_text = (raw.text or "").replace("\n", " ").strip()
        if len(clean_text) < 25:
            continue
        ext_state = normalize_state(ext.inferred_state)
        all_posts.append({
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

    all_posts.sort(
        key=lambda p: (
            1 if p["is_sarcastic"] else 0,
            1 if p["sentiment_toward_economy"] != 0.0 else 0,
            1 if p["economic_pain_point"] != "none" else 0,
            1 if p["voter_intent"] != "unstated" else 0,
            p["id"],
        ),
        reverse=True,
    )

    # Keep a compact, mobile-friendly static pool (~180-220 posts) while guaranteeing:
    # - up to 4 top posts for every state (all 37 states + National)
    # - up to 12 top posts for every VoicesSection filter (all, sarcasm, each pain point, mobilized)
    selected_ids: set[int] = set()
    state_counts: dict[str, int] = {}
    filter_counts: dict[str, int] = {}

    def include_if_needed(post: dict) -> bool:
        st_key = post["inferred_state"] or "National"
        if state_counts.get(st_key, 0) < 4:
            state_counts[st_key] = state_counts.get(st_key, 0) + 1
            return True
        if post["is_sarcastic"] and filter_counts.get("sarcastic", 0) < 12:
            filter_counts["sarcastic"] = filter_counts.get("sarcastic", 0) + 1
            return True
        pain = post["economic_pain_point"]
        if pain != "none" and filter_counts.get(f"pain:{pain}", 0) < 12:
            filter_counts[f"pain:{pain}"] = filter_counts.get(f"pain:{pain}", 0) + 1
            return True
        if post["voter_intent"] == "mobilized" and filter_counts.get("mobilized", 0) < 12:
            filter_counts["mobilized"] = filter_counts.get("mobilized", 0) + 1
            return True
        if filter_counts.get("all", 0) < 16:
            filter_counts["all"] = filter_counts.get("all", 0) + 1
            return True
        return False

    compact_posts = []
    for post in all_posts:
        if post["id"] not in selected_ids and include_if_needed(post):
            selected_ids.add(post["id"])
            compact_posts.append(post)

    payloads = {
        "summary.json": summary,
        "states.json": states,
        "tickets.json": tickets,
        "insights.json": insights,
        "posts.json": {"total_matching": len(all_posts), "posts": compact_posts},
    }

    for fname, data in payloads.items():
        path = OUT_DIR / fname
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"Wrote {path.relative_to(ROOT)} ({path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    export_snapshot()
