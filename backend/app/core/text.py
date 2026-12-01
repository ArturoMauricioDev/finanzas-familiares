import re
import unicodedata


def normalize_name(value: str) -> str:
    """Lowercase, strip accents and collapse whitespace for duplicate detection."""

    decomposed = unicodedata.normalize("NFKD", value)
    without_marks = "".join(char for char in decomposed if not unicodedata.combining(char))
    collapsed = re.sub(r"\s+", " ", without_marks).strip().lower()
    return collapsed
