from app.core.text import normalize_name
from app.models.category import Category, CategoryTypeEnum

EXPENSE_COLOR_BY_SEED = {
    "food": "primary",
    "home": "secondary",
    "transport": "tertiary",
    "health": "error",
    "education": "primary",
    "leisure": "secondary",
    "services": "tertiary",
    "shopping": "primary",
    "subscriptions": "secondary",
    "pets": "tertiary",
    "other_expense": "secondary",
}

EXPENSE_SEED = [
    ("food", "Alimentación", "utensils"),
    ("home", "Hogar", "home"),
    ("transport", "Transporte", "car"),
    ("health", "Salud", "heart-pulse"),
    ("education", "Educación", "book-open"),
    ("leisure", "Ocio", "gamepad-2"),
    ("services", "Servicios", "zap"),
    ("shopping", "Compras", "shopping-bag"),
    ("subscriptions", "Suscripciones", "repeat"),
    ("pets", "Mascotas", "paw-print"),
    ("other_expense", "Otros", "more-horizontal"),
]

INCOME_SEED = [
    ("salary", "Salario", "briefcase"),
    ("freelance", "Freelance/Extra", "sparkles"),
    ("sales", "Ventas", "tag"),
    ("refunds", "Reembolsos", "rotate-ccw"),
    ("gifts", "Regalos", "gift"),
    ("other_income", "Otros", "more-horizontal"),
]

CATEGORY_SEED = [
    *[
        (seed_key, CategoryTypeEnum.expense, nombre, icono, EXPENSE_COLOR_BY_SEED[seed_key], orden)
        for orden, (seed_key, nombre, icono) in enumerate(EXPENSE_SEED)
    ],
    *[
        (seed_key, CategoryTypeEnum.income, nombre, icono, "success", orden)
        for orden, (seed_key, nombre, icono) in enumerate(INCOME_SEED)
    ],
]


def seed_family_categories(db, family_id) -> None:
    """Idempotent seed keyed by (family_id, seed_key)."""

    existing = {
        seed_key
        for (seed_key,) in db.query(Category.seed_key).filter(Category.family_id == family_id).all()
        if seed_key is not None
    }
    for seed_key, tipo, nombre, icono, color_rol, orden in CATEGORY_SEED:
        if seed_key in existing:
            continue
        db.add(
            Category(
                family_id=family_id,
                tipo=tipo,
                nombre=nombre,
                nombre_normalizado=normalize_name(nombre),
                icono=icono,
                color_rol=color_rol,
                orden=orden,
                seed_key=seed_key,
            )
        )
    db.flush()
