from fastapi import Depends, FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.v1 import (
    auth,
    categories,
    families,
    invitations,
    months,
    movements,
    notifications,
    realtime,
    users,
)
from app.core.config import settings
from app.core.deps import get_db
from app.core.errors import (
    UnhandledExceptionMiddleware,
    http_exception_handler,
    validation_exception_handler,
)

app = FastAPI(title="Finanzas Familiares API", version="1.0.0")

# El middleware de errores va primero para que CORS quede por fuera y las
# respuestas 500 conserven las cabeceras de origen.
app.add_middleware(UnhandledExceptionMiddleware)

cors_origins = [origin.strip() for origin in settings.CORS_ORIGINS.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)

app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(users.router, prefix="/api/v1/users", tags=["users"])
app.include_router(families.router, prefix="/api/v1/families", tags=["families"])
app.include_router(invitations.router, prefix="/api/v1", tags=["invitations"])
app.include_router(categories.router, prefix="/api/v1/categories", tags=["finance"])
app.include_router(movements.router, prefix="/api/v1/movements", tags=["finance"])
app.include_router(months.router, prefix="/api/v1/months", tags=["finance"])
app.include_router(notifications.router, prefix="/api/v1/notifications", tags=["finance"])
app.include_router(realtime.router, prefix="/api/v1", tags=["realtime"])


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "database": "error"},
        )
    return {"status": "ok", "database": "ok"}
