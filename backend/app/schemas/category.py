from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.core.catalog import is_valid_color_role, is_valid_icon


class CategoryRead(BaseModel):
    id: str
    tipo: str
    nombre: str
    icono: str
    color_rol: str
    orden: int
    seed_key: str | None = None
    archived_at: datetime | None = None
    product_count: int = 0


class CategoryListResponse(BaseModel):
    items: list[CategoryRead]


def _clean_name(value: str) -> str:
    stripped = value.strip()
    if not stripped:
        raise ValueError("el nombre no puede estar vacío")
    return stripped


class CategoryCreate(BaseModel):
    tipo: str = Field(pattern="^(expense|income)$")
    nombre: str = Field(min_length=1, max_length=60)
    icono: str = "tag"
    color_rol: str = "primary"

    @field_validator("nombre")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        return _clean_name(value)

    @field_validator("icono")
    @classmethod
    def icon_in_catalog(cls, value: str) -> str:
        if not is_valid_icon(value):
            raise ValueError("icono fuera del catálogo")
        return value

    @field_validator("color_rol")
    @classmethod
    def color_in_catalog(cls, value: str) -> str:
        if not is_valid_color_role(value):
            raise ValueError("color fuera del catálogo")
        return value


class CategoryUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=60)
    icono: str | None = None
    color_rol: str | None = None

    @field_validator("nombre")
    @classmethod
    def name_not_blank(cls, value: str | None) -> str | None:
        return _clean_name(value) if value is not None else None

    @field_validator("icono")
    @classmethod
    def icon_in_catalog(cls, value: str | None) -> str | None:
        if value is not None and not is_valid_icon(value):
            raise ValueError("icono fuera del catálogo")
        return value

    @field_validator("color_rol")
    @classmethod
    def color_in_catalog(cls, value: str | None) -> str | None:
        if value is not None and not is_valid_color_role(value):
            raise ValueError("color fuera del catálogo")
        return value


class ProductCreate(BaseModel):
    nombre: str = Field(min_length=1, max_length=80)

    @field_validator("nombre")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        return _clean_name(value)


class ProductRead(BaseModel):
    id: str
    category_id: str
    nombre: str


class ProductListResponse(BaseModel):
    items: list[ProductRead]


class IdResponse(BaseModel):
    id: UUID
