import logging
import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1 import assistant, predict, routes
from app.core.cache import fare_cache
from app.core.config import settings
from app.core.db import supabase_client
from app.core.logging import configure_json_logging
from app.core.rate_limit import extract_client_ip
from app.scrapers.serpapi import LiveDataUnavailable

configure_json_logging(settings.LOG_LEVEL)
logger = logging.getLogger("napier.api")

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="National Airfare Price Index Engine: live one-way fares, forecasts and archived index trends",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.middleware("http")
async def json_request_logger(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    logger.info(
        "http_request",
        extra={
            "method": request.method,
            "path": request.url.path,
            "status_code": response.status_code,
            "duration_ms": duration_ms,
            "client_ip": extract_client_ip(request),
        },
    )
    return response


@app.exception_handler(LiveDataUnavailable)
async def live_data_unavailable(_: Request, exc: LiveDataUnavailable):
    return JSONResponse(status_code=503, content={"detail": {"code": "LIVE_DATA_UNAVAILABLE", "message": exc.reason}})


app.include_router(routes.router, prefix="/api/v1", tags=["Routes & Archive"])
app.include_router(predict.router, prefix="/api/v1", tags=["Live Fares & Forecast"])
app.include_router(assistant.router, prefix="/api/v1/assistant", tags=["AI Assistant"])


@app.get("/")
def read_root():
    return {"status": "online", "engine": "NAPIER v2.0", "docs": "/docs", "health": "/health"}


@app.get("/health")
def health_check():
    cache_backend = (
        "redis"
        if fare_cache._redis is not None
        else ("supabase" if fare_cache._supabase is not None else "memory")
    )
    return {
        "status": "ok",
        "engine": "NAPIER v2.0",
        "serpapi_configured": bool(settings.SERPAPI_KEY),
        "supabase_configured": supabase_client is not None,
        "cache_backend": cache_backend,
    }
