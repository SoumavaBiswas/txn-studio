from typing import List, Optional

from pydantic import BaseModel, Field


class Agent(BaseModel):
    name: str
    split: float = Field(ge=0, le=100)


class Referral(BaseModel):
    name: str
    percentage: float = Field(ge=0, le=100)


class TransactionDraft(BaseModel):
    gross_commission: float = Field(gt=0)
    agents: List[Agent]
    referral: Optional[Referral] = None
    address: str


class PromptRequest(BaseModel):
    text: str
    session_id: Optional[str] = None


class UpdateRequest(BaseModel):
    session_id: str
    text: str


class TransactionResponse(BaseModel):
    id: str
    status: str
    link: str
    session_id: Optional[str] = None
    data: TransactionDraft
