from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')

    app_name: str = 'KrishiSetu AI API'
    database_url: str = 'postgresql+psycopg://postgres:postgres@localhost:5432/krishisetu'
    jwt_secret: str = 'change-this-secret-before-production'
    jwt_algorithm: str = 'HS256'
    access_token_minutes: int = 60
    cors_origins: str = 'http://localhost:5173'
    ai_api_key: str = ''
    ai_base_url: str = 'https://openrouter.ai/api/v1'
    ai_model: str = 'openrouter/free'
    ai_timeout_seconds: float = 45


settings = Settings()
