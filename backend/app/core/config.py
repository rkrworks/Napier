from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    PROJECT_NAME: str = "NAPIER AI Engine"
    PORT: int = 8000
    LOG_LEVEL: str = "INFO"
    SUPABASE_URL: str | None = None
    SUPABASE_KEY: str | None = None
    SERPAPI_KEY: str | None = None
    SERPAPI_GL: str = "in"
    SERPAPI_TIMEOUT_SECONDS: float = 15.0
    REDIS_URL: str | None = None
    CACHE_TTL_SECONDS: int = 2700  # 45 min; clamped to 30-60 min
    RATE_LIMIT_REQUESTS: int = 30
    RATE_LIMIT_WINDOW_SECONDS: int = 60
    ALLOWED_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    @field_validator("CACHE_TTL_SECONDS")
    @classmethod
    def _clamp_ttl(cls, v: int) -> int:
        return max(1800, min(3600, v))

    @field_validator("SERPAPI_TIMEOUT_SECONDS")
    @classmethod
    def _clamp_timeout(cls, v: float) -> float:
        return max(3.0, min(30.0, float(v)))

    @field_validator("RATE_LIMIT_REQUESTS")
    @classmethod
    def _clamp_rate_limit_requests(cls, v: int) -> int:
        return max(1, min(1000, v))

    @field_validator("RATE_LIMIT_WINDOW_SECONDS")
    @classmethod
    def _clamp_rate_limit_window(cls, v: int) -> int:
        return max(1, min(3600, v))

    @property
    def origins(self) -> list[str]:
        raw = self.ALLOWED_ORIGINS.strip()
        if not raw:
            return []
        parsed: list[str] = []
        for item in raw.split(","):
            origin = item.strip().rstrip("/")
            if not origin or origin == "*":
                continue
            if origin not in parsed:
                parsed.append(origin)
        return parsed


settings = Settings()
