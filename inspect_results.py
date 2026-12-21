from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models import RawPost, PostExtractionRecord

engine = create_engine("sqlite:///pulse.db")
SessionLocal = sessionmaker(bind=engine)

db = SessionLocal()
rows = (
    db.query(RawPost, PostExtractionRecord)
    .join(PostExtractionRecord, RawPost.id == PostExtractionRecord.raw_post_id)
    .limit(20)
    .all()
)

for post, ext in rows:
    print("=" * 60)
    print(f"ID: {post.id} | Source: {post.source}")
    print(f"TEXT: {post.text[:250]}")
    print(
        f"LABELS -> lang={ext.language} | sarcastic={ext.is_sarcastic} | "
        f"pain={ext.economic_pain_point} | ticket={ext.mentioned_ticket} | "
        f"sentiment={ext.sentiment_toward_economy} | intent={ext.voter_intent} | "
        f"state={ext.inferred_state}"
    )
    print(f"REASON: {ext.reasoning}")

db.close()