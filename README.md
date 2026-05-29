# Triage & Route

Classify incoming legal requests, pick the right playbook from your GC AI account, and run a full review against the attached document. Powered by the [GC AI API](https://docs.gc.ai/api-reference/introduction).

<img width="1600" height="2400" alt="image" src="https://github.com/user-attachments/assets/6b585aec-e0bb-4694-a4e8-a56c70b86a4a" />


## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173), paste your GC AI API key, describe a legal request, attach a contract, and click **Triage Request**.

## How it works

1. **Classify** the request via `POST /chat/completions` with your playbook list in the prompt. The model returns a category, risk level, routing lane, and the best-matching playbook ID.
2. **Upload** the attached document via `POST /files`, poll until ready.
3. **Run the playbook** via `POST /playbooks/{id}/run`. The API returns every check with a pass, flag, or fallback result plus analysis and suggested revisions.

All API calls go from the browser through a Vite dev proxy to `app.gc.ai/api/external/v1`. The API key lives in your browser's localStorage.

## Prerequisites

- A GC AI API key
- At least one completed playbook in your GC AI account

## Get an API key

1. An org admin opens **Settings > API** and enables **Allow team to create personal API keys**
2. Open **Settings > API > Personal API Keys** and click **+ Create API Key**
3. Copy the key (it's only shown once)

[Full API docs](https://docs.gc.ai/api-reference/introduction)

## Tutorial

Follow the step-by-step tutorial: [Triage & Route](https://docs.gc.ai/api-reference/examples/triage-and-route)
