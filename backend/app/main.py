import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import get_frontend_origin
from .errors import AppError
from .schemas import BlueprintResponse, GenerateRequest, RefineRequest
from .services.groq_service import generate_blueprint, refine_blueprint

logger = logging.getLogger(__name__)
app = FastAPI(title="Mini Idea Structurer", version="1.0.0")


def error_response(error: AppError) -> JSONResponse:
    return JSONResponse(
        status_code=error.status,
        content={"detail": {"code": error.code, "message": error.message}},
    )


@app.middleware("http")
async def handle_unexpected_errors(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception as error:
        logger.error("Unexpected API error (%s)", type(error).__name__)
        return error_response(AppError(500, "INTERNAL_ERROR", "Something went wrong. Please try again."))


app.add_middleware(
    CORSMiddleware,
    allow_origins=[get_frontend_origin()],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(AppError)
async def handle_app_error(_request: Request, error: AppError) -> JSONResponse:
    logger.warning("Request failed with %s (%s)", error.code, error.status)
    return error_response(error)


@app.exception_handler(RequestValidationError)
async def handle_validation_error(_request: Request, error: RequestValidationError) -> JSONResponse:
    for issue in error.errors():
        field = issue["loc"]
        if issue["type"] == "string_too_short" and field in (("body", "idea"), ("body", "instruction")):
            message = "Enter a product idea." if field[-1] == "idea" else "Describe what you want to change."
            return error_response(AppError(400, "EMPTY_INPUT", message))
    return error_response(
        AppError(422, "INVALID_REQUEST", "Check that all required fields are valid and within their limits.")
    )


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


@app.post("/api/generate", response_model=BlueprintResponse)
async def generate(request: GenerateRequest) -> BlueprintResponse:
    return await generate_blueprint(request.idea)


@app.post("/api/refine", response_model=BlueprintResponse)
async def refine(request: RefineRequest) -> BlueprintResponse:
    return await refine_blueprint(request.blueprint, request.instruction)
