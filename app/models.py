from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, Float, Boolean, ForeignKey
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class RawPost(Base):
    __tablename__ = "raw_posts"

    id = Column(Integer, primary_key=True, index=True)
    source = Column(String(20), index=True)            # "x", "nairaland", "youtube"
    external_id = Column(String(100), unique=True, index=True)  # Tweet ID or URL hash
    author_handle = Column(String(100), nullable=True)
    text = Column(Text, nullable=False)
    posted_at = Column(DateTime, nullable=False)
    ingested_at = Column(DateTime, default=datetime.utcnow)
    is_processed = Column(Boolean, default=False, index=True)

    extraction = relationship("PostExtractionRecord", back_populates="raw_post", uselist=False)


class PostExtractionRecord(Base):
    __tablename__ = "post_extractions"

    id = Column(Integer, primary_key=True, index=True)
    raw_post_id = Column(Integer, ForeignKey("raw_posts.id"), unique=True)
    language = Column(String(30))
    is_sarcastic = Column(Boolean)
    economic_pain_point = Column(String(50), index=True)
    mentioned_ticket = Column(String(50), index=True)
    sentiment_toward_economy = Column(Float)
    voter_intent = Column(String(30), index=True)
    inferred_state = Column(String(50), nullable=True, index=True)
    reasoning = Column(String(250))

    raw_post = relationship("RawPost", back_populates="extraction")