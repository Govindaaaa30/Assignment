import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
from fastapi.testclient import TestClient
from groq import APIConnectionError, APIStatusError, APITimeoutError, AuthenticationError, RateLimitError

from app.config import get_frontend_origin, get_groq_settings
from app.main import app
from app.services import groq_service

IDEA = {"idea": "Expense tracker for college students"}
GROQ_REQUEST = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")


@pytest.fixture
def api(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "test-key-never-used-for-network")
    monkeypatch.setenv("GROQ_MODEL", "openai/gpt-oss-20b")
    monkeypatch.setenv("REQUEST_TIMEOUT", "30")
    get_groq_settings.cache_clear()
    completion = AsyncMock()
    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=completion)))
    context = AsyncMock()
    context.__aenter__.return_value = client
    constructor = Mock(return_value=context)
    monkeypatch.setattr(groq_service, "AsyncGroq", constructor)
    with TestClient(app) as client:
        yield client, completion, constructor
    get_groq_settings.cache_clear()


@pytest.fixture
def blueprint():
    return {
        "problem_statement": "Students need a quick way to track spending.",
        "target_users": ["College students"],
        "proposed_solution": "A lightweight tracker for daily expenses.",
        "mvp_features": [
            {"name": "Add expenses", "description": "Record an amount and date.", "priority": "high"},
            {"name": "Categorize spending", "description": "Assign a category.", "priority": "medium"},
            {"name": "View a monthly total", "description": "Sum expenses by month.", "priority": "low"},
        ],
        "tech_stack": {"frontend": "React", "backend": "FastAPI", "database": "None", "ai": "None"},
    }


def model_reply(content, finish_reason="stop"):
    choice = SimpleNamespace(message=SimpleNamespace(content=content), finish_reason=finish_reason)
    return SimpleNamespace(choices=[choice])


def assert_error(response, status, code):
    assert response.status_code == status
    assert response.json()["detail"]["code"] == code
    assert isinstance(response.json()["detail"]["message"], str)
    assert "sensitive upstream details" not in response.text


@pytest.mark.parametrize("idea", ["", " \n\t "])
def test_empty_idea(api, idea):
    client, completion, _ = api
    assert_error(client.post("/api/generate", json={"idea": idea}), 400, "EMPTY_INPUT")
    completion.assert_not_awaited()


@pytest.mark.parametrize("body", [{}, {"idea": 5}, {"idea": "x" * 2001}])
def test_invalid_request_schema(api, body):
    client, completion, _ = api
    assert_error(client.post("/api/generate", json=body), 422, "INVALID_REQUEST")
    completion.assert_not_awaited()


def test_generate(api, blueprint):
    client, completion, constructor = api
    completion.return_value = model_reply(json.dumps(blueprint))
    response = client.post("/api/generate", json=IDEA, headers={"Origin": get_frontend_origin()})
    assert response.status_code == 200
    assert response.json() == blueprint
    assert response.headers["access-control-allow-origin"] == get_frontend_origin()
    call = completion.await_args.kwargs
    assert call["response_format"] == {"type": "json_object"}
    assert call["model"] == "openai/gpt-oss-20b"
    assert call["messages"][0]["role"] == "system"
    assert "JSON schema:" in call["messages"][0]["content"]
    assert json.loads(call["messages"][1]["content"]) == IDEA
    assert constructor.call_args.kwargs["timeout"] == 30
    assert constructor.call_args.kwargs["max_retries"] == 0


@pytest.mark.parametrize("content,finish_reason", [("{broken", "stop"), ("{}", "length"), (None, "stop")])
def test_invalid_ai_json(api, content, finish_reason):
    client, completion, _ = api
    completion.return_value = model_reply(content, finish_reason)
    assert_error(client.post("/api/generate", json=IDEA), 502, "AI_INVALID_RESPONSE")


@pytest.mark.parametrize("field,value", [
    ("mvp_features", []),
    ("target_users", ["   "]),
    ("tech_stack", {}),
    ("problem_statement", " "),
    ("mvp_features", [{"name": "Test", "description": "Test", "priority": "critical"}] * 3),
])
def test_ai_schema_failure(api, blueprint, field, value):
    client, completion, _ = api
    completion.return_value = model_reply(json.dumps({**blueprint, field: value}))
    assert_error(client.post("/api/generate", json=IDEA), 502, "AI_INVALID_RESPONSE")


@pytest.mark.parametrize("exception,status,code", [
    (APITimeoutError(request=GROQ_REQUEST), 504, "AI_TIMEOUT"),
    (APIConnectionError(message="sensitive upstream details", request=GROQ_REQUEST), 503, "AI_CONNECTION"),
    (RateLimitError("sensitive upstream details", response=httpx.Response(429, request=GROQ_REQUEST), body=None), 429, "AI_RATE_LIMIT"),
    (AuthenticationError("sensitive upstream details", response=httpx.Response(401, request=GROQ_REQUEST), body=None), 503, "AI_UNAVAILABLE"),
    (APIStatusError("sensitive upstream details", response=httpx.Response(500, request=GROQ_REQUEST), body=None), 503, "AI_UNAVAILABLE"),
    (APIStatusError("sensitive upstream details", response=httpx.Response(400, request=GROQ_REQUEST), body={"code": "json_validate_failed"}), 502, "AI_INVALID_RESPONSE"),
    (RuntimeError("sensitive upstream details"), 500, "INTERNAL_ERROR"),
])
def test_upstream_failures(api, exception, status, code):
    client, completion, _ = api
    completion.side_effect = exception
    response = client.post("/api/generate", json=IDEA, headers={"Origin": get_frontend_origin()})
    assert_error(response, status, code)
    assert response.headers["access-control-allow-origin"] == get_frontend_origin()
    assert completion.await_count == 1


def test_refinement_preserves_input_context_and_validates_output(api, blueprint):
    client, completion, _ = api
    payload = {"blueprint": blueprint, "instruction": "Simplify it for a beginner."}
    refined = {**blueprint, "proposed_solution": "A single expense entry form and monthly total."}
    completion.side_effect = [model_reply(json.dumps(refined)), model_reply('{"mvp_features": []}')]
    response = client.post("/api/refine", json=payload)
    assert response.status_code == 200
    assert response.json() == refined
    assert json.loads(completion.await_args.kwargs["messages"][1]["content"]) == payload
    assert_error(client.post("/api/refine", json=payload), 502, "AI_INVALID_RESPONSE")


def test_refinement_checks_blueprint_and_instruction(api, blueprint):
    client, completion, _ = api
    assert_error(client.post("/api/refine", json={"blueprint": blueprint, "instruction": "   "}), 400, "EMPTY_INPUT")
    assert_error(client.post("/api/refine", json={"blueprint": {}, "instruction": "Simplify"}), 422, "INVALID_REQUEST")
    completion.assert_not_awaited()


def test_health_without_key(api, monkeypatch):
    client, completion, constructor = api
    monkeypatch.delenv("GROQ_API_KEY")
    assert client.get("/health").json() == {"status": "ok"}
    assert_error(client.post("/api/generate", json=IDEA), 503, "AI_NOT_CONFIGURED")
    constructor.assert_not_called()
    completion.assert_not_awaited()
