import enum
import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, Float, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Role(str, enum.Enum):
    FARMER = 'farmer'
    BUYER = 'buyer'
    ADMIN = 'admin'


class User(Base):
    __tablename__ = 'users'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120))
    mobile: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(Enum(Role), default=Role.FARMER, index=True)
    preferred_language: Mapped[str] = mapped_column(String(5), default='en')
    preferred_theme: Mapped[str] = mapped_column(String(8), default='light', server_default='light')
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class FarmerProfile(Base):
    __tablename__ = 'farmer_profiles'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), unique=True)
    state: Mapped[str | None] = mapped_column(String(80))
    district: Mapped[str | None] = mapped_column(String(80))
    village: Mapped[str | None] = mapped_column(String(120))
    farm_size_acres: Mapped[float | None] = mapped_column(Float)
    preferred_unit: Mapped[str] = mapped_column(String(20), default='quintal')


class CropLot(Base):
    __tablename__ = 'crop_lots'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    crop: Mapped[str] = mapped_column(String(80), index=True)
    variety: Mapped[str | None] = mapped_column(String(80))
    quantity: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(20), default='quintal')
    quality_grade: Mapped[str] = mapped_column(String(20), default='A')
    status: Mapped[str] = mapped_column(String(30), default='available', index=True)
    pickup_location: Mapped[str | None] = mapped_column(String(180))
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class BuyerRequirement(Base):
    __tablename__ = 'buyer_requirements'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    buyer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    crop: Mapped[str] = mapped_column(String(80), index=True)
    variety: Mapped[str | None] = mapped_column(String(80))
    quantity: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(20), default='quintal')
    grade: Mapped[str | None] = mapped_column(String(20))
    offered_price: Mapped[float] = mapped_column(Float)
    location: Mapped[str] = mapped_column(String(180))
    pickup_available: Mapped[bool] = mapped_column(Boolean, default=False)
    payment_terms: Mapped[str] = mapped_column(String(180))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class BuyerOffer(Base):
    __tablename__ = 'buyer_offers'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    requirement_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('buyer_requirements.id', ondelete='CASCADE'))
    farmer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    lot_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('crop_lots.id', ondelete='SET NULL'))
    offered_price: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(30), default='pending', index=True)
    message: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class MandiPrice(Base):
    __tablename__ = 'mandi_prices'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    crop: Mapped[str] = mapped_column(String(80), index=True)
    market: Mapped[str] = mapped_column(String(120), index=True)
    district: Mapped[str] = mapped_column(String(80))
    state: Mapped[str] = mapped_column(String(80), index=True)
    minimum: Mapped[float] = mapped_column(Float)
    maximum: Mapped[float] = mapped_column(Float)
    modal: Mapped[float] = mapped_column(Float, index=True)
    arrivals: Mapped[float | None] = mapped_column(Float)
    price_date: Mapped[datetime] = mapped_column(DateTime)
    source: Mapped[str] = mapped_column(String(120))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)


class SellingDecision(Base):
    __tablename__ = 'selling_decisions'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    crop: Mapped[str] = mapped_column(String(80))
    quantity: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(20))
    estimated_net: Mapped[float] = mapped_column(Float)
    actual_net: Mapped[float | None] = mapped_column(Float)
    selected_option: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Notification(Base):
    __tablename__ = 'notifications'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    title: Mapped[str] = mapped_column(String(160))
    message: Mapped[str] = mapped_column(Text)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class FarmingPlan(Base):
    __tablename__ = 'farming_plans'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    crop: Mapped[str] = mapped_column(String(80), index=True)
    district: Mapped[str] = mapped_column(String(80))
    location: Mapped[str | None] = mapped_column(String(180))
    land_area: Mapped[float] = mapped_column(Float)
    land_type: Mapped[str] = mapped_column(String(80))
    irrigation: Mapped[str] = mapped_column(String(80))
    sowing_date: Mapped[str] = mapped_column(String(20))
    language: Mapped[str] = mapped_column(String(5), default='en')
    current_stage: Mapped[str] = mapped_column(String(120), default='Land Preparation')
    progress_percent: Mapped[float] = mapped_column(Float, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class FarmingStage(Base):
    __tablename__ = 'farming_stages'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    plan_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('farming_plans.id', ondelete='CASCADE'), index=True)
    name: Mapped[str] = mapped_column(String(120), index=True)
    description: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default='pending')
    tasks: Mapped[str] = mapped_column(Text, default='[]')
    start_date: Mapped[str | None] = mapped_column(String(20))
    completion_date: Mapped[str | None] = mapped_column(String(20))
    notes: Mapped[str | None] = mapped_column(Text)
    photograph_path: Mapped[str | None] = mapped_column(String(255))
    ai_observation: Mapped[str | None] = mapped_column(Text)


class FarmingDiaryEntry(Base):
    __tablename__ = 'farming_diary_entries'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    plan_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('farming_plans.id', ondelete='SET NULL'))
    entry_date: Mapped[str] = mapped_column(String(20))
    activity_type: Mapped[str] = mapped_column(String(80))
    title: Mapped[str] = mapped_column(String(160))
    notes: Mapped[str | None] = mapped_column(Text)
    expense: Mapped[float] = mapped_column(Float, default=0)
    photograph_path: Mapped[str | None] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class CropAnalysis(Base):
    __tablename__ = 'crop_analyses'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    plan_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('farming_plans.id', ondelete='SET NULL'))
    photograph_path: Mapped[str] = mapped_column(String(255))
    crop_identified: Mapped[str | None] = mapped_column(String(80))
    observations: Mapped[str] = mapped_column(Text)
    possible_problem: Mapped[str] = mapped_column(Text)
    confidence_level: Mapped[str] = mapped_column(String(30))
    recommended_actions: Mapped[str] = mapped_column(Text)
    follow_up: Mapped[str | None] = mapped_column(Text)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AgriculturalProduct(Base):
    __tablename__ = 'agricultural_products'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(160), index=True)
    brand: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(80), index=True)
    purpose: Mapped[str] = mapped_column(Text)
    specifications: Mapped[str] = mapped_column(Text)
    suitable_crops: Mapped[str] = mapped_column(String(255))
    package_size: Mapped[str] = mapped_column(String(80))
    estimated_price: Mapped[float] = mapped_column(Float)
    is_estimated: Mapped[bool] = mapped_column(Boolean, default=True)
    availability: Mapped[str] = mapped_column(String(80), default='Demo availability')
    source: Mapped[str] = mapped_column(String(255), default='Demo catalogue')
    external_url: Mapped[str | None] = mapped_column(String(500))


class SavedProduct(Base):
    __tablename__ = 'saved_products'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    farmer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    product_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('agricultural_products.id', ondelete='CASCADE'))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AssistantConversation(Base):
    __tablename__ = 'assistant_conversations'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    title: Mapped[str] = mapped_column(String(160), default='New conversation')
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)


class AssistantMessage(Base):
    __tablename__ = 'assistant_messages'
    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey('assistant_conversations.id', ondelete='CASCADE'), index=True
    )
    role: Mapped[str] = mapped_column(String(12))
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
