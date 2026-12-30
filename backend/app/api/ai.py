from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from backend.app.ai.client import AIConfigError, AIError, openai_client
from backend.app.sessions import CurrentUser

router = APIRouter(prefix="/api/ai")


def handle_ai_error(_: Request, exc: AIError) -> JSONResponse:
    """A missing key is our fault (500); anything else is the AI provider's (502)."""
    status_code = 500 if isinstance(exc, AIConfigError) else 502
    return JSONResponse({"detail": str(exc)}, status_code=status_code)


@router.get("/connectivity")
def ai_connectivity(_: CurrentUser) -> dict:
    return {"ok": True, **openai_client.connectivity_test("2+2")}
