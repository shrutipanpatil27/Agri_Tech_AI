import json

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import main as main_module
from app.config import settings
from app.database import Base, get_db


@pytest.fixture
def client(tmp_path, monkeypatch):
    engine = create_engine(f'sqlite:///{tmp_path / "test.db"}')
    Base.metadata.create_all(engine)
    upload_dir = tmp_path / 'uploads'
    upload_dir.mkdir()
    monkeypatch.setattr(main_module, 'UPLOAD_DIR', upload_dir)
    test_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    def override_get_db():
        with test_session() as session:
            yield session

    main_module.app.dependency_overrides[get_db] = override_get_db
    monkeypatch.setattr(settings, 'ai_api_key', 'test-key')
    test_client = TestClient(main_module.app)
    yield test_client
    main_module.app.dependency_overrides.clear()
    engine.dispose()


def register(client: TestClient, name: str, mobile: str) -> str:
    response = client.post('/auth/register', json={
        'name': name,
        'mobile': mobile,
        'password': 'test-password-123',
        'language': 'en',
        'preferred_theme': 'dark',
    })
    assert response.status_code == 200
    return response.json()['access_token']


def test_authenticated_profile_is_resolved_from_each_jwt(client: TestClient):
    register(client, 'Shruti Farmer', '+15550000001')
    register(client, 'Amit Farmer', '+15550000002')
    account_a = client.post('/auth/login', json={
        'mobile': '+15550000001', 'password': 'test-password-123',
    }).json()['access_token']
    account_b = client.post('/auth/login', json={
        'mobile': '+15550000002', 'password': 'test-password-123',
    }).json()['access_token']

    profile_a = client.get('/profile', headers={'Authorization': f'Bearer {account_a}'}).json()
    profile_b = client.get('/auth/me', headers={'Authorization': f'Bearer {account_b}'}).json()

    assert profile_a['name'] == 'Shruti Farmer'
    assert profile_b['name'] == 'Amit Farmer'
    assert profile_a['id'] != profile_b['id']
    assert profile_a['preferred_theme'] == 'dark'
    assert profile_b['preferred_theme'] == 'dark'

    updated = client.patch('/profile', headers={'Authorization': f'Bearer {account_a}'}, json={
        'name': 'Shruti Updated', 'district': 'Pune', 'farm_size_acres': 2.5,
    }).json()
    assert updated['name'] == 'Shruti Updated'
    assert updated['district'] == 'Pune'
    assert updated['farm_size_acres'] == 2.5


def test_public_registration_cannot_assign_privileged_role(client: TestClient):
    response = client.post('/auth/register', json={
        'name': 'Standard Farmer',
        'mobile': '+15550000009',
        'password': 'test-password-123',
        'role': 'admin',
    })

    assert response.status_code == 200
    profile = client.get('/profile', headers={
        'Authorization': f"Bearer {response.json()['access_token']}",
    }).json()
    assert profile['role'] == 'farmer'


def test_assistant_context_is_saved_and_private_to_the_owner(client: TestClient, monkeypatch):
    token_a = register(client, 'Farmer A', '+15550000003')
    token_b = register(client, 'Farmer B', '+15550000004')
    provider_calls = []

    async def fake_completion(messages):
        provider_calls.append(messages)
        question = messages[-1]['content']
        return f'Answer about: {question}'

    monkeypatch.setattr(main_module, 'request_ai_completion', fake_completion)
    headers_a = {'Authorization': f'Bearer {token_a}'}
    headers_b = {'Authorization': f'Bearer {token_b}'}

    first = client.post('/assistant/chat', headers=headers_a, json={
        'message': 'How do I grow onions?', 'language': 'en',
    })
    assert first.status_code == 200
    conversation_id = first.json()['conversation_id']
    system_prompt = provider_calls[0][0]['content']
    assert 'India-focused farmer support platform' in system_prompt
    assert 'farming plans and stage tracking' in system_prompt
    assert 'cannot change app records' in system_prompt
    follow_up = client.post('/assistant/chat', headers=headers_a, json={
        'message': 'How much water do they need?',
        'conversation_id': conversation_id,
        'language': 'en',
    })
    assert follow_up.status_code == 200
    assert 'How do I grow onions?' in str(provider_calls[1])

    other_owner = client.get(f'/assistant/conversations/{conversation_id}', headers=headers_b)
    other_list = client.get('/assistant/conversations', headers=headers_b)
    assert other_owner.status_code == 404
    assert other_list.json() == []


def test_crop_records_are_scoped_to_the_authenticated_farmer(client: TestClient):
    token_a = register(client, 'Farmer A', '+15550000006')
    token_b = register(client, 'Farmer B', '+15550000007')
    created = client.post('/crop-lots', headers={'Authorization': f'Bearer {token_a}'}, json={
        'crop': 'Onion', 'quantity': 7, 'unit': 'quintal', 'status': 'available',
    })
    assert created.status_code == 200
    own_rows = client.get('/crop-lots', headers={'Authorization': f'Bearer {token_a}'}).json()
    other_rows = client.get('/crop-lots', headers={'Authorization': f'Bearer {token_b}'}).json()
    assert len(own_rows) == 1
    assert other_rows == []


def test_assistant_returns_explicit_error_when_provider_is_not_configured(client: TestClient, monkeypatch):
    token = register(client, 'Farmer C', '+15550000005')
    monkeypatch.setattr(settings, 'ai_api_key', '')

    response = client.post(
        '/assistant/chat',
        headers={'Authorization': f'Bearer {token}'},
        json={'message': 'How do I grow onions?', 'language': 'en'},
    )

    assert response.status_code == 503
    assert 'AI_API_KEY' in response.json()['detail']


def test_provider_request_uses_server_key_and_openai_compatible_payload(monkeypatch):
    requests = []

    def handle_request(request):
        requests.append(request)
        return httpx.Response(200, json={
            'choices': [{'message': {'role': 'assistant', 'content': 'Question-specific answer'}}],
        })

    original_client = httpx.AsyncClient

    def client_with_mock_transport(*args, **kwargs):
        return original_client(*args, transport=httpx.MockTransport(handle_request), **kwargs)

    monkeypatch.setattr(settings, 'ai_api_key', 'server-only-test-key')
    monkeypatch.setattr(settings, 'ai_base_url', 'https://provider.test/v1')
    monkeypatch.setattr(settings, 'ai_model', 'test-agriculture-model')
    monkeypatch.setattr(main_module.httpx, 'AsyncClient', client_with_mock_transport)

    import asyncio

    answer = asyncio.run(main_module.request_ai_completion([
        {'role': 'user', 'content': 'How do I grow onions?'},
    ]))

    assert answer == 'Question-specific answer'
    assert requests[0].url == 'https://provider.test/v1/chat/completions'
    assert requests[0].headers['Authorization'] == 'Bearer server-only-test-key'
    payload = json.loads(requests[0].content)
    assert payload['model'] == 'test-agriculture-model'
    assert payload['messages'][0]['content'] == 'How do I grow onions?'


def test_provider_auth_error_explains_that_the_configured_key_was_rejected(monkeypatch):
    def handle_request(request):
        return httpx.Response(401)

    original_client = httpx.AsyncClient

    def client_with_mock_transport(*args, **kwargs):
        return original_client(*args, transport=httpx.MockTransport(handle_request), **kwargs)

    monkeypatch.setattr(settings, 'ai_api_key', 'invalid-test-key')
    monkeypatch.setattr(main_module.httpx, 'AsyncClient', client_with_mock_transport)

    import asyncio

    with pytest.raises(HTTPException) as error:
        asyncio.run(main_module.request_ai_completion([
            {'role': 'user', 'content': 'How do I grow onions?'},
        ]))

    assert error.value.status_code == 502
    assert 'AI_API_KEY' in error.value.detail


def test_crop_scan_uses_the_uploaded_image_and_saves_real_assessment(client: TestClient, monkeypatch):
    token = register(client, 'Image Farmer', '+15550000008')
    image_messages = []
    assessment = {
        'crop_identified': 'Tomato',
        'observations': 'Several lower leaves appear pale in the submitted photo.',
        'possible_problem': 'The image alone cannot distinguish nutrient stress from watering stress.',
        'confidence_level': 'Low',
        'recommended_actions': 'Check soil moisture and inspect newer leaves before changing fertilizer.',
        'follow_up': 'Share a whole-plant photo and describe recent irrigation.',
    }

    async def fake_completion(messages):
        image_messages.extend(messages)
        return json.dumps(assessment)

    monkeypatch.setattr(main_module, 'request_ai_completion', fake_completion)
    response = client.post(
        '/crop-analysis',
        headers={'Authorization': f'Bearer {token}'},
        data={'language': 'en'},
        files={'photo': ('tomato.jpg', b'fake-image-bytes', 'image/jpeg')},
    )

    assert response.status_code == 200
    assert response.json()['is_demo'] is False
    assert response.json()['possible_problem'] == assessment['possible_problem']
    assert 'India-focused farmer support platform' in image_messages[0]['content']
    assert 'data:image/jpeg;base64,' in image_messages[-1]['content'][1]['image_url']['url']
