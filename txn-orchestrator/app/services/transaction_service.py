from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.db import Transaction, new_txn_id
from app.models.schemas import TransactionDraft, TransactionResponse
from app.services.llm_service import apply_edit, parse_text_to_json
from app.services.validation_service import validate_transaction


def _to_response(txn: Transaction) -> TransactionResponse:
    return TransactionResponse(
        id=txn.id,
        status=txn.status,
        link=f"/transactions/{txn.id}",
        session_id=txn.session_id,
        data=TransactionDraft(**txn.data),
    )


async def _latest_for_session(
    session: AsyncSession, session_id: str
) -> Transaction | None:
    stmt = (
        select(Transaction)
        .where(Transaction.session_id == session_id)
        .order_by(Transaction.created_at.desc())
        .limit(1)
    )
    result = await session.execute(stmt)
    return result.scalar_one_or_none()


async def _persist_new(
    session: AsyncSession, draft: TransactionDraft, session_id: str | None
) -> Transaction:
    txn = Transaction(
        id=new_txn_id(),
        session_id=session_id,
        status="draft",
        data=draft.model_dump(),
    )
    session.add(txn)
    await session.commit()
    await session.refresh(txn)
    return txn


async def create_draft_from_prompt(
    session: AsyncSession, prompt: str, session_id: str | None = None
) -> TransactionResponse:
    parsed = await parse_text_to_json(prompt)
    validate_transaction(parsed)
    draft = TransactionDraft(**parsed)
    txn = await _persist_new(session, draft, session_id)
    return _to_response(txn)


async def create_draft_from_payload(
    session: AsyncSession,
    draft: TransactionDraft,
    session_id: str | None = None,
) -> TransactionResponse:
    validate_transaction(draft.model_dump())
    txn = await _persist_new(session, draft, session_id)
    return _to_response(txn)


async def apply_update_from_prompt(
    session: AsyncSession, session_id: str, edit: str
) -> TransactionResponse:
    txn = await _latest_for_session(session, session_id)
    if txn is None:
        raise ValueError(f"No transaction found for session '{session_id}'")

    updated = await apply_edit(txn.data, edit)
    validate_transaction(updated)
    draft = TransactionDraft(**updated)

    txn.data = draft.model_dump()
    await session.commit()
    await session.refresh(txn)
    return _to_response(txn)


async def fetch_transaction(
    session: AsyncSession, txn_id: str
) -> TransactionResponse | None:
    txn = await session.get(Transaction, txn_id)
    if txn is None:
        return None
    return _to_response(txn)
