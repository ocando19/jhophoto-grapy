"""Router del asistente virtual contextual según el rol del usuario."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.seguridad import Usuario
from app.routers.auth import get_optional_current_user
from app.schemas.estudio import ChatbotRequest, ChatbotResponse
from app.services.chatbot_service import ChatbotService

router = APIRouter(prefix="/chatbot", tags=["Chatbot"])


@router.post(
    "",
    response_model=ChatbotResponse,
    summary="Consultar al asistente virtual (visitante, cliente o admin)",
)
def consultar_chatbot(
    payload: ChatbotRequest,
    current_user: Usuario | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> ChatbotResponse:
    """Responde consultas comerciales u operativas en tiempo real según el rol."""
    service = ChatbotService(db)
    return service.responder(
        mensaje=payload.mensaje,
        usuario=current_user,
        idioma_solicitado=payload.idioma,
    )
