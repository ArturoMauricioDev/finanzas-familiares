from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, condecimal, field_validator, model_validator

from app.core.period import today

MovementType = Literal["expense", "income"]


class MovementCreate(BaseModel):
    tipo: MovementType
    monto: condecimal(max_digits=12, decimal_places=2, gt=0)
    category_id: UUID
    product_id: UUID | None = None
    fecha: date
    nota: str | None = Field(default=None, max_length=280)
    client_id: UUID | None = None
    allow_duplicate: bool = False

    @field_validator("fecha")
    @classmethod
    def not_in_the_future(cls, value: date) -> date:
        if value is not None and value > today():
            raise ValueError("fecha no puede ser futura")
        return value

    @field_validator("nota")
    @classmethod
    def strip_nota(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None

    @model_validator(mode="after")
    def product_only_for_expenses(self):
        if self.tipo == "income" and self.product_id is not None:
            raise ValueError("los ingresos no admiten producto")
        return self


class MovementUpdate(BaseModel):
    tipo: MovementType | None = None
    monto: condecimal(max_digits=12, decimal_places=2, gt=0) | None = None
    category_id: UUID | None = None
    product_id: UUID | None = None
    fecha: date | None = None
    nota: str | None = Field(default=None, max_length=280)

    @field_validator("fecha")
    @classmethod
    def not_in_the_future(cls, value: date | None) -> date | None:
        if value is not None and value > today():
            raise ValueError("fecha no puede ser futura")
        return value

    @field_validator("nota")
    @classmethod
    def strip_nota(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None


class CategoryBrief(BaseModel):
    id: str
    nombre: str
    icono: str


class ProductBrief(BaseModel):
    id: str
    nombre: str


class AuthorBrief(BaseModel):
    user_id: str
    nombre_visualizacion: str | None = None


class MovementRead(BaseModel):
    id: str
    tipo: str
    monto: Decimal
    category: CategoryBrief
    product: ProductBrief | None = None
    fecha: date
    nota: str | None = None
    author: AuthorBrief
    client_id: str | None = None
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None = None


class MovementTotals(BaseModel):
    income: Decimal
    expense: Decimal
    balance: Decimal


class MovementDay(BaseModel):
    fecha: date
    totals: MovementTotals
    movements: list[MovementRead]


class MovementListResponse(BaseModel):
    period: str
    scope: Literal["family", "self"]
    editable: bool
    days: list[MovementDay]
    totals: MovementTotals
    family_totals: MovementTotals
    total_count: int
    limit: int
    offset: int
    has_more: bool


class CategoryBreakdown(BaseModel):
    category: CategoryBrief
    income: Decimal
    expense: Decimal
    total: Decimal


class MovementSummaryResponse(BaseModel):
    period: str
    scope: Literal["family", "self"]
    editable: bool
    totals: MovementTotals
    family_totals: MovementTotals
    by_category: list[CategoryBreakdown]
    last_movement: MovementRead | None = None
