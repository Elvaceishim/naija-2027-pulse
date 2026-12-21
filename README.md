# Naija 2027 Pulse

**Naija 2027 Pulse** is a civic and economic intelligence platform examining how lived economic hardship across Nigeria shapes voter mood ahead of the **January 16, 2027 presidential election**.

It pairs **1,106+ structured public posts** from YouTube, Nairaland, and X (including English, Nigerian Pidgin, Hausa, Yoruba, Igbo, and Nigerian sarcasm) with official **National Bureau of Statistics (NBS) November 2026 Consumer Price Index** data across all **36 states + FCT**.

---

## Key Finding: The Reality Gap

- **Official headline inflation cooled to 13.92% YoY** (17.94% food YoY; +3.92% single-month energy jump), yet everyday economic sentiment across **1,106 analyzed posts** sits at **−0.552** (*“Feels hard”*).
- **A ₦10,000 food basket from 2024 now costs ₦15,131 nationwide** (Base `2024 = 100`)—reaching **₦16,508** in Adamawa (`28.72%` food YoY, `+11.58%` MoM, sentiment `−0.807`), while Lagos (`22.27%` food YoY, `−6.64%` MoM) still registers strong strain as energy rose `+2.0%` MoM.
- **Hardship is driving mobilization, not apathy:** explicit mobilization outpaces apathy **7.1 to 1** (`164` mobilized vs. `23` apathetic).
- **Top everyday pressures:** Power & NEPA, Food prices, Fuel & transport fares, and Jobs & low pay lead named household complaints.
- **Multilingual & sarcasm-aware extraction:** `75` sarcastic posts (such as ironic Pidgin praise mocking hardship) are flagged and scored on their true economic meaning.

---

## Architecture

```text
YouTube API v3 ─┐
Nairaland HTML ─┼─▶ SQLite (pulse.db: raw_posts)
X / Twitter API ┘         │
                          ▼
            Gemini 3.5 Flash Lite + Pydantic (app/extractor.py)
            language, sarcasm, pain_point, ticket, sentiment, intent, state
                          │
                          ▼
            SQLite (post_extractions) ◀── joined with ──▶ data/nbs_nov_2026.csv
                          │                                (merged from NBS XLSX + PDF)
                          ▼
            FastAPI REST API (app/main.py)
            GET /summary  |  GET /states  |  GET /tickets  |  GET /posts
                          │
                          ▼
            React + Vite + Tailwind + Motion + Recharts (frontend/)
            Voter-friendly plain-English UI, 6 Geopolitical Zones,
            gesture-driven State Inspector sheet, and Real Voices feed
```

---

## Project Structure

- `app/models.py` & `app/schemas.py` — SQLAlchemy tables (`raw_posts`, `post_extractions`) and strict Pydantic extraction schema.
- `app/scraper_youtube.py`, `app/scraper_nairaland.py`, `app/scraper_x.py` — Multi-platform ingestion pipelines (supporting `--missing-states` regional targeting).
- `app/extractor.py` — Structured LLM extraction with Nigerian sarcasm rules, 2027 ticket mapping, and priority ordering for underrepresented states.
- `app/main.py` — FastAPI server joining AI extractions with NBS November 2026 CPI across all 37 states/FCT + 6 geopolitical zones.
- `data/nbs_nov_2026.csv` — Unified 38-row (`National` + 37 states/FCT) November 2026 CPI dataset merged from official NBS Excel (`Table-5`, `Table1`, `Table2`) and PDF (`Page 20` state special indices). Raw source files are archived in `data/raw/`.
- `eval/export_sample.py` & `eval/evaluate.py` — Stratified blind evaluation pipeline (accuracy on voter intent, ticket, pain point, economic direction, plus Sarcasm Precision/Recall/F1).
- `frontend/` — React + TypeScript + Tailwind CSS v4 + `motion` + Recharts dashboard designed for everyday non-technical voters (plain-English mood scale, ₦10,000 basket translator, 6-region comparison, interruptible gesture-driven State Inspector sheet, and real public quotes).

---

## Running Locally

### 1. Environment Variables
Create a `.env` file in the project root:
```env
GEMINI_API_KEY=your_gemini_api_key
YOUTUBE_API_KEY=your_youtube_api_key
TWITTERAPI_KEY=your_twitterapi_key
```

### 2. Start the FastAPI Backend
```bash
uvicorn app.main:app --reload
```
API runs at `http://127.0.0.1:8000` with endpoints:
- `GET /summary` — Overall totals, sarcasm count, average sentiment, voter intent, pain points, and national NBS baseline.
- `GET /states` — All 36 states + FCT + National baseline with `zone`, social counts/sentiment, and full NBS November 2026 metrics.
- `GET /tickets` — Mentions, mobilization, apathy, and economic sentiment per 2027 presidential ticket.
- `GET /posts` — Filterable real analyzed public quotes (`state`, `pain_point`, `voter_intent`, `sarcastic_only`, `limit`).

### 3. Start the Frontend Dashboard
```bash
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173/`.

### 4. Ingest, Extract & Evaluate
```bash
# Ingest new posts
python -m app.scraper_youtube
python -m app.scraper_nairaland
python -m app.scraper_nairaland --missing-states

# Extract unprocessed posts with Gemini (batch_size, sleep_seconds)
python -m app.extractor 200 1.0

# Blind human evaluation workflow
python -m eval.export_sample     # Exports 50 blind rows to eval/golden_set.csv
# Fill in the 5 gold_* columns in eval/golden_set.csv manually, then run:
python -m eval.evaluate
```

---

## Deploying on Netlify (Zero-Cost Static Snapshot or Live API)

This repo is pre-configured with `netlify.toml` (`base = "frontend"`, `command = "npm run build"`, `publish = "dist"`).

### Option A: 100% Netlify (Free, zero cold starts)
1. Whenever you extract new posts into `pulse.db`, refresh the static JSON snapshots:
   ```bash
   python scripts/export_static_api.py
   ```
   This writes `frontend/public/data/{summary,states,tickets,posts}.json` directly from the FastAPI routes.
2. Deploy via **Netlify Git** (connect the repo—`netlify.toml` configures everything automatically) or drag and drop `frontend/dist` after running `npm --prefix frontend run build`.

### Option B: Netlify Frontend + Live FastAPI Backend (Optional)
If you also host FastAPI (e.g. via `render.yaml`), set `VITE_API_URL` in Netlify’s environment variables to your API URL and add your Netlify site URL to `ALLOWED_ORIGINS` on the backend. The frontend automatically switches to live API mode when `VITE_API_URL` is present.
