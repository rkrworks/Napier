from typing import Any, List, Optional

from pydantic import BaseModel, Field, model_validator


class CarrierQuote(BaseModel):
    name: str
    code: str
    price: int
    stops: int
    duration_min: Optional[int] = None
    departure_time: Optional[str] = None
    arrival_time: Optional[str] = None
    booking_url: str
    is_connecting: Optional[bool] = False
    operating_carriers: Optional[List[str]] = None


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    origin: str = Field(..., pattern=r"^[A-Za-z]{3}$")
    destination: str = Field(..., pattern=r"^[A-Za-z]{3}$")
    date: Optional[str] = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")

    @model_validator(mode="after")
    def _validate_distinct_airports(self) -> "ChatRequest":
        if self.origin.upper() == self.destination.upper():
            raise ValueError("origin and destination must differ")
        return self


class ChatResponse(BaseModel):
    markdown_advice: str
    status_badge: str
    recommendation: str
    suggested_queries: List[str]
    carrier_links: List[CarrierQuote]
    ml_summary: dict[str, Any]
