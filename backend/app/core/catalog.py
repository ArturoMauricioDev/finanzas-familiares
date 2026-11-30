"""Closed visual catalog for finance categories.

Mirrors ``shared/finance/category-catalog.json`` so the backend can validate
icons and color roles without depending on the monorepo layout at runtime.
"""

ALLOWED_ICONS = {
    "home",
    "utensils",
    "car",
    "heart-pulse",
    "book-open",
    "gamepad-2",
    "zap",
    "shopping-bag",
    "repeat",
    "paw-print",
    "briefcase",
    "sparkles",
    "tag",
    "rotate-ccw",
    "gift",
    "more-horizontal",
}

ALLOWED_COLOR_ROLES = {"primary", "secondary", "tertiary", "error", "success", "warning"}

DEFAULT_ICON = "tag"
DEFAULT_COLOR_ROLE = "primary"


def is_valid_icon(icon: str) -> bool:
    return icon in ALLOWED_ICONS


def is_valid_color_role(color: str) -> bool:
    return color in ALLOWED_COLOR_ROLES
