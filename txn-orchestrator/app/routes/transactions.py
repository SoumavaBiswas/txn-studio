from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.db import get_session
from app.models.schemas import PromptRequest, TransactionDraft, TransactionResponse
from app.services.transaction_service import (
    create_draft_from_payload,
    create_draft_from_prompt,
    fetch_transaction,
)

router = APIRouter()


@router.post("/from-prompt", response_model=TransactionResponse)
async def create_from_prompt(
    payload: PromptRequest,
    session: AsyncSession = Depends(get_session),
) -> TransactionResponse:
    try:
        return await create_draft_from_prompt(
            session, payload.text, payload.session_id
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Unexpected error: {e}")


@router.post("/", response_model=TransactionResponse)
async def create_from_json(
    draft: TransactionDraft,
    session: AsyncSession = Depends(get_session),
) -> TransactionResponse:
    try:
        return await create_draft_from_payload(session, draft)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/{txn_id}", response_model=TransactionResponse)
async def get_transaction_by_id(
    txn_id: str,
    session: AsyncSession = Depends(get_session),
) -> TransactionResponse:
    result = await fetch_transaction(session, txn_id)
    if result is None:
        raise HTTPException(status_code=404, detail=f"Transaction {txn_id} not found")
    return result
