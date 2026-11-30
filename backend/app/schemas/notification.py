from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class NotificationRead(BaseModel):
    id: str
    type: str
    period: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)
    read_at: datetime | None = None
    created_at: datetime


class NotificationListResponse(BaseModel):
    items: list[NotificationRead]
    unread_count: int


class PushTokenCreate(BaseModel):
    token: str = Field(min_length=1, max_length=255)
    platform: str = Field(pattern="^(web|ios|android)$")


class PushTokenRead(BaseModel):
    id: str
    token: str
    platform: str
