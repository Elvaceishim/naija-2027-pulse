from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class LanguageType(str, Enum):
    ENGLISH = "english"
    PIDGIN = "pidgin"
    YORUBA = "yoruba"
    HAUSA = "hausa"
    IGBO = "igbo"
    CODE_SWITCHED = "code_switched"


class CandidateTicket(str, Enum):
    TINUBU_APC = "tinubu_apc"         # Bola Tinubu / Kashim Shettima
    ATIKU_ADC = "atiku_adc"           # Atiku Abubakar / Rotimi Amaechi
    OBI_NDC = "obi_ndc"               # Peter Obi / Rabiu Kwankwaso
    ONOR_PDP = "onor_pdp"             # Sandy Onor / Emana Amawhe
    OTHER = "other"
    NONE = "none"


class EconomicPainPoint(str, Enum):
    FOOD_PRICES = "food_prices"       # Rice, garri, egusi, beef
    FUEL_TRANSPORT = "fuel_transport"
    ELECTRICITY_POWER = "electricity_power"
    RENT_HOUSING = "rent_housing"
    JOBS_INCOME = "jobs_income"
    NONE = "none"


class VoterIntent(str, Enum):
    MOBILIZED = "mobilized"           # Expresses intent to vote
    APATHETIC = "apathetic"           # Says voting is pointless / staying home
    FEAR_VIOLENCE = "fear_violence"   # Deterred by insecurity or polling-unit violence
    UNSTATED = "unstated"


class PostExtraction(BaseModel):
    language: LanguageType
    is_sarcastic: bool = Field(
        description="True if praise or neutrality is actually mocking economic/political conditions."
    )
    economic_pain_point: EconomicPainPoint
    mentioned_ticket: CandidateTicket
    sentiment_toward_economy: float = Field(
        ge=-1.0, le=1.0, description="-1.0 (severe hardship/anger) to 1.0 (relief/optimism)"
    )
    voter_intent: VoterIntent
    inferred_state: Optional[str] = Field(
        default=None, description="Nigerian state or FCT if explicitly mentioned, else None."
    )
    reasoning: str = Field(
        max_length=350, description="One-sentence justification for the labels."
    )