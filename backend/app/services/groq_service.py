import asyncio
import json
import logging

from groq import (
    APIConnectionError,
    APIResponseValidationError,
    APIStatusError,
    APITimeoutError,
    AsyncGroq,
    AuthenticationError,
    PermissionDeniedError,
    RateLimitError,
)
from pydantic import ValidationError

from ..config import get_groq_settings
from ..errors import AppError
from ..prompts.blueprint_prompt import GENERATION_PROMPT, REFINEMENT_PROMPT
from ..schemas import BlueprintResponse

logger = logging.getLogger(__name__)


async def generate_blueprint(idea: str) -> BlueprintResponse:
    return await _request_blueprint(GENERATION_PROMPT, {"idea": idea})


async def refine_blueprint(blueprint: BlueprintResponse, instruction: str) -> BlueprintResponse:
    return await _request_blueprint(
        REFINEMENT_PROMPT, {"blueprint": blueprint.model_dump(), "instruction": instruction}
    )


def _invalid_response() -> AppError:
    return AppError(502, "AI_INVALID_RESPONSE", "The AI returned an unusable blueprint. Please try again.")


async def _request_blueprint(system_prompt: str, user_data: dict) -> BlueprintResponse:
    try:
        settings = get_groq_settings()
    except ValidationError:
        raise AppError(503, "AI_NOT_CONFIGURED", "The AI service has not been configured yet.") from None

    try:
        async with AsyncGroq(
            api_key=settings.api_key.get_secret_value(), timeout=settings.timeout, max_retries=0
        ) as client:
            completion = await asyncio.wait_for(
                client.chat.completions.create(
                    model=settings.model,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": json.dumps(user_data, ensure_ascii=False)},
                    ],
                    response_format={"type": "json_object"},
                    max_completion_tokens=4096,
                    temperature=0.3,
                ),
                timeout=settings.timeout,
            )
    except (APITimeoutError, asyncio.TimeoutError):
        raise AppError(504, "AI_TIMEOUT", "The AI is taking longer than expected. Please try again.") from None
    except RateLimitError:
        raise AppError(429, "AI_RATE_LIMIT", "The AI is busy. Wait a moment and try again.") from None
    except (AuthenticationError, PermissionDeniedError):
        raise AppError(503, "AI_UNAVAILABLE", "The AI service is unavailable right now.") from None
    except APIConnectionError:
        raise AppError(503, "AI_CONNECTION", "We could not reach the AI service. Please try again.") from None
    except APIResponseValidationError:
        raise _invalid_response() from None
    except APIStatusError as error:
        logger.warning("Groq returned HTTP %s", error.status_code)
        if isinstance(error.body, dict) and (
            error.body.get("code") == "json_validate_failed" or "failed_generation" in error.body
        ):
            raise _invalid_response() from None
        raise AppError(503, "AI_UNAVAILABLE", "The AI service is unavailable right now.") from None

    if not completion.choices or completion.choices[0].finish_reason != "stop":
        raise _invalid_response()
    content = completion.choices[0].message.content
    if not content:
        raise _invalid_response()
    try:
        return BlueprintResponse.model_validate_json(content)
    except ValidationError:
        raise _invalid_response() from None
