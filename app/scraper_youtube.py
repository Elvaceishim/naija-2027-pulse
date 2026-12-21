import os
import sys
from datetime import datetime
from googleapiclient.discovery import build
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models import Base, RawPost
from dotenv import load_dotenv

load_dotenv()

YOUTUBE_API_KEY = os.environ["YOUTUBE_API_KEY"]

engine = create_engine("sqlite:///pulse.db")
Base.metadata.create_all(engine)
SessionLocal = sessionmaker(bind=engine)


def get_recent_video_ids(youtube, query: str, max_results: int = 5) -> list[str]:
    resp = youtube.search().list(
        part="id",
        q=query,
        type="video",
        order="relevance",
        publishedAfter="2026-11-01T00:00:00Z",
        maxResults=max_results,
    ).execute()
    return [item["id"]["videoId"] for item in resp.get("items", [])]


def fetch_video_comments(youtube, video_id: str, max_comments: int = 50) -> list[dict]:
    comments = []
    try:
        resp = youtube.commentThreads().list(
            part="snippet",
            videoId=video_id,
            maxResults=min(max_comments, 100),
            textFormat="plainText",
            order="relevance",
        ).execute()
    except Exception as e:
        print(f"Skipping video {video_id}: {e}")
        return comments

    for item in resp.get("items", []):
        top = item["snippet"]["topLevelComment"]
        snippet = top["snippet"]
        published = datetime.fromisoformat(snippet["publishedAt"].replace("Z", "+00:00"))
        comments.append({
            "source": "youtube",
            "external_id": f"yt_{top['id']}",
            "author_handle": snippet.get("authorDisplayName"),
            "text": snippet["textDisplay"].strip(),
            "posted_at": published.replace(tzinfo=None),
        })
    return comments


MISSING_STATE_QUERIES = [
    "BBC News Hausa Bauchi Zamfara farashin abinci 2026",
    "Trust TV Bauchi State economy food prices 2026",
    "Trust TV Niger State Minna economy fuel food prices 2026",
    "Channels TV Kogi State Lokoja economy 2027 election",
    "BBC News Hausa Zamfara Gusau tsadar rayuwa 2026",
    "Arewa24 Nigeria farashin abinci 2027 zabe",
]


def run_youtube_ingest(
    max_videos_per_query: int = 6,
    max_comments_per_video: int = 80,
    custom_queries: list[str] | None = None,
):
    youtube = build("youtube", "v3", developerKey=YOUTUBE_API_KEY)
    queries = custom_queries or [
        "Channels TV Nigeria inflation market prices December 2026",
        "Arise News Nigeria 2027 election economy cost of living",
        "TVC News Nigeria food prices inflation 2026",
        "News Central TV Nigeria 2027 presidential election voters",
        "Nigeria food inflation rice fuel price Lagos Kano Rivers Abuja 2026",
        "Nigeria electricity Band A tariff rent salary hardship 2026",
        "Nigeria 2027 election Tinubu Obi Atiku NDC APC ADC debate",
        "Plus TV Africa Nigeria economy hardship 2027 election",
    ]

    db = SessionLocal()
    inserted = 0
    seen_videos: set[str] = set()
    try:
        for q in queries:
            try:
                video_ids = get_recent_video_ids(youtube, q, max_results=max_videos_per_query)
            except Exception as e:
                print(f"Skipping query '{q}': {e}")
                continue
            for vid in video_ids:
                if vid in seen_videos:
                    continue
                seen_videos.add(vid)
                for c in fetch_video_comments(youtube, vid, max_comments=max_comments_per_video):
                    if len(c["text"]) < 15:
                        continue
                    exists = db.query(RawPost).filter_by(external_id=c["external_id"]).first()
                    if not exists:
                        db.add(RawPost(**c))
                        inserted += 1
            db.commit()
    finally:
        db.close()
    print(f"Saved {inserted} new YouTube comments across {len(seen_videos)} videos to pulse.db")


if __name__ == "__main__":
    if "--missing-states" in sys.argv:
        run_youtube_ingest(
            max_videos_per_query=4,
            max_comments_per_video=40,
            custom_queries=MISSING_STATE_QUERIES,
        )
    else:
        run_youtube_ingest()