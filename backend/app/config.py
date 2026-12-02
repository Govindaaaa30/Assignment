import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from pydantic import BaseModel, Field, SecretStr

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


class GroqSettings(BaseModel):
    api_key: SecretStr = Field(min_length=1)
    model: str = Field(min_length=1)
    timeout: float = Field(gt=0, le=120)


@lru_cache
def get_groq_settings() -> GroqSettings:
    return GroqSettings(
        api_key=os.getenv("GROQ_API_KEY", "").strip(),
        model=os.getenv("GROQ_MODEL", "").strip(),
        timeout=os.getenv("REQUEST_TIMEOUT", "30"),
    )


def get_frontend_origin() -> str:
    origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").strip().rstrip("/")
    parsed = urlsplit(origin)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username is not None
        or parsed.path
        or parsed.query
        or parsed.fragment
        or any(character.isspace() for character in origin)
    ):
        raise ValueError("FRONTEND_ORIGIN must be an HTTP(S) origin.")
    return origin
