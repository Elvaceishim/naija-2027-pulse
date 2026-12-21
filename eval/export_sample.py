import csv
import random
from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models import RawPost, PostExtractionRecord

engine = create_engine("sqlite:///pulse.db")
SessionLocal = sessionmaker(bind=engine)

OUTPUT_PATH = Path("eval/golden_set.csv")


def export_blind_sample(total_target: int = 50, seed: int = 42):
    random.seed(seed)
    db = SessionLocal()
    try:
        rows = (
            db.query(RawPost, PostExtractionRecord)
            .join(PostExtractionRecord, RawPost.id == PostExtractionRecord.raw_post_id)
            .all()
        )
    finally:
        db.close()

    picked_ids = set()
    sample = []

    def take(pool, limit):
        candidates = [r for r in pool if r[0].id not in picked_ids]
        random.shuffle(candidates)
        for item in candidates[:limit]:
            picked_ids.add(item[0].id)
            sample.append(item)

    # Stratified buckets so edge cases are well represented
    take([r for r in rows if r[1].is_sarcastic], 15)
    take([r for r in rows if r[1].language in ("pidgin", "code_switched")], 10)
    take([r for r in rows if r[1].economic_pain_point != "none"], 15)
    take(rows, total_target - len(sample))

    # Shuffle final order so you don't know which bucket a row came from
    random.shuffle(sample)

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = [
        "raw_post_id",
        "source",
        "text",
        "gold_is_sarcastic",      # true / false
        "gold_voter_intent",      # mobilized / apathetic / fear_violence / unstated
        "gold_mentioned_ticket",  # tinubu_apc / obi_ndc / atiku_adc / onor_pdp / other / none
        "gold_pain_point",        # food_prices / fuel_transport / jobs_income / electricity_power / rent_housing / none
        "gold_econ_direction",    # negative / neutral / positive
    ]

    with OUTPUT_PATH.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for post, _ in sample:
            writer.writerow({
                "raw_post_id": post.id,
                "source": post.source,
                "text": post.text.replace("\n", " ").strip(),
                "gold_is_sarcastic": "",
                "gold_voter_intent": "",
                "gold_mentioned_ticket": "",
                "gold_pain_point": "",
                "gold_econ_direction": "",
            })

    print(f"Exported {len(sample)} blind posts to {OUTPUT_PATH}")


if __name__ == "__main__":
    export_blind_sample()