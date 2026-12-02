# Mini Idea Structurer

Mini Idea Structurer turns a rough product idea into a concise MVP blueprint. It identifies the problem and target users, proposes a solution, and recommends three to five core features and a technology stack. You can refine a blueprint in place, view or copy its JSON, and reopen previous ideas from the history sidebar.

## Stack and architecture

React, TypeScript, Vite, Tailwind CSS, and Lucide React power the single-page frontend. FastAPI validates requests with Pydantic and calls Groq through its official Python SDK. Groq JSON Object Mode returns a JSON object, which the backend validates against the same schema for generation and refinement. The frontend saves each idea and its latest blueprint in browser storage.

```mermaid
flowchart LR
    UI["React · Vercel"] -->|"Idea or blueprint + instruction"| API["FastAPI · Render"]
    API -->|"System prompt + JSON Object Mode"| Groq["Groq"]
    Groq -->|"Model output"| API
    API -->|"Pydantic-validated JSON or safe error"| UI
```

```text
.
├── backend/
│   ├── app/
│   │   ├── main.py                 FastAPI routes, CORS, and error responses
│   │   ├── config.py               Environment settings
│   │   ├── errors.py               Shared application error type
│   │   ├── schemas.py              Request and blueprint models
│   │   ├── prompts/                Generation and refinement prompts
│   │   └── services/               Groq SDK integration
│   ├── tests/test_api.py           API tests with mocked Groq completions
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.tsx                 Conversation, result actions, and request states
│   │   ├── Blueprint.tsx           Five result sections
│   │   ├── IdeaHistory.tsx         Previous ideas list
│   │   ├── historyStorage.ts       Browser storage for ideas and blueprints
│   │   ├── api.ts                  HTTP client and safe user-facing errors
│   │   ├── types.ts                Frontend request and response types
│   │   └── styles.css              Tailwind and responsive styles
│   ├── package.json
│   ├── package-lock.json
│   └── .env.example
└── README.md
```

## Local setup

Use Python 3.11 or newer and Node.js 22.12+ within the Node 22 release line.

### Backend

Create a GroqCloud key from the [Groq API Keys dashboard](https://console.groq.com/keys).

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

Set `GROQ_API_KEY` to your key and `GROQ_MODEL` to an available JSON Object Mode model such as `openai/gpt-oss-20b`. Set `FRONTEND_ORIGIN=http://localhost:5173`. Then start FastAPI.

```bash
python -m uvicorn app.main:app --reload --port 8000
```

The health check is at <http://localhost:8000/health>. FastAPI’s interactive API documentation is at <http://localhost:8000/docs>.

### Frontend

Open a second terminal from the project root.

```bash
cd frontend
cp .env.example .env
npm ci
npm run dev
```

Visit <http://localhost:5173>. Use the same hostname in the browser and in `FRONTEND_ORIGIN`.

### Environment variables

| Variable | Location | Value |
| --- | --- | --- |
| `GROQ_API_KEY` | Backend | GroqCloud API key. Required for both AI endpoints. |
| `GROQ_MODEL` | Backend | Model ID with JSON Object Mode support in your Groq project. Required for both AI endpoints. |
| `FRONTEND_ORIGIN` | Backend | Exact frontend origin, including scheme and port if needed. Defaults to `http://localhost:5173` when unset. |
| `REQUEST_TIMEOUT` | Backend | Total Groq request timeout in seconds. Defaults to `30` and accepts values above 0 through 120. |
| `VITE_API_BASE_URL` | Frontend | Public FastAPI URL. The local example uses `http://localhost:8000`. Vite reads it at build time for production. |

Keep the key in the backend environment. All variables prefixed with `VITE_` are public. Restart FastAPI after editing its environment and restart or rebuild Vite after changing its API URL. See the [Groq model card](https://console.groq.com/docs/model/openai/gpt-oss-20b) and [JSON Object Mode documentation](https://console.groq.com/docs/structured-outputs#json-object-mode).

## API

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /health` | None | `{"status":"ok"}`. Checks FastAPI availability. |
| `POST /api/generate` | `{"idea":"Expense tracker for college students"}` | Validated blueprint |
| `POST /api/refine` | `{"blueprint": <previous blueprint>, "instruction": "Make this simpler for a beginner."}` | Validated blueprint with the requested edits |

Ideas have a 2,000-character limit and refinement instructions have a 1,000-character limit. Both AI endpoints return a `200` response of this form.

```json
{
  "problem_statement": "College students need an easy way to track everyday spending.",
  "target_users": ["College students on a budget"],
  "proposed_solution": "A lightweight tracker for entering and reviewing expenses.",
  "mvp_features": [
    {"name": "Log expenses", "description": "Record the amount and date.", "priority": "high"},
    {"name": "Assign categories", "description": "Group expenses by category.", "priority": "medium"},
    {"name": "See monthly totals", "description": "Review spending for the selected month.", "priority": "low"}
  ],
  "tech_stack": {"frontend": "React", "backend": "FastAPI", "database": "SQLite", "ai": "None"}
}
```

The suggested stack describes the proposed product. Error responses use a consistent envelope.

```json
{
  "detail": {
    "code": "AI_TIMEOUT",
    "message": "The AI is taking longer than expected. Please try again."
  }
}
```

| Status | Meaning |
| --- | --- |
| `400` | Empty or whitespace-only idea or refinement instruction |
| `422` | Request body fails schema validation |
| `429` | Groq rate limit |
| `502` | Invalid JSON, incomplete output, or blueprint schema failure |
| `503` | Missing configuration, provider authentication or availability issue, or connection failure |
| `504` | Groq request timed out |
| `500` | Unexpected server error |

## Verification

Run backend tests from `backend/` with the virtual environment active. The tests mock the SDK and run without a Groq key.

```bash
python -m pip install -r requirements-dev.txt
python -m pytest
```

Run the TypeScript checks and production bundle from `frontend/` with its environment configured.

```bash
npm ci
npm run build
```

For a live Groq check, start both services with your credentials, generate an example, and refine the result with an instruction such as “Make this simpler for a beginner.” Compare **View Raw JSON** and **Copy JSON** with the successful API response.

## Deploy to Render and Vercel

1. Push the project to a Git repository accessible by Render and Vercel.
2. In Render, create a **Python Web Service** with the following settings. Add `GROQ_API_KEY`, `GROQ_MODEL`, and `REQUEST_TIMEOUT=30` under **Environment**. [Render FastAPI deployment guide](https://render.com/docs/deploy-fastapi)
   
   | Render setting | Value |
   | --- | --- |
   | Root directory | `backend` |
   | Build command | `python -m pip install -r requirements.txt` |
   | Start command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
   | Health check path | `/health` |
   
3. Import the same repository into Vercel. Set `VITE_API_BASE_URL` to the HTTPS URL Render assigned to the service, then deploy. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
   
   | Vercel setting | Value |
   | --- | --- |
   | Root directory | `frontend` |
   | Framework preset | Vite |
   | Node.js version | 22.x |
   | Build command | `npm run build` |
   | Output directory | `dist` |
   
4. Set `FRONTEND_ORIGIN` on Render to the stable HTTPS URL assigned by Vercel, including the scheme. Redeploy the backend. Open the production frontend to verify generation and refinement. CORS is configured for that single origin, so distinct Vercel preview URLs require their own backend origin configuration.

## Known limitations

- Previous ideas are available in the same browser and site address. Clearing site data removes the list.
- Groq controls model availability and rate limits. JSON Object Mode and schema validation check structure, while relevance and the quality of refinements depend on the model.
- A public deployment uses the configured Groq account’s quota for all callers.
