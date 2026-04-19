import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core.config import settings
from app.models.db import init_db
from app.routes import parse, transactions

logging.basicConfig(level=settings.LOG_LEVEL)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_db()
    yield


app = FastAPI(title="LLM Transaction Builder", lifespan=lifespan)

app.include_router(parse.router, prefix="/parse", tags=["Parse"])
app.include_router(transactions.router, prefix="/transactions", tags=["Transactions"])


@app.get("/", tags=["Health"])
async def health() -> dict:
    return {"status": "ok", "app": settings.APP_NAME, "env": settings.ENV}
