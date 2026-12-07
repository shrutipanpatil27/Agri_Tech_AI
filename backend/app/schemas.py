import uuid
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    mobile: str = Field(min_length=8, max_length=20)
    password: str = Field(min_length=8, max_length=128)
    role: str = 'farmer'
    language: str = Field(default='en', pattern='^(en|hi|mr)$')
    preferred_theme: str = Field(default='light', pattern='^(light|dark)$')


class LoginRequest(BaseModel):
    mobile: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = 'bearer'
    role: str
    name: str
    language: str = Field(default='en', pattern='^(en|hi|mr)$')


class LanguageUpdate(BaseModel):
    language: str = Field(pattern='^(en|hi|mr)$')


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    state: str | None = Field(default=None, max_length=80)
    district: str | None = Field(default=None, max_length=80)
    village: str | None = Field(default=None, max_length=120)
    farm_size_acres: float | None = Field(default=None, gt=0)
    preferred_theme: str | None = Field(default=None, pattern='^(light|dark)$')


class AssistantChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: uuid.UUID | None = None
    language: str = Field(default='en', pattern='^(en|hi|mr)$')


class LotCreate(BaseModel):
    crop: str = Field(min_length=1, max_length=80)
    variety: str | None = None
    quantity: float = Field(gt=0)
    unit: str = 'quintal'
    quality_grade: str = 'A'
    status: str = 'draft'
    pickup_location: str | None = None
    notes: str | None = None


class RequirementCreate(BaseModel):
    crop: str = Field(min_length=1, max_length=80)
    variety: str | None = None
    quantity: float = Field(gt=0)
    unit: str = 'quintal'
    grade: str | None = None
    offered_price: float = Field(gt=0)
    location: str
    pickup_available: bool = False
    payment_terms: str


class OfferCreate(BaseModel):
    requirement_id: uuid.UUID
    lot_id: uuid.UUID | None = None
    offered_price: float = Field(gt=0)
    message: str | None = None


class NetOption(BaseModel):
    name: str
    quantity: float = Field(gt=0)
    unit: str = 'quintal'
    selling_price: float = Field(gt=0)
    transport: float = Field(default=0, ge=0)
    loading: float = Field(default=0, ge=0)
    handling: float = Field(default=0, ge=0)
    commission: float = Field(default=0, ge=0)
    packaging: float = Field(default=0, ge=0)
    wastage_percent: float = Field(default=0, ge=0, le=100)
    quality_deductions: float = Field(default=0, ge=0)
    other: float = Field(default=0, ge=0)


class FarmingPlanCreate(BaseModel):
    crop: str = Field(min_length=1, max_length=80)
    district: str = Field(min_length=1, max_length=80)
    location: str | None = None
    land_area: float = Field(gt=0)
    land_type: str = Field(min_length=1, max_length=80)
    irrigation: str = Field(min_length=1, max_length=80)
    sowing_date: str = Field(min_length=10, max_length=20)
    language: str = 'en'


class FarmingStageUpdate(BaseModel):
    status: str = Field(pattern='^(pending|in_progress|completed)$')
    start_date: str | None = None
    completion_date: str | None = None
    notes: str | None = None
    ai_observation: str | None = None


class DiaryCreate(BaseModel):
    plan_id: uuid.UUID | None = None
    entry_date: str = Field(min_length=10, max_length=20)
    activity_type: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=160)
    notes: str | None = None
    expense: float = Field(default=0, ge=0)
