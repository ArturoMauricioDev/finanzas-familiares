from datetime import date

from pydantic import BaseModel


class MonthStatusRead(BaseModel):
    period: str
    editable: bool
    closed: bool
    grace_ends_on: date | None = None
    can_close: bool


class MonthListResponse(BaseModel):
    items: list[MonthStatusRead]
