// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Playbook {
  id: string;
  title: string;
  description: string | null;
}

export interface Classification {
  category:
    | "nda"
    | "vendor-agreement"
    | "employment"
    | "ip-licensing"
    | "corporate"
    | "regulatory";
  risk: "high" | "medium" | "low";
  route:
    | "auto-handled"
    | "junior-counsel"
    | "senior-counsel"
    | "routed-out";
  rationale: string;
  suggestedReply: string;
  playbookId: string;
  playbookRationale: string;
}

export interface CheckResult {
  checkId: string;
  checkTitle: string;
  evaluationResult: "Pass" | "Flag" | "Fallback" | "Error";
  analysis?: string;
  revisions?: Array<{
    paragraphId: string;
    revisedText: string;
    revisionTitle: string;
  }>;
}

export interface PlaybookRunResult {
  playbookTitle: string;
  totalChecks: number;
  results: CheckResult[];
  summary: {
    flags: number;
    fallbacks: number;
    passes: number;
    errors: number;
  };
}

interface FileResponse {
  id: string;
  name: string;
  status: "pending" | "processing" | "ready" | "failed";
}

interface JobResponse<T> {
  job_id: string;
  kind: string;
  status: "pending" | "running" | "succeeded" | "failed" | "canceled";
  result: T | null;
  error: { code: string; message: string } | null;
  created_at: string;
  completed_at: string | null;
}

interface ChatResult {
  result: string;
  chat_id: string;
}

// ---------------------------------------------------------------------------
// API client
// ---------------------------------------------------------------------------

const API_BASE = "/api/external/v1";

async function apiRequest(
  apiKey: string,
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: apiKey,
      ...options.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      (body as { error?: string }).error ??
        `API error ${res.status}: ${res.statusText}`,
    );
  }
  return res;
}

export async function validateApiKey(apiKey: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/folders?limit=1`, {
      headers: { Authorization: apiKey },
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Playbooks
// ---------------------------------------------------------------------------

export async function listPlaybooks(
  apiKey: string,
): Promise<Playbook[]> {
  const res = await apiRequest(apiKey, "/playbooks?limit=500");
  const data: {
    playbooks: Array<{
      id: string;
      title: string;
      description: string | null;
      status: string;
    }>;
  } = await res.json();
  return data.playbooks
    .filter((p) => p.status === "completed")
    .map((p) => ({ id: p.id, title: p.title, description: p.description }));
}

// ---------------------------------------------------------------------------
// File upload
// ---------------------------------------------------------------------------

export async function uploadFile(
  apiKey: string,
  file: File,
): Promise<FileResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/files`, {
    method: "POST",
    headers: { Authorization: apiKey },
    body: form,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      (body as { error?: string }).error ??
        `Upload failed: ${res.status} ${res.statusText}`,
    );
  }
  const uploaded: FileResponse = await res.json();
  return waitForFile(apiKey, uploaded.id);
}

async function waitForFile(
  apiKey: string,
  fileId: string,
): Promise<FileResponse> {
  for (let i = 0; i < 60; i++) {
    const res = await apiRequest(apiKey, `/files/${fileId}`);
    const file: FileResponse = await res.json();
    if (file.status === "ready") return file;
    if (file.status === "failed") throw new Error("File processing failed");
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("Timed out waiting for file processing");
}

// ---------------------------------------------------------------------------
// Step 1: Classify the request and pick a playbook
// ---------------------------------------------------------------------------

function buildClassifyPrompt(playbooks: Playbook[]): string {
  const playbookList = playbooks
    .map((p) => `  - ID: "${p.id}" | Title: "${p.title}"`)
    .join("\n");

  return `You are a legal intake triage system. Classify this incoming legal request, then select the most relevant playbook to run against the attached document.

Return a JSON object with exactly these fields:
- "category": one of "nda", "vendor-agreement", "employment", "ip-licensing", "corporate", "regulatory"
- "risk": "high", "medium", or "low"
- "route": one of "auto-handled" (routine, low-risk items), "junior-counsel" (standard matters), "senior-counsel" (high-risk or high-value), "routed-out" (not a legal matter, forward elsewhere)
- "rationale": one sentence explaining your classification and routing decision
- "suggestedReply": a brief, professional reply to the requester acknowledging receipt and outlining next steps
- "playbookId": the ID of the most relevant playbook from the list below, or "" if none match
- "playbookRationale": one sentence explaining why this playbook was selected

Available playbooks:
${playbookList}

Return ONLY the JSON object, no other text.`;
}

export async function classifyRequest(
  apiKey: string,
  requestText: string,
  playbooks: Playbook[],
): Promise<Classification> {
  const prompt = buildClassifyPrompt(playbooks);
  const res = await apiRequest(apiKey, "/chat/completions?wait=0", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `${prompt}\n\nRequest:\n${requestText}`,
    }),
  });
  const job: JobResponse<ChatResult> = await res.json();
  if (job.status === "failed") {
    throw new Error(job.error?.message ?? "Classification failed");
  }
  return waitForClassification(apiKey, job.job_id);
}

async function waitForClassification(
  apiKey: string,
  jobId: string,
): Promise<Classification> {
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const res = await apiRequest(apiKey, `/jobs/${jobId}`);
    const job: JobResponse<ChatResult> = await res.json();
    if (job.status === "succeeded" && job.result) {
      return parseClassification(job.result.result);
    }
    if (job.status === "failed") {
      throw new Error(job.error?.message ?? "Classification failed");
    }
  }
  throw new Error("Timed out waiting for classification");
}

function parseClassification(text: string): Classification {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("Could not parse classification response");
  return JSON.parse(jsonMatch[0]);
}

// ---------------------------------------------------------------------------
// Step 2: Run the selected playbook
// ---------------------------------------------------------------------------

export async function runPlaybook(
  apiKey: string,
  playbookId: string,
  fileIds: string[],
): Promise<PlaybookRunResult> {
  const res = await apiRequest(apiKey, `/playbooks/${playbookId}/run?wait=0`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_ids: fileIds }),
  });
  const job: JobResponse<PlaybookRunResult> = await res.json();
  if (job.status === "failed") {
    throw new Error(job.error?.message ?? "Playbook run failed");
  }
  if (job.status === "succeeded" && job.result) {
    return job.result;
  }
  return waitForPlaybook(apiKey, job.job_id);
}

async function waitForPlaybook(
  apiKey: string,
  jobId: string,
): Promise<PlaybookRunResult> {
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const res = await apiRequest(apiKey, `/jobs/${jobId}`);
    const job: JobResponse<PlaybookRunResult> = await res.json();
    if (job.status === "succeeded" && job.result) {
      return job.result;
    }
    if (job.status === "failed") {
      throw new Error(job.error?.message ?? "Playbook run failed");
    }
  }
  throw new Error("Timed out waiting for playbook run");
}
