from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.db import get_session
from app.models.schemas import PromptRequest, TransactionResponse, UpdateRequest
from app.services.llm_service import parse_text_to_json
from app.services.transaction_service import apply_update_from_prompt
from app.services.validation_service import validate_transaction

router = APIRouter()


@router.post("/")
async def parse_input(payload: PromptRequest) -> dict:
    """Debug: parse a prompt into JSON without persisting a draft."""
    try:
        parsed = await parse_text_to_json(payload.text)
        validate_transaction(parsed)
        return {"parsed": parsed, "status": "valid"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/update", response_model=TransactionResponse)
async def update_from_prompt(
    payload: UpdateRequest,
    session: AsyncSession = Depends(get_session),
) -> TransactionResponse:
    try:
        return await apply_update_from_prompt(
            session, payload.session_id, payload.text
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
