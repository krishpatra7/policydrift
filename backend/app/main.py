from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import router
from app.core.config import get_settings
from app.llm.base import LLMServiceError
from app.services.run_service import RunPersistenceError

settings = get_settings()

app = FastAPI(
    title="PolicyDrift API",
    description="Backend for evaluating whether an AI agent changes correctly when policy changes.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={"detail": jsonable_encoder(exc.errors())},
    )


@app.exception_handler(LLMServiceError)
async def llm_service_error_handler(
    _request: Request, exc: LLMServiceError
) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})


@app.exception_handler(ValueError)
async def value_error_handler(_request: Request, exc: ValueError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(RunPersistenceError)
async def run_persistence_error_handler(
    _request: Request, exc: RunPersistenceError
) -> JSONResponse:
    return JSONResponse(status_code=500, content={"detail": str(exc)})
