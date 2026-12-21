import hashlib
import sys
import time
from datetime import datetime, timezone
import httpx
from bs4 import BeautifulSoup
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models import Base, RawPost
from urllib.parse import quote_plus, urljoin
import re

engine = create_engine("sqlite:///pulse.db")
Base.metadata.create_all(engine)
SessionLocal = sessionmaker(bind=engine)

KEYWORDS = [
    "tinubu", "obi", "atiku", "inec", "2027", "election", "ndc", "apc", "adc", "pdp",
    "inflation", "fuel", "petrol", "subsidy", "rice", "garri", "economy", "vote", "pvc",
    "market", "price", "hunger", "salary", "rent", "nepa", "band a", "electricity",
    "power", "transport", "nbs", "lagos", "kano", "abuja", "rivers", "adamawa",
    "kaduna", "enugu", "abia", "oyo", "benue", "plateau", "ebonyi", "imo", "delta",
]

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
}


def fetch_nairaland_replies(
    sections=("politics", "business"),
    pages_per_section: int = 3,
    max_threads_per_section: int = 18,
    max_replies_per_thread: int = 25,
) -> list[dict]:
    posts = []
    seen_threads: set[str] = set()
    with httpx.Client(headers=HEADERS, timeout=15.0, follow_redirects=True) as client:
        for section in sections:
            matched_links = []
            for page in range(pages_per_section):
                url = f"https://www.nairaland.com/{section}" if page == 0 else f"https://www.nairaland.com/{section}/{page}"
                try:
                    resp = client.get(url)
                    resp.raise_for_status()
                except Exception as e:
                    print(f"Skipping listing {url}: {e}")
                    continue
                soup = BeautifulSoup(resp.text, "html.parser")
                for a in soup.select("table tr td b a"):
                    title = a.get_text(strip=True)
                    href = a.get("href", "")
                    full_url = urljoin("https://www.nairaland.com", href)
                    if (
                        full_url not in seen_threads
                        and re.search(r"nairaland\.com/\d+/", full_url)
                        and any(k in title.lower() for k in KEYWORDS)
                    ):
                        seen_threads.add(full_url)
                        matched_links.append((title, full_url))
                time.sleep(0.8)

            print(f"Found {len(matched_links)} matching threads in /{section}")

            for title, href in matched_links[:max_threads_per_section]:
                time.sleep(1.2)  # Be polite so Nairaland doesn't block you
                try:
                    t_resp = client.get(href)
                    t_soup = BeautifulSoup(t_resp.text, "html.parser")
                    # Nairaland comment bodies live in <div class="narrow">
                    for idx, div in enumerate(t_soup.select("div.narrow")[:max_replies_per_thread]):
                        # Remove quoted replies so we don't duplicate text
                        for quote in div.select("blockquote"):
                            quote.decompose()
                        text = div.get_text(" ", strip=True)
                        if len(text) < 25:
                            continue
                        ext_id = f"nl_{hashlib.md5(f'{href}_{idx}'.encode()).hexdigest()}"
                        posts.append({
                            "source": "nairaland",
                            "external_id": ext_id,
                            "author_handle": None,
                            "text": f"[Thread: {title}] {text[:800]}",
                            "posted_at": datetime.now(timezone.utc).replace(tzinfo=None),
                        })
                except Exception as e:
                    print(f"Skipping thread {href}: {e}")
    return posts


MISSING_STATE_SEARCHES = [
    "Bauchi inflation food fuel 2027",
    "Kogi Lokoja economy 2027 election",
    "Niger State Minna food fuel 2027",
    "Zamfara Gusau economy food 2027",
    "Benue Borno Kebbi Taraba Yobe food prices 2027",
    "Bayelsa Cross River Jigawa Kwara Nasarawa economy 2027",
]


def fetch_nairaland_state_search(
    queries: list[str] = MISSING_STATE_SEARCHES,
    max_threads_per_query: int = 4,
    max_replies_per_thread: int = 12,
) -> list[dict]:
    posts = []
    seen_threads: set[str] = set()
    with httpx.Client(headers=HEADERS, timeout=15.0, follow_redirects=True) as client:
        for q in queries:
            search_url = f"https://www.nairaland.com/search?q={quote_plus(q)}&board=0"
            try:
                resp = client.get(search_url)
                resp.raise_for_status()
            except Exception as e:
                print(f"Skipping search '{q}': {e}")
                continue
            soup = BeautifulSoup(resp.text, "html.parser")
            matched_links = []
            for a in soup.select("a[href]"):
                href = a.get("href", "")
                title = a.get_text(strip=True)
                full_url = urljoin("https://www.nairaland.com", href).split("#")[0]
                if (
                    re.search(r"nairaland\.com/\d+/[a-z0-9-]+$", full_url)
                    and len(title) > 15
                    and full_url not in seen_threads
                ):
                    seen_threads.add(full_url)
                    matched_links.append((title, full_url))
            print(f"Search '{q[:36]}': found {len(matched_links)} threads")

            for title, href in matched_links[:max_threads_per_query]:
                time.sleep(1.0)
                try:
                    t_resp = client.get(href)
                    t_soup = BeautifulSoup(t_resp.text, "html.parser")
                    for idx, div in enumerate(t_soup.select("div.narrow")[:max_replies_per_thread]):
                        for quote in div.select("blockquote"):
                            quote.decompose()
                        text = div.get_text(" ", strip=True)
                        if len(text) < 25:
                            continue
                        ext_id = f"nl_{hashlib.md5(f'{href}_{idx}'.encode()).hexdigest()}"
                        posts.append({
                            "source": "nairaland",
                            "external_id": ext_id,
                            "author_handle": None,
                            "text": f"[Thread: {title}] {text[:800]}",
                            "posted_at": datetime.now(timezone.utc).replace(tzinfo=None),
                        })
                except Exception as e:
                    print(f"Skipping thread {href}: {e}")
            time.sleep(0.8)
    return posts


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


if __name__ == "__main__":
    if "--missing-states" in sys.argv:
        scraped = fetch_nairaland_state_search()
    else:
        scraped = fetch_nairaland_replies()
    count = save_posts(scraped)
    print(f"Scraped {len(scraped)} Nairaland replies, saved {count} new posts to pulse.db")