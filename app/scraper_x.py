import os
import sys
from datetime import datetime, timezone
from dotenv import load_dotenv
import httpx
import time
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models import Base, RawPost

load_dotenv()
TWITTERAPI_KEY = os.environ["TWITTERAPI_KEY"]

engine = create_engine("sqlite:///pulse.db")
Base.metadata.create_all(engine)
SessionLocal = sessionmaker(bind=engine)

SEARCH_URL = "https://api.twitterapi.io/twitter/tweet/advanced_search"

QUERIES = [
    '(Lagos OR Kano OR Abuja OR Abia OR Rivers) (inflation OR "food prices" OR rice OR fuel OR transport) -filter:retweets',
    '(Kaduna OR Enugu OR Ibadan OR Oyo OR Benue OR Plateau OR Imo OR Delta) (inflation OR rice OR fuel OR transport OR rent OR light) Nigeria -filter:retweets',
    '(Adamawa OR Ebonyi OR Anambra OR Ogun OR Katsina OR Borno OR Yobe OR Taraba) (food OR market OR inflation OR hunger OR election) Nigeria -filter:retweets',
    '(Tinubu OR Obi OR Atiku OR "2027") (inflation OR hunger OR economy OR garri OR fuel) Nigeria -filter:retweets',
    '("Band A" OR NEPA OR electricity OR "house rent" OR "minimum wage" OR salary) Nigeria -filter:retweets',
    '("no go vote" OR "will vote" OR PVC OR "January 16" OR "Vote NDC" OR "Vote APC" OR "Vote ADC") Nigeria -filter:retweets',
]


def fetch_tweets(query: str, max_pages: int = 2) -> list[dict]:
    headers = {"X-API-Key": TWITTERAPI_KEY}
    tweets = []
    cursor = ""

    with httpx.Client(headers=headers, timeout=45.0) as client:
        for page in range(max_pages):
            params = {"query": query, "queryType": "Latest"}
            if cursor:
                params["cursor"] = cursor

            data = None
            for attempt in range(3):
                try:
                    resp = client.get(SEARCH_URL, params=params)
                    if resp.status_code in (429, 502, 503, 504):
                        wait = 8 * (attempt + 1)
                        print(f"HTTP {resp.status_code} on page {page + 1}, retrying in {wait}s...")
                        time.sleep(wait)
                        continue
                    resp.raise_for_status()
                    data = resp.json()
                    break
                except httpx.ReadTimeout:
                    wait = 8 * (attempt + 1)
                    print(f"Timeout on page {page + 1}, retrying in {wait}s...")
                    time.sleep(wait)

            if not data:
                print(f"Skipping remaining pages for query: {query[:40]}...")
                break

            for t in data.get("tweets", []):
                text = (t.get("text") or "").strip()
                if len(text) < 20:
                    continue

                raw_date = t.get("createdAt")
                try:
                    posted_at = datetime.strptime(raw_date, "%a %b %d %H:%M:%S %z %Y").replace(tzinfo=None)
                except Exception:
                    posted_at = datetime.now(timezone.utc).replace(tzinfo=None)

                tweets.append({
                    "source": "x",
                    "external_id": f"x_{t['id']}",
                    "author_handle": (t.get("author") or {}).get("userName"),
                    "text": text[:1000],
                    "posted_at": posted_at,
                })

            time.sleep(6)  # Respect free-tier 1 req / 5s limit
            if not data.get("has_next_page") or not data.get("next_cursor"):
                break
            cursor = data["next_cursor"]

    return tweets


def save_posts(posts: list[dict]) -> int:
    db = SessionLocal()
    inserted = 0
    try:
        for p in posts:
            if not db.query(RawPost).filter_by(external_id=p["external_id"]).first():
                db.add(RawPost(**p))
                inserted += 1
        db.commit()
    finally:
        db.close()
    return inserted


MISSING_STATE_QUERIES = [
    '("Akwa Ibom" OR "Cross River" OR Uyo OR Calabar OR Imo OR Owerri) (inflation OR fuel OR food OR prices OR economy OR 2027 OR election OR vote) -filter:retweets',
    '(Bauchi OR Gombe OR Jigawa OR Katsina OR Sokoto OR Zamfara) (inflation OR food OR rice OR fuel OR economy OR 2027 OR election OR vote) Nigeria -filter:retweets',
    '(Kogi OR "Niger State" OR Minna OR Ondo OR Akure OR Plateau OR Jos) (inflation OR food OR fuel OR prices OR economy OR 2027 OR election OR vote) Nigeria -filter:retweets',
]


if __name__ == "__main__":
    active_queries = MISSING_STATE_QUERIES if "--missing-states" in sys.argv else QUERIES
    total_saved = 0
    for q in active_queries:
        print(f"Searching: {q[:60]}...")
        batch = fetch_tweets(q, max_pages=2)
        saved = save_posts(batch)
        total_saved += saved
        print(f"  -> Fetched {len(batch)}, saved {saved} new tweets")
    print(f"Done. Total new X posts saved to pulse.db: {total_saved}")