import csv
from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models import PostExtractionRecord

engine = create_engine("sqlite:///pulse.db")
SessionLocal = sessionmaker(bind=engine)

GOLDEN_PATH = Path("eval/golden_set.csv")


def to_bool(val: str) -> bool:
    return val.strip().lower() in ("true", "1", "yes", "y")


def score_to_direction(score: float) -> str:
    if score <= -0.1:
        return "negative"
    if score >= 0.1:
        return "positive"
    return "neutral"


def evaluate():
    if not GOLDEN_PATH.exists():
        print("Missing eval/golden_set.csv. Run python -m eval.export_sample first.")
        return

    db = SessionLocal()
    try:
        preds = {
            r.raw_post_id: r
            for r in db.query(PostExtractionRecord).all()
        }
    finally:
        db.close()

    total = 0
    correct = {
        "voter_intent": 0,
        "mentioned_ticket": 0,
        "pain_point": 0,
        "econ_direction": 0,
    }
    # Sarcasm confusion matrix
    tp = fp = fn = tn = 0
    mistakes = []

    with GOLDEN_PATH.open("r", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            # Skip unlabeled rows so you can test even if you only labeled 20 so far
            if not row["gold_voter_intent"].strip():
                continue

            post_id = int(row["raw_post_id"])
            pred = preds.get(post_id)
            if not pred:
                continue

            total += 1
            gold_sarc = to_bool(row["gold_is_sarcastic"])
            gold_intent = row["gold_voter_intent"].strip().lower()
            gold_ticket = row["gold_mentioned_ticket"].strip().lower()
            gold_pain = row["gold_pain_point"].strip().lower()
            gold_dir = row["gold_econ_direction"].strip().lower()

            pred_dir = score_to_direction(pred.sentiment_toward_economy)

            # Sarcasm P/R/F1 counts
            if pred.is_sarcastic and gold_sarc:
                tp += 1
            elif pred.is_sarcastic and not gold_sarc:
                fp += 1
            elif not pred.is_sarcastic and gold_sarc:
                fn += 1
            else:
                tn += 1

            row_errors = []
            if pred.voter_intent == gold_intent:
                correct["voter_intent"] += 1
            else:
                row_errors.append(f"intent: pred={pred.voter_intent} vs gold={gold_intent}")

            if pred.mentioned_ticket == gold_ticket:
                correct["mentioned_ticket"] += 1
            else:
                row_errors.append(f"ticket: pred={pred.mentioned_ticket} vs gold={gold_ticket}")

            if pred.economic_pain_point == gold_pain:
                correct["pain_point"] += 1
            else:
                row_errors.append(f"pain: pred={pred.economic_pain_point} vs gold={gold_pain}")

            if pred_dir == gold_dir:
                correct["econ_direction"] += 1
            else:
                row_errors.append(f"econ_dir: pred={pred_dir}({pred.sentiment_toward_economy}) vs gold={gold_dir}")

            if pred.is_sarcastic != gold_sarc:
                row_errors.append(f"sarcasm: pred={pred.is_sarcastic} vs gold={gold_sarc}")

            if row_errors:
                mistakes.append((post_id, row["text"][:110], row_errors))

    if total == 0:
        print("No labeled rows found yet. Fill in the gold_* columns in eval/golden_set.csv first.")
        return

    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0

    print("\n" + "=" * 55)
    print(f"EVALUATION REPORT (n = {total} hand-labeled posts)")
    print("=" * 55)
    for field, count in correct.items():
        print(f"  {field:<20}: {count}/{total} ({count / total:.1%})")
    print("-" * 55)
    print(f"  Sarcasm Precision   : {precision:.1%} (TP={tp}, FP={fp})")
    print(f"  Sarcasm Recall      : {recall:.1%} (TP={tp}, FN={fn})")
    print(f"  Sarcasm F1 Score    : {f1:.1%}")
    print("=" * 55)

    print(f"\nShowing first 10 disagreements (out of {len(mistakes)} posts with >=1 mismatch):")
    for pid, snippet, errs in mistakes[:10]:
        print(f"\n  ID {pid}: {snippet}...")
        for e in errs:
            print(f"    - {e}")


if __name__ == "__main__":
    evaluate()