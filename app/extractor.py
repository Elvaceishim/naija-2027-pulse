import csv
import os
import sys
import time
from pathlib import Path
from google import genai
from google.genai import types
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models import RawPost, PostExtractionRecord
from app.schemas import PostExtraction
from dotenv import load_dotenv

load_dotenv()

YOUTUBE_API_KEY = os.environ["YOUTUBE_API_KEY"]

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

engine = create_engine("sqlite:///pulse.db")
SessionLocal = sessionmaker(bind=engine)

SYSTEM_PROMPT = """You are an expert Nigerian political and economic analyst.
Analyze the user's social media post or comment (English, Nigerian Pidgin, Yoruba, Hausa, Igbo, or code-switched).

2027 Presidential Ticket Mapping (use these exact mappings):
- tinubu_apc: Bola Tinubu, Kashim Shettima, APC, PBAT, Asiwaju, "Tpain"
- atiku_adc: Atiku Abubakar, Rotimi Amaechi, ADC
- obi_ndc: Peter Obi, Rabiu Kwankwaso, NDC, "Obidients", "PO"
- onor_pdp: Sandy Onor, Emana Amawhe, PDP
- other: Named Nigerian politicians/parties outside the 4 tickets above (e.g. governors) when none of the 4 tickets is central.
- none: No political ticket or politician is central.
If two tickets appear, choose the primary target of the comment's main point.

Strict Labeling Rules:
1. SARCASM: Set is_sarcastic=True when the post uses irony, mock-praise, deadpan dark humor, absurd exaggeration, or Pidgin mocking disbelief to ridicule hardship or politics.
   - Examples where is_sarcastic=True:
     * Mock praise: "Government is trying o, thank you for giving us hunger" / "We that don't know economics want to thank her 😡"
     * Deadpan Nigerian dark humor / ironic punchline: "You bought concert ticket, you didn't pay NEPA so why expect light 😂" / "Politics is the best business: invest 5m, cash out 5 trillion"
     * Mocking hyperbole / rhetorical disbelief: "With just 500 votes he became president" / "Those who have 24hr light don't have names" / "Buh but but free market..."
   - Examples where is_sarcastic=False:
     * Sincere praise with no mocking cue or contradiction: "My hope for better electricity has been renewed, thank you Mr President"
     * Plain, blunt anger or direct insults without an ironic punchline: "This analyst has no data!" / "This leader is clueless and corrupt" / "Imagine a fraud removing someone with a certificate"
2. ECONOMIC PAIN POINT: Pick one of food_prices, fuel_transport, electricity_power, rent_housing, jobs_income ONLY when the post discusses an actual household cost, utility failure, or livelihood pressure.
   - Ignore figurative idioms/metaphors ("no be beans", "bring fuel to burn the country", "fuel your hunger for change"), commercial ads (car/rice/job listings), and macro-only FX/reserves/debt posts -> set economic_pain_point="none".
   - NEVER default political commentary or insults to jobs_income; use "none".
3. ECONOMIC SENTIMENT: Score `sentiment_toward_economy` ONLY if the post comments on real economic conditions, prices, inflation, jobs, power, fuel, or debt. If the post only praises/attacks a politician or TV host, or is an ad/joke with no economic critique, set it to 0.0.
4. VOTER INTENT:
   - mobilized: Explicitly urges voting, campaigning ("Vote NDC", "collected my PVC"), or states intent to vote.
   - apathetic: Explicitly says voting is pointless, rigged, or they will stay home. Do NOT mark partisan insults against one candidate or predictions ("hungry will make NDC win") as apathetic or mobilized—mark those as unstated.
   - fear_violence: Mentions insecurity or polling-unit violence deterring them.
5. LANGUAGE: Only use "pidgin" for actual Nigerian Pidgin (e.g., "dey", "no go", "na you"). Standard Nigerian English with slang/typos is "english".
6. STATE: Only set inferred_state if a Nigerian state or FCT is explicitly mentioned.
"""


def extract_post(text: str, retries: int = 5) -> PostExtraction:
    for attempt in range(retries):
        try:
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=text,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_PROMPT,
                    response_mime_type="application/json",
                    response_schema=PostExtraction,
                ),
            )
            return PostExtraction.model_validate_json(response.text)
        except Exception as e:
            if "503" in str(e) or "429" in str(e):
                wait = 5 * (attempt + 1)
                print(f"Rate/demand spike, retrying in {wait}s...")
                time.sleep(wait)
            else:
                raise
    raise RuntimeError("Max retries exceeded for post extraction")


PRIORITY_STATE_KEYWORDS = (
    "niger state", "minna", "bago", "bauchi", "kogi", "lokoja", "zamfara", "gusau",
    "bayelsa", "yenagoa", "benue", "makurdi", "borno", "maiduguri",
    "kebbi", "taraba", "jalingo", "yobe", "damaturu", "cross river", "calabar",
    "jigawa", "dutse", "kwara", "ilorin", "nasarawa", "lafia",
)


def process_unprocessed_posts(batch_size: int = 450, sleep_seconds: float = 0.8):
    db = SessionLocal()
    try:
        unprocessed = (
            db.query(RawPost)
            .filter(RawPost.is_processed == False)
            .all()
        )
        # Prioritize posts mentioning underrepresented states first, then interleave by source
        priority_posts: list[RawPost] = []
        remaining: list[RawPost] = []
        for p in unprocessed:
            low = (p.text or "").lower()
            if any(k in low for k in PRIORITY_STATE_KEYWORDS):
                priority_posts.append(p)
            else:
                remaining.append(p)

        buckets: dict[str, list[RawPost]] = {}
        for p in remaining:
            buckets.setdefault(p.source or "other", []).append(p)

        posts: list[RawPost] = priority_posts[:batch_size]
        source_order = sorted(
            buckets.keys(),
            key=lambda s: {"x": 0, "nairaland": 1, "youtube": 2}.get(s, 3),
        )
        while len(posts) < batch_size and any(buckets.values()):
            for src in source_order:
                if buckets[src] and len(posts) < batch_size:
                    posts.append(buckets[src].pop(0))

        print(
            f"Processing {len(posts)} posts ({min(len(priority_posts), batch_size)} "
            f"underrepresented-state priority + balanced across {source_order})..."
        )

        for idx, post in enumerate(posts, start=1):
            try:
                result = extract_post(post.text)
                record = PostExtractionRecord(
                    raw_post_id=post.id,
                    language=result.language.value,
                    is_sarcastic=result.is_sarcastic,
                    economic_pain_point=result.economic_pain_point.value,
                    mentioned_ticket=result.mentioned_ticket.value,
                    sentiment_toward_economy=result.sentiment_toward_economy,
                    voter_intent=result.voter_intent.value,
                    inferred_state=result.inferred_state,
                    reasoning=result.reasoning[:250],
                )
                db.add(record)
                post.is_processed = True
                db.commit()
                if idx % 20 == 0 or idx == len(posts):
                    print(
                        f"[{idx}/{len(posts)}] id={post.id} | {result.language.value} | "
                        f"sarcastic={result.is_sarcastic} | intent={result.voter_intent.value}"
                    )
                time.sleep(sleep_seconds)
            except Exception as e:
                db.rollback()
                print(f"[ERR] id={post.id}: {e}")
    finally:
        db.close()


def reextract_golden_set(sleep_seconds: float = 1.0):
    """Re-runs extraction on the 50 posts in eval/golden_set.csv to measure prompt upgrades."""
    golden_path = Path("eval/golden_set.csv")
    if not golden_path.exists():
        print("Missing eval/golden_set.csv")
        return

    with golden_path.open("r", encoding="utf-8-sig") as f:
        target_ids = [int(row["raw_post_id"]) for row in csv.DictReader(f)]

    db = SessionLocal()
    try:
        posts = db.query(RawPost).filter(RawPost.id.in_(target_ids)).all()
        print(f"Re-extracting {len(posts)} golden-set posts with updated SYSTEM_PROMPT...")
        for idx, post in enumerate(posts, start=1):
            try:
                result = extract_post(post.text)
                existing = (
                    db.query(PostExtractionRecord)
                    .filter(PostExtractionRecord.raw_post_id == post.id)
                    .first()
                )
                if existing:
                    existing.language = result.language.value
                    existing.is_sarcastic = result.is_sarcastic
                    existing.economic_pain_point = result.economic_pain_point.value
                    existing.mentioned_ticket = result.mentioned_ticket.value
                    existing.sentiment_toward_economy = result.sentiment_toward_economy
                    existing.voter_intent = result.voter_intent.value
                    existing.inferred_state = result.inferred_state
                    existing.reasoning = result.reasoning[:250]
                else:
                    db.add(
                        PostExtractionRecord(
                            raw_post_id=post.id,
                            language=result.language.value,
                            is_sarcastic=result.is_sarcastic,
                            economic_pain_point=result.economic_pain_point.value,
                            mentioned_ticket=result.mentioned_ticket.value,
                            sentiment_toward_economy=result.sentiment_toward_economy,
                            voter_intent=result.voter_intent.value,
                            inferred_state=result.inferred_state,
                            reasoning=result.reasoning[:250],
                        )
                    )
                post.is_processed = True
                db.commit()
                if idx % 10 == 0 or idx == len(posts):
                    print(f"[{idx}/{len(posts)}] Updated id={post.id}")
                time.sleep(sleep_seconds)
            except Exception as e:
                db.rollback()
                print(f"[ERR] id={post.id}: {e}")
    finally:
        db.close()


if __name__ == "__main__":
    if "--re-eval" in sys.argv:
        reextract_golden_set(sleep_seconds=1.0)
    else:
        batch = int(sys.argv[1]) if len(sys.argv) > 1 else 620
        delay = float(sys.argv[2]) if len(sys.argv) > 2 else 0.8
        process_unprocessed_posts(batch_size=batch, sleep_seconds=delay)