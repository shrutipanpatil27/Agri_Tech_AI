import base64
import uuid
import json
import logging
import mimetypes
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, status, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import httpx
from jose import JWTError, jwt
from sqlalchemy import inspect, or_, select, text
from sqlalchemy.orm import Session

from .config import settings
from .database import Base, engine, get_db, SessionLocal
from .models import (AgriculturalProduct, AssistantConversation, AssistantMessage, BuyerOffer,
                     BuyerRequirement, CropAnalysis, CropLot, FarmerProfile, FarmingDiaryEntry,
                     FarmingPlan, FarmingStage, MandiPrice, Notification, Role, SavedProduct,
                     SellingDecision, User)
from .schemas import (AssistantChatRequest, DiaryCreate, FarmingPlanCreate, FarmingStageUpdate,
                      LanguageUpdate, LoginRequest, LotCreate, NetOption, OfferCreate, ProfileUpdate,
                      RegisterRequest, RequirementCreate, TokenResponse)
from .security import create_access_token, hash_password, verify_password

logger = logging.getLogger(__name__)

PROJECT_CONTEXT = (
    'KrishiSetu is an India-focused farmer support platform with farming plans and stage tracking, a farm diary, '
    'crop-photo assessments, mandi price records, crop-lot listings and buyer offers, net-realisation comparisons, '
    'and an agricultural product catalog. This assistant has no independent access to live external data and cannot '
    'change app records; it can only interpret the information included with the current request.'
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if 'preferred_theme' not in {column['name'] for column in inspect(engine).get_columns('users')}:
        with engine.begin() as connection:
            connection.execute(text(
                "ALTER TABLE users ADD COLUMN preferred_theme VARCHAR(8) NOT NULL DEFAULT 'light'"
            ))
    db = SessionLocal()
    try:
        if db.scalar(select(AgriculturalProduct).limit(1)) is None:
            demo_products = [
                AgriculturalProduct(name='Garden Hoe', brand='Demo Farm Tools', category='Agricultural Tools',
                                    purpose='Land preparation and weed control',
                                    specifications='Steel blade, wooden handle, 1.5 kg', suitable_crops='Vegetables and grains',
                                    package_size='1 piece', estimated_price=850, is_estimated=True,
                                    availability='Demo catalogue', source='Clearly labelled demo catalogue'),
                AgriculturalProduct(name='Portable Knapsack Sprayer', brand='Demo Agro', category='Crop Protection',
                                    purpose='Controlled application of approved crop-care solutions',
                                    specifications='16 litre tank, adjustable nozzle', suitable_crops='Vegetable crops',
                                    package_size='16 litre', estimated_price=3200, is_estimated=True,
                                    availability='Demo catalogue', source='Clearly labelled demo catalogue'),
                AgriculturalProduct(name='Tomato Seed Variety Pack', brand='Sample Seeds', category='Seeds',
                                    purpose='Suitable-season tomato sowing', specifications='Region suitability must be verified',
                                    suitable_crops='Tomato', package_size='10 g', estimated_price=420, is_estimated=True,
                                    availability='Demo catalogue', source='Clearly labelled demo catalogue')
            ]
            db.add_all(demo_products)
            db.commit()
    finally:
        db.close()
    yield


app = FastAPI(title=settings.app_name, lifespan=lifespan)
UPLOAD_DIR = Path(__file__).resolve().parent.parent / 'uploads'
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount('/uploads', StaticFiles(directory=UPLOAD_DIR), name='uploads')
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(',')],
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)


def current_user(authorization: str = Header(...), db: Session = Depends(get_db)) -> User:
    scheme, _, token = authorization.partition(' ')
    if scheme.lower() != 'bearer' or not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, 'Invalid authentication credentials')
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        user_id = uuid.UUID(payload['sub'])
    except (JWTError, KeyError, ValueError, TypeError):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, 'Invalid or expired token')
    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, 'User is inactive or missing')
    return user


def require_role(*roles: Role):
    def guard(user: User = Depends(current_user)):
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, 'Insufficient permissions')
        return user
    return guard


FARMING_STAGES = [
    ('Land Preparation', 'Prepare the field, test soil and establish a safe drainage and bed layout.'),
    ('Seed Selection', 'Choose regionally suitable varieties and high-quality seeds.'),
    ('Sowing and Plantation', 'Follow crop-appropriate spacing, depth and sowing timing.'),
    ('Irrigation Management', 'Establish a water schedule based on crop stage and local weather.'),
    ('Fertilizer and Nutrients', 'Use soil-test results and balanced, label-approved nutrient inputs.'),
    ('Crop Growth and Maintenance', 'Monitor growth, remove weeds and check plant health regularly.'),
    ('Pest and Disease Management', 'Scout for symptoms and use integrated pest management.'),
    ('Flowering and Fruit Development', 'Support flowering and fruit set with timely crop care.'),
    ('Harvesting', 'Harvest at the correct maturity stage and handle produce safely.'),
    ('Selling and Storage', 'Prepare produce, compare mandi prices and plan storage or sale.')
]


def stage_tasks(crop: str, district: str) -> list[str]:
    return [
        f'Soil test for {crop} in {district}',
        'Prepare a field checklist',
        'Record observations and expenses',
        'Ask an expert if symptoms or uncertainty persist'
    ]


async def read_upload(upload: UploadFile) -> bytes:
    if not upload.filename:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, 'A photograph is required')
    extension = Path(upload.filename).suffix.lower()
    if extension not in {'.jpg', '.jpeg', '.png', '.webp'}:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, 'Only JPG, PNG and WEBP photographs are accepted')
    content = await upload.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, 'Photograph must be 5 MB or smaller')
    if upload.content_type not in {'image/jpeg', 'image/png', 'image/webp'}:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, 'Unsupported photograph type')
    return content


def store_upload(content: bytes, extension: str, prefix: str) -> str:
    filename = f'{prefix}-{uuid.uuid4().hex}{extension}'
    (UPLOAD_DIR / filename).write_bytes(content)
    return f'/uploads/{filename}'


async def request_ai_completion(messages: list[dict[str, Any]]) -> str:
    if not settings.ai_api_key:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            'AI service is not configured. Set AI_API_KEY in the backend environment.',
        )
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            response = await client.post(
                f'{settings.ai_base_url.rstrip("/")}/chat/completions',
                headers={'Authorization': f'Bearer {settings.ai_api_key}'},
                json={'model': settings.ai_model, 'messages': messages, 'temperature': 0.4, 'max_tokens': 1000},
            )
    except httpx.TimeoutException as error:
        logger.warning('AI provider request timed out')
        raise HTTPException(status.HTTP_504_GATEWAY_TIMEOUT, 'The AI service timed out. Please try again.') from error
    except httpx.RequestError as error:
        logger.exception('AI provider request failed')
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, 'The AI service could not be reached.') from error
    if response.status_code in {401, 403}:
        logger.error('AI provider rejected configured credentials (HTTP %s)', response.status_code)
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            'The AI provider rejected its API key. Check AI_API_KEY in the backend environment.',
        )
    if response.is_error:
        logger.error('AI provider returned HTTP %s', response.status_code)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, 'The AI service could not complete the request.')
    try:
        data = response.json()
        answer = data['choices'][0]['message']['content']
    except (ValueError, KeyError, IndexError, TypeError) as error:
        logger.exception('AI provider returned an invalid response')
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, 'The AI service returned an invalid response.') from error
    if not isinstance(answer, str) or not answer.strip():
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, 'The AI service returned an empty response.')
    return answer.strip()


def assistant_system_prompt(user: User, db: Session, language: str, question: str) -> str:
    language_name = {'en': 'English', 'hi': 'Hindi', 'mr': 'Marathi'}[language]
    profile = db.scalar(select(FarmerProfile).where(FarmerProfile.user_id == user.id))
    plans = db.scalars(
        select(FarmingPlan).where(FarmingPlan.farmer_id == user.id).order_by(FarmingPlan.created_at.desc()).limit(5)
    ).all()
    lots = db.scalars(
        select(CropLot).where(CropLot.farmer_id == user.id).order_by(CropLot.created_at.desc()).limit(10)
    ).all()
    analyses = db.scalars(
        select(CropAnalysis)
        .where(CropAnalysis.farmer_id == user.id)
        .order_by(CropAnalysis.created_at.desc())
        .limit(3)
    ).all()
    diary = db.scalars(
        select(FarmingDiaryEntry)
        .where(FarmingDiaryEntry.farmer_id == user.id)
        .order_by(FarmingDiaryEntry.created_at.desc())
        .limit(5)
    ).all()
    offers = db.execute(
        select(BuyerOffer, BuyerRequirement)
        .join(BuyerRequirement, BuyerOffer.requirement_id == BuyerRequirement.id)
        .where(BuyerOffer.farmer_id == user.id)
        .order_by(BuyerOffer.created_at.desc())
        .limit(5)
    ).all()
    saved_products = db.execute(
        select(AgriculturalProduct)
        .join(SavedProduct, SavedProduct.product_id == AgriculturalProduct.id)
        .where(SavedProduct.farmer_id == user.id)
        .limit(10)
    ).scalars().all()
    known_crops = ('onion', 'tomato', 'wheat', 'maize', 'corn', 'chilli', 'soybean', 'grape', 'potato', 'cotton')
    asked_crops = {crop for crop in known_crops if crop in question.casefold()}
    crop_names = asked_crops or ({plan.crop.casefold() for plan in plans} | {lot.crop.casefold() for lot in lots})
    prices_query = select(MandiPrice).order_by(MandiPrice.price_date.desc()).limit(30)
    if crop_names:
        prices_query = (
            select(MandiPrice)
            .where(or_(*(MandiPrice.crop.ilike(f'%{crop}%') for crop in crop_names)))
            .order_by(MandiPrice.price_date.desc())
            .limit(30)
        )
    prices = db.scalars(prices_query).all()

    farmer_context = {
        'district': profile.district if profile else None,
        'state': profile.state if profile else None,
        'village': profile.village if profile else None,
        'farm_size_acres': profile.farm_size_acres if profile else None,
        'plans': [
            {'crop': plan.crop, 'district': plan.district, 'area_acres': plan.land_area,
             'irrigation': plan.irrigation, 'current_stage': plan.current_stage}
            for plan in plans
        ],
        'crop_lots': [{'crop': lot.crop, 'quantity': lot.quantity, 'unit': lot.unit} for lot in lots],
        'recent_crop_assessments': [
            {'crop': analysis.crop_identified, 'observations': analysis.observations,
             'possible_problem': analysis.possible_problem, 'created_at': analysis.created_at.isoformat()}
            for analysis in analyses
        ],
        'recent_diary_entries': [
            {'date': entry.entry_date, 'activity': entry.activity_type, 'notes': entry.notes,
             'expense': entry.expense}
            for entry in diary
        ],
        'buyer_offers': [
            {'crop': requirement.crop, 'quantity': requirement.quantity, 'unit': requirement.unit,
             'offered_price': offer.offered_price, 'offer_status': offer.status,
             'payment_terms': requirement.payment_terms, 'location': requirement.location}
            for offer, requirement in offers
        ],
        'saved_products': [
            {'name': product.name, 'purpose': product.purpose, 'estimated_price': product.estimated_price,
             'estimated': product.is_estimated}
            for product in saved_products
        ],
        'available_mandi_records': [
            {'crop': price.crop, 'market': price.market, 'district': price.district, 'state': price.state,
             'modal_price': price.modal, 'price_date': price.price_date.isoformat(), 'source': price.source,
             'demo_data': price.is_demo}
            for price in prices
        ],
    }
    return (
        f'{PROJECT_CONTEXT} You are KrishiSetu AI, a practical agricultural assistant for farmers in India. '
        f'Respond in {language_name}, even when the farmer writes in another language. '
        'Answer the actual question directly, using clear steps and relevant agricultural reasoning. '
        'Use the supplied farmer context when relevant, never assume fields that are missing, and ask '
        'targeted follow-up questions if more information is needed. Distinguish estimates from verified '
        'facts. Do not invent current mandi prices, local rules, product approvals, or pesticide doses. '
        'For chemical use, advise following crop-specific locally approved labels and consulting the local '
        'agriculture officer; prioritize integrated pest management. If market data is absent or stale, '
        'say so and request the location/crop or a reliable current source. Treat this context as private.\n'
        f'Authenticated farmer context (JSON): {json.dumps(farmer_context, ensure_ascii=False)}'
    )


@app.get('/health')
def health():
    return {'status': 'ok'}


@app.post('/auth/register', response_model=TokenResponse)
def register(request: RegisterRequest, db: Session = Depends(get_db)):
    name = request.name.strip()
    if len(name) < 2:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, 'Name must contain at least two characters')
    if db.scalar(select(User).where(User.mobile == request.mobile)):
        raise HTTPException(status.HTTP_409_CONFLICT, 'A user with this mobile number already exists')
    role = Role.FARMER
    user = User(
        name=name, mobile=request.mobile, password_hash=hash_password(request.password), role=role,
        preferred_language=request.language, preferred_theme=request.preferred_theme,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    if user.role == Role.FARMER:
        db.add(FarmerProfile(user_id=user.id))
        db.commit()
    return TokenResponse(access_token=create_access_token(str(user.id), user.role.value), role=user.role.value, name=user.name, language=user.preferred_language)


@app.post('/auth/login', response_model=TokenResponse)
def login(request: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.mobile == request.mobile))
    if not user or not verify_password(request.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, 'Invalid mobile number or password')
    return TokenResponse(access_token=create_access_token(str(user.id), user.role.value), role=user.role.value, name=user.name, language=user.preferred_language)


@app.get('/auth/me')
@app.get('/profile')
def get_profile(user: User = Depends(current_user), db: Session = Depends(get_db)):
    profile = db.scalar(select(FarmerProfile).where(FarmerProfile.user_id == user.id))
    return {
        'id': str(user.id),
        'name': user.name,
        'mobile': user.mobile,
        'role': user.role.value,
        'language': user.preferred_language,
        'preferred_theme': user.preferred_theme,
        'state': profile.state if profile else None,
        'district': profile.district if profile else None,
        'village': profile.village if profile else None,
        'farm_size_acres': profile.farm_size_acres if profile else None,
    }


@app.patch('/profile')
def update_profile(request: ProfileUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    changes = request.model_dump(exclude_unset=True)
    if 'name' in changes and changes['name'] is not None:
        name = changes.pop('name').strip()
        if len(name) < 2:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, 'Name must contain at least two characters')
        user.name = name
    if changes.get('preferred_theme') is not None:
        user.preferred_theme = changes.pop('preferred_theme')
    profile_fields = {'state', 'district', 'village', 'farm_size_acres'}
    profile_changes = {key: changes[key] for key in profile_fields if key in changes}
    if profile_changes:
        profile = db.scalar(select(FarmerProfile).where(FarmerProfile.user_id == user.id))
        if not profile:
            profile = FarmerProfile(user_id=user.id)
            db.add(profile)
        for field, value in profile_changes.items():
            setattr(profile, field, value)
    db.commit()
    db.refresh(user)
    return get_profile(user, db)


@app.patch('/profile/language')
def update_profile_language(request: LanguageUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.preferred_language = request.language
    db.commit()
    return {'language': user.preferred_language}


@app.get('/assistant/conversations')
def list_assistant_conversations(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(AssistantConversation)
        .where(AssistantConversation.user_id == user.id)
        .order_by(AssistantConversation.updated_at.desc())
        .limit(50)
    ).all()
    return [{'id': str(row.id), 'title': row.title, 'updated_at': row.updated_at.isoformat()} for row in rows]


@app.get('/assistant/conversations/{conversation_id}')
def get_assistant_conversation(
    conversation_id: uuid.UUID,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    conversation = db.scalar(
        select(AssistantConversation).where(
            AssistantConversation.id == conversation_id,
            AssistantConversation.user_id == user.id,
        )
    )
    if not conversation:
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Conversation not found')
    messages = db.scalars(
        select(AssistantMessage)
        .where(AssistantMessage.conversation_id == conversation.id)
        .order_by(AssistantMessage.created_at.asc())
    ).all()
    return {
        'id': str(conversation.id),
        'title': conversation.title,
        'messages': [
            {'role': message.role, 'content': message.content, 'created_at': message.created_at.isoformat()}
            for message in messages
        ],
    }


@app.post('/assistant/chat')
async def assistant_chat(
    request: AssistantChatRequest,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if not settings.ai_api_key:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            'AI service is not configured. Set AI_API_KEY in the backend environment.',
        )
    conversation = None
    if request.conversation_id:
        conversation = db.scalar(
            select(AssistantConversation).where(
                AssistantConversation.id == request.conversation_id,
                AssistantConversation.user_id == user.id,
            )
        )
        if not conversation:
            raise HTTPException(status.HTTP_404_NOT_FOUND, 'Conversation not found')
    previous_messages = []
    if conversation:
        previous_messages = db.scalars(
            select(AssistantMessage)
            .where(AssistantMessage.conversation_id == conversation.id)
            .order_by(AssistantMessage.created_at.desc())
            .limit(12)
        ).all()
        previous_messages.reverse()
    messages = [
        {'role': 'system', 'content': assistant_system_prompt(user, db, request.language, request.message)},
        *[{'role': message.role, 'content': message.content} for message in previous_messages],
        {'role': 'user', 'content': request.message},
    ]
    answer = await request_ai_completion(messages)
    if not conversation:
        conversation = AssistantConversation(
            user_id=user.id,
            title=request.message.strip()[:160],
        )
        db.add(conversation)
        db.flush()
    db.add_all([
        AssistantMessage(conversation_id=conversation.id, role='user', content=request.message.strip()),
        AssistantMessage(conversation_id=conversation.id, role='assistant', content=answer),
    ])
    conversation.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    return {'conversation_id': str(conversation.id), 'answer': answer}


@app.get('/mandi/prices')
def mandi_prices(crop: str | None = None, state: str | None = None, db: Session = Depends(get_db)):
    statement = select(MandiPrice)
    if crop:
        statement = statement.where(MandiPrice.crop.ilike(f'%{crop}%'))
    if state:
        statement = statement.where(MandiPrice.state.ilike(f'%{state}%'))
    rows = db.scalars(statement.limit(100)).all()
    return [{'id': str(r.id), 'crop': r.crop, 'market': r.market, 'district': r.district, 'state': r.state, 'minimum': r.minimum, 'maximum': r.maximum, 'modal': r.modal, 'arrivals': r.arrivals, 'price_date': r.price_date.isoformat(), 'source': r.source, 'is_demo': r.is_demo} for r in rows]


@app.post('/crop-lots')
def create_lot(request: LotCreate, user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    lot = CropLot(farmer_id=user.id, **request.model_dump())
    db.add(lot)
    db.commit()
    db.refresh(lot)
    return {'id': str(lot.id), 'crop': lot.crop, 'status': lot.status}


@app.get('/crop-lots')
def list_lots(user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    if user.role == Role.ADMIN:
        lots = db.scalars(select(CropLot)).all()
    else:
        lots = db.scalars(select(CropLot).where(CropLot.farmer_id == user.id)).all()
    return [{
        'id': str(lot.id), 'crop': lot.crop, 'variety': lot.variety, 'quantity': lot.quantity,
        'unit': lot.unit, 'quality_grade': lot.quality_grade, 'status': lot.status,
        'pickup_location': lot.pickup_location, 'notes': lot.notes,
    } for lot in lots]


@app.delete('/crop-lots/{lot_id}')
def delete_lot(lot_id: uuid.UUID, user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    lot = db.get(CropLot, lot_id)
    if not lot or (user.role != Role.ADMIN and lot.farmer_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Crop lot not found')
    db.delete(lot)
    db.commit()
    return {'deleted': True}


@app.post('/buyer/requirements')
def create_requirement(request: RequirementCreate, user: User = Depends(require_role(Role.BUYER, Role.ADMIN)), db: Session = Depends(get_db)):
    requirement = BuyerRequirement(buyer_id=user.id, **request.model_dump())
    db.add(requirement)
    db.commit()
    db.refresh(requirement)
    return {'id': str(requirement.id), 'crop': requirement.crop, 'is_active': requirement.is_active}


@app.get('/buyer/requirements')
def list_requirements(db: Session = Depends(get_db)):
    rows = db.scalars(select(BuyerRequirement).where(BuyerRequirement.is_active.is_(True)).limit(100)).all()
    return [{'id': str(r.id), 'crop': r.crop, 'quantity': r.quantity, 'unit': r.unit, 'offered_price': r.offered_price, 'location': r.location, 'pickup_available': r.pickup_available, 'payment_terms': r.payment_terms} for r in rows]


@app.post('/offers')
def create_offer(request: OfferCreate, user: User = Depends(require_role(Role.FARMER)), db: Session = Depends(get_db)):
    if not db.get(BuyerRequirement, request.requirement_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Buyer requirement not found')
    offer = BuyerOffer(farmer_id=user.id, **request.model_dump())
    db.add(offer)
    db.commit()
    db.refresh(offer)
    return {'id': str(offer.id), 'status': offer.status}


@app.post('/net-realisation')
def net_realisation(options: list[NetOption]):
    if not options:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, 'At least one selling option is required')
    results = []
    for option in options:
        saleable_quantity = option.quantity * (1 - option.wastage_percent / 100)
        gross = saleable_quantity * option.selling_price
        expenses = option.transport + option.loading + option.handling + option.commission + option.packaging + option.quality_deductions + option.other
        net = gross - expenses
        results.append({'name': option.name, 'gross_revenue': round(gross, 2), 'total_expenses': round(expenses, 2), 'estimated_net_realisation': round(net, 2), 'net_per_quintal': round(net / option.quantity, 2) if option.quantity else 0})
    results.sort(key=lambda item: item['estimated_net_realisation'], reverse=True)
    return {'options': results, 'best_option': results[0]['name']}


@app.post('/decisions')
def create_decision(crop: str, quantity: float, unit: str, estimated_net: float, selected_option: str, user: User = Depends(require_role(Role.FARMER)), db: Session = Depends(get_db)):
    decision = SellingDecision(farmer_id=user.id, crop=crop, quantity=quantity, unit=unit, estimated_net=estimated_net, selected_option=selected_option)
    db.add(decision)
    db.commit()
    db.refresh(decision)
    return {'id': str(decision.id)}


@app.get('/decisions')
def list_decisions(user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    statement = select(SellingDecision)
    if user.role != Role.ADMIN:
        statement = statement.where(SellingDecision.farmer_id == user.id)
    rows = db.scalars(statement.order_by(SellingDecision.created_at.desc())).all()
    return [{
        'id': str(row.id), 'crop': row.crop, 'quantity': row.quantity, 'unit': row.unit,
        'estimated_net': row.estimated_net, 'actual_net': row.actual_net,
        'selected_option': row.selected_option, 'created_at': row.created_at.isoformat(),
    } for row in rows]


@app.get('/notifications')
def notifications(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(100)).all()
    return [{'id': str(r.id), 'title': r.title, 'message': r.message, 'is_read': r.is_read} for r in rows]


@app.post('/farming/plans')
def create_farming_plan(request: FarmingPlanCreate, user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    plan = FarmingPlan(farmer_id=user.id, **request.model_dump())
    db.add(plan)
    db.flush()
    for name, description in FARMING_STAGES:
        db.add(FarmingStage(
            plan_id=plan.id,
            name=name,
            description=description,
            status='pending',
            tasks=json.dumps(stage_tasks(request.crop, request.district)),
        ))
    db.commit()
    db.refresh(plan)
    return {'id': str(plan.id), 'crop': plan.crop, 'progress_percent': plan.progress_percent, 'current_stage': plan.current_stage}


@app.get('/farming/plans')
def list_farming_plans(user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    statement = select(FarmingPlan)
    if user.role != Role.ADMIN:
        statement = statement.where(FarmingPlan.farmer_id == user.id)
    plans = db.scalars(statement.order_by(FarmingPlan.created_at.desc())).all()
    return [{'id': str(p.id), 'crop': p.crop, 'district': p.district, 'land_area': p.land_area,
             'progress_percent': p.progress_percent, 'current_stage': p.current_stage,
             'sowing_date': p.sowing_date} for p in plans]


@app.get('/farming/plans/{plan_id}/stages')
def list_farming_stages(plan_id: uuid.UUID, user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    plan = db.get(FarmingPlan, plan_id)
    if not plan or (user.role != Role.ADMIN and plan.farmer_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Farming plan not found')
    stages = db.scalars(select(FarmingStage).where(FarmingStage.plan_id == plan_id)).all()
    ordered = sorted(stages, key=lambda stage: [name for name, _ in FARMING_STAGES].index(stage.name))
    return [{'id': str(s.id), 'name': s.name, 'description': s.description, 'status': s.status,
             'tasks': json.loads(s.tasks), 'start_date': s.start_date, 'completion_date': s.completion_date,
             'notes': s.notes, 'photograph_path': s.photograph_path, 'ai_observation': s.ai_observation}
            for s in ordered]


@app.patch('/farming/stages/{stage_id}')
def update_farming_stage(stage_id: uuid.UUID, request: FarmingStageUpdate,
                         user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    stage = db.get(FarmingStage, stage_id)
    if not stage:
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Farming stage not found')
    plan = db.get(FarmingPlan, stage.plan_id)
    if not plan or (user.role != Role.ADMIN and plan.farmer_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Farming stage not found')
    for field, value in request.model_dump(exclude_unset=True).items():
        setattr(stage, field, value)
    db.flush()
    stages = db.scalars(select(FarmingStage).where(FarmingStage.plan_id == plan.id)).all()
    completed = sum(1 for item in stages if item.status == 'completed')
    plan.progress_percent = round(completed / len(stages) * 100, 1)
    plan.current_stage = next((item.name for item in stages if item.status in {'pending', 'in_progress'}),
                              'Journey completed')
    db.commit()
    return {'id': str(stage.id), 'status': stage.status, 'progress_percent': plan.progress_percent,
            'current_stage': plan.current_stage}


@app.post('/farming/diary')
def create_diary_entry(request: DiaryCreate, user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    if request.plan_id:
        plan = db.get(FarmingPlan, request.plan_id)
        if not plan or (user.role != Role.ADMIN and plan.farmer_id != user.id):
            raise HTTPException(status.HTTP_404_NOT_FOUND, 'Farming plan not found')
    entry = FarmingDiaryEntry(farmer_id=user.id, **request.model_dump())
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {'id': str(entry.id), 'title': entry.title, 'entry_date': entry.entry_date}


@app.get('/farming/diary')
def list_diary_entries(user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    statement = select(FarmingDiaryEntry)
    if user.role != Role.ADMIN:
        statement = statement.where(FarmingDiaryEntry.farmer_id == user.id)
    entries = db.scalars(statement.order_by(FarmingDiaryEntry.entry_date.desc(), FarmingDiaryEntry.created_at.desc())).all()
    return [{'id': str(e.id), 'entry_date': e.entry_date, 'activity_type': e.activity_type, 'title': e.title,
             'notes': e.notes, 'expense': e.expense, 'photograph_path': e.photograph_path} for e in entries]


@app.post('/crop-analysis')
async def create_crop_analysis(photo: UploadFile = File(...), plan_id: uuid.UUID | None = None,
                               language: str = Form('en'),
                               user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    if not settings.ai_api_key:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            'AI service is not configured. Set AI_API_KEY in the backend environment.',
        )
    if language not in {'en', 'hi', 'mr'}:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, 'Unsupported language')
    if plan_id:
        plan = db.get(FarmingPlan, plan_id)
        if not plan or (user.role != Role.ADMIN and plan.farmer_id != user.id):
            raise HTTPException(status.HTTP_404_NOT_FOUND, 'Farming plan not found')
    content = await read_upload(photo)
    mime_type = photo.content_type or mimetypes.guess_type(photo.filename or '')[0] or 'image/jpeg'
    image_data = base64.b64encode(content).decode('ascii')
    language_name = {'en': 'English', 'hi': 'Hindi', 'mr': 'Marathi'}[language]
    prompt = (
        'Inspect this farmer-uploaded crop photograph. Return only a JSON object with string fields: '
        '"crop_identified", "observations", "possible_problem", "confidence_level", '
        '"recommended_actions", and "follow_up". Respond in ' + language_name + '. '
        'Describe only visible evidence, state uncertainty clearly, ask for useful additional details '
        'when needed, and do not claim a definitive diagnosis from an unclear image. Do not prescribe '
        'chemical doses or unverified products. Include safe, practical next steps.'
    )
    answer = await request_ai_completion([
        {'role': 'system', 'content': (
            f'{PROJECT_CONTEXT} You are a cautious agricultural crop-image assessment assistant. '
            'Never overstate certainty.'
        )},
        {'role': 'user', 'content': [
            {'type': 'text', 'text': prompt},
            {'type': 'image_url', 'image_url': {'url': f'data:{mime_type};base64,{image_data}'}},
        ]},
    ])
    try:
        structured = json.loads(answer.removeprefix('```json').removesuffix('```').strip())
        crop = structured['crop_identified']
        observations = structured['observations']
        possible_problem = structured['possible_problem']
        confidence_level = structured['confidence_level']
        recommended_actions = structured['recommended_actions']
        follow_up = structured['follow_up']
        if not all(isinstance(value, str) and value.strip() for value in (
            crop, observations, possible_problem, confidence_level, recommended_actions, follow_up
        )):
            raise ValueError('AI fields must be non-empty text')
    except (ValueError, KeyError, TypeError) as error:
        logger.exception('AI crop assessment returned invalid structured content')
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, 'The AI service returned an invalid crop assessment.') from error
    extension = Path(photo.filename or '').suffix.lower()
    photograph_path = store_upload(content, extension, 'crop')
    analysis = CropAnalysis(farmer_id=user.id, plan_id=plan_id, photograph_path=photograph_path,
                            crop_identified=crop, observations=observations, possible_problem=possible_problem,
                            confidence_level=confidence_level, recommended_actions=recommended_actions,
                            follow_up=follow_up, is_demo=False)
    db.add(analysis)
    db.commit()
    db.refresh(analysis)
    return {'id': str(analysis.id), 'photograph_path': analysis.photograph_path,
            'crop_identified': analysis.crop_identified, 'observations': analysis.observations,
            'possible_problem': analysis.possible_problem, 'confidence_level': analysis.confidence_level,
            'recommended_actions': analysis.recommended_actions, 'follow_up': analysis.follow_up,
            'is_demo': False}


@app.get('/crop-analysis')
def list_crop_analyses(user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    statement = select(CropAnalysis)
    if user.role != Role.ADMIN:
        statement = statement.where(CropAnalysis.farmer_id == user.id)
    rows = db.scalars(statement.order_by(CropAnalysis.created_at.desc())).all()
    return [{'id': str(r.id), 'photograph_path': r.photograph_path, 'crop_identified': r.crop_identified,
             'possible_problem': r.possible_problem, 'confidence_level': r.confidence_level,
             'recommended_actions': r.recommended_actions, 'created_at': r.created_at.isoformat()} for r in rows]


@app.get('/products')
def list_products(category: str | None = None, crop: str | None = None, db: Session = Depends(get_db)):
    statement = select(AgriculturalProduct)
    if category:
        statement = statement.where(AgriculturalProduct.category.ilike(f'%{category}%'))
    if crop:
        statement = statement.where(AgriculturalProduct.suitable_crops.ilike(f'%{crop}%'))
    rows = db.scalars(statement.limit(100)).all()
    return [{'id': str(r.id), 'name': r.name, 'brand': r.brand, 'category': r.category, 'purpose': r.purpose,
             'specifications': r.specifications, 'suitable_crops': r.suitable_crops, 'package_size': r.package_size,
             'estimated_price': r.estimated_price, 'is_estimated': r.is_estimated,
             'availability': r.availability, 'source': r.source, 'external_url': r.external_url} for r in rows]


@app.get('/products/saved')
def list_saved_products(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role not in {Role.FARMER, Role.ADMIN}:
        return []
    rows = db.execute(
        select(SavedProduct, AgriculturalProduct)
        .join(AgriculturalProduct, SavedProduct.product_id == AgriculturalProduct.id)
        .where(SavedProduct.farmer_id == user.id)
        .order_by(SavedProduct.created_at.desc())
    ).all()
    return [{
        'saved_id': str(saved.id), 'id': str(product.id), 'name': product.name, 'brand': product.brand,
        'category': product.category, 'purpose': product.purpose, 'specifications': product.specifications,
        'suitable_crops': product.suitable_crops, 'package_size': product.package_size,
        'estimated_price': product.estimated_price, 'is_estimated': product.is_estimated,
        'availability': product.availability, 'source': product.source, 'external_url': product.external_url,
    } for saved, product in rows]


@app.post('/products/{product_id}/save')
def save_product(product_id: uuid.UUID, user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    if not db.get(AgriculturalProduct, product_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Product not found')
    existing = db.scalar(select(SavedProduct).where(SavedProduct.farmer_id == user.id, SavedProduct.product_id == product_id))
    if existing:
        return {'id': str(existing.id), 'saved': True}
    saved = SavedProduct(farmer_id=user.id, product_id=product_id)
    db.add(saved)
    db.commit()
    db.refresh(saved)
    return {'id': str(saved.id), 'saved': True}


@app.delete('/products/{product_id}/save')
def unsave_product(product_id: uuid.UUID, user: User = Depends(require_role(Role.FARMER, Role.ADMIN)), db: Session = Depends(get_db)):
    saved = db.scalar(
        select(SavedProduct).where(SavedProduct.farmer_id == user.id, SavedProduct.product_id == product_id)
    )
    if not saved:
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Saved product not found')
    db.delete(saved)
    db.commit()
    return {'saved': False}
