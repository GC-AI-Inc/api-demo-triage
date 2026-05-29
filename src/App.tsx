import { useCallback, useEffect, useState } from "react";
import {
  validateApiKey,
  listPlaybooks,
  uploadFile,
  classifyRequest,
  runPlaybook,
} from "./api";
import type {
  Playbook,
  Classification,
  CheckResult,
  PlaybookRunResult,
} from "./api";

// ---------------------------------------------------------------------------
// RequestForm
// ---------------------------------------------------------------------------

function RequestForm({
  onSubmit,
  disabled,
}: {
  onSubmit: (requestText: string, file?: File) => void;
  disabled: boolean;
}) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onSubmit(text.trim(), file ?? undefined);
  }

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) setFile(dropped);
  }, []);

  return (
    <form onSubmit={handleSubmit} className="flex w-full flex-col gap-4">
      <div>
        <label
          htmlFor="request-text"
          className="mb-1.5 block text-sm font-medium text-ink"
        >
          Describe your request
        </label>
        <textarea
          id="request-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='e.g. "We need to sign an NDA with Acme Corp before sharing our product roadmap. They sent over their template, attached."'
          rows={4}
          disabled={disabled}
          className="w-full resize-none rounded-lg border border-border bg-card px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none disabled:opacity-50"
        />
      </div>

      <div>
        <label className="mb-1.5 block text-sm font-medium text-ink">
          Attach a document{" "}
          <span className="font-normal text-ink-muted">(optional)</span>
        </label>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => {
            if (!disabled) document.getElementById("file-input")?.click();
          }}
          className={`flex w-full cursor-pointer items-center justify-center rounded-lg border-2 border-dashed p-6 transition-colors ${dragOver
              ? "border-accent bg-accent/5"
              : "border-border hover:border-ink-muted"
            } ${disabled ? "pointer-events-none opacity-50" : ""}`}
        >
          {file ? (
            <div className="flex items-center gap-2 text-sm text-ink-secondary">
              <svg
                className="size-4 text-success"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12l2 2 4-4"
                />
              </svg>
              <span>{file.name}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFile(null);
                }}
                className="ml-1 text-ink-muted hover:text-error"
              >
                &times;
              </button>
            </div>
          ) : (
            <p className="text-sm text-ink-muted">
              Drop a file here, or{" "}
              <span className="font-medium text-accent">browse</span>
            </p>
          )}
        </div>
        <input
          id="file-input"
          type="file"
          accept=".pdf,.docx,.doc,.txt"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setFile(f);
          }}
          className="hidden"
        />
      </div>

      <button
        type="submit"
        disabled={disabled || !text.trim()}
        className="self-start rounded-lg bg-accent px-5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-accent/90 disabled:opacity-50"
      >
        Triage Request
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// RequestSummary
// ---------------------------------------------------------------------------

interface RequestContext {
  requestText: string;
  fileName?: string;
}

function RequestSummary({
  request,
  onReset,
}: {
  request: RequestContext;
  onReset: () => void;
}) {
  return (
    <div className="w-full rounded-lg border border-border-light bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-relaxed text-ink-secondary">
            {request.requestText}
          </p>
          {request.fileName && (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-ink-muted">
              <svg
                className="size-3.5 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m18.375 12.739-7.693 7.693a4.5 4.5 0 0 1-6.364-6.364l10.94-10.94A3 3 0 1 1 19.5 7.372L8.552 18.32m.009-.01-.01.01m5.699-9.941-7.81 7.81a1.5 1.5 0 0 0 2.112 2.13"
                />
              </svg>
              <span>{request.fileName}</span>
            </div>
          )}
        </div>
        <button
          onClick={onReset}
          className="shrink-0 text-xs text-ink-muted hover:text-accent"
        >
          New request
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ClassificationPanel
// ---------------------------------------------------------------------------

const riskStyles = {
  high: { badge: "bg-risk-high-bg text-risk-high", label: "High Risk" },
  medium: {
    badge: "bg-risk-medium-bg text-risk-medium",
    label: "Medium Risk",
  },
  low: { badge: "bg-risk-low-bg text-risk-low", label: "Low Risk" },
};

const routeStyles: Record<
  Classification["route"],
  { badge: string; label: string }
> = {
  "auto-handled": {
    badge: "bg-route-auto-bg text-route-auto",
    label: "Auto-Handled",
  },
  "junior-counsel": {
    badge: "bg-route-junior-bg text-route-junior",
    label: "Junior Counsel",
  },
  "senior-counsel": {
    badge: "bg-route-senior-bg text-route-senior",
    label: "Senior Counsel",
  },
  "routed-out": {
    badge: "bg-route-out-bg text-route-out",
    label: "Routed Out",
  },
};

const categoryLabels: Record<Classification["category"], string> = {
  nda: "NDA",
  "vendor-agreement": "Vendor Agreement",
  employment: "Employment",
  "ip-licensing": "IP & Licensing",
  corporate: "Corporate",
  regulatory: "Regulatory",
};

function ClassificationPanel({
  classification,
  selectedPlaybook,
}: {
  classification: Classification;
  selectedPlaybook?: Playbook;
}) {
  const risk = riskStyles[classification.risk];
  const route = routeStyles[classification.route];

  return (
    <>
      <div className="flex items-center justify-between border-b border-border-light px-5 py-3">
        <h2 className="text-sm font-semibold text-ink">Classification</h2>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded bg-surface px-2 py-0.5 text-xs font-semibold text-ink">
            {categoryLabels[classification.category]}
          </span>
          <span
            className={`rounded px-2 py-0.5 text-xs font-medium ${risk.badge}`}
          >
            {risk.label}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        <div className="mb-4 flex items-center gap-2">
          <span
            className={`rounded px-2 py-0.5 text-xs font-medium ${route.badge}`}
          >
            &rarr; {route.label}
          </span>
        </div>

        <p className="text-sm leading-relaxed text-ink-secondary">
          {classification.rationale}
        </p>

        {selectedPlaybook && (
          <div className="mt-4 rounded-lg border border-accent/20 bg-accent/5 p-3">
            <p className="mb-1 text-xs font-medium text-accent">
              Selected playbook
            </p>
            <p className="text-sm font-medium text-ink">
              {selectedPlaybook.title}
            </p>
            {classification.playbookRationale && (
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {classification.playbookRationale}
              </p>
            )}
          </div>
        )}

        <div className="mt-4 rounded-lg bg-surface p-3">
          <p className="mb-1 text-xs font-medium text-ink-muted">
            Suggested reply
          </p>
          <p className="text-sm leading-relaxed text-ink-secondary">
            {classification.suggestedReply}
          </p>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// PlaybookPanel
// ---------------------------------------------------------------------------

function cleanText(text: string): string {
  return text
    .replace(/<cite[^>]*\/>/g, "")
    .replace(/\*\*/g, "")
    .trim();
}

function CheckCard({ check }: { check: CheckResult }) {
  const [expanded, setExpanded] = useState(false);
  const passed = check.evaluationResult === "Pass";
  const flagged =
    check.evaluationResult === "Flag" ||
    check.evaluationResult === "Fallback";
  const hasDetails =
    (check.analysis && check.analysis.trim().length > 0) ||
    (check.revisions && check.revisions.length > 0);

  return (
    <div
      className={`rounded-lg border border-border-light border-l-[3px] bg-surface ${passed
          ? "border-l-check-pass"
          : flagged
            ? "border-l-check-flagged"
            : "border-l-border"
        }`}
    >
      <button
        type="button"
        onClick={() => hasDetails && setExpanded(!expanded)}
        className={`flex w-full items-center gap-2 px-4 py-3 text-left ${hasDetails ? "cursor-pointer" : "cursor-default"}`}
      >
        {passed ? (
          <svg
            className="size-4 shrink-0 text-check-pass"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M5 13l4 4L19 7"
            />
          </svg>
        ) : flagged ? (
          <svg
            className="size-4 shrink-0 text-check-flagged"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
            />
          </svg>
        ) : (
          <svg
            className="size-4 shrink-0 text-ink-muted"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
            />
          </svg>
        )}
        <span className="flex-1 text-sm font-medium text-ink">
          {check.checkTitle}
        </span>
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${passed
              ? "bg-check-pass-bg text-check-pass"
              : flagged
                ? "bg-check-flagged-bg text-check-flagged"
                : "bg-card text-ink-muted"
            }`}
        >
          {check.evaluationResult}
        </span>
        {hasDetails && (
          <svg
            className={`size-4 shrink-0 text-ink-muted transition-transform ${expanded ? "rotate-180" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m19.5 8.25-7.5 7.5-7.5-7.5"
            />
          </svg>
        )}
      </button>

      {expanded && (
        <div className="border-t border-border-light px-4 pb-4 pt-3">
          {check.analysis && (
            <p className="pl-6 text-[13px] leading-relaxed text-ink-secondary">
              {cleanText(check.analysis)}
            </p>
          )}

          {check.revisions?.map((rev, i) => (
            <p
              key={i}
              className="mt-2 pl-6 text-[13px] leading-relaxed text-check-flagged"
            >
              &rarr; {rev.revisionTitle}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function PlaybookPanel({ result }: { result: PlaybookRunResult }) {
  return (
    <>
      <div className="flex items-center justify-between border-b border-border-light px-5 py-3">
        <h2 className="text-sm font-semibold text-ink">
          {result.playbookTitle}
        </h2>
        <div className="flex gap-2 text-xs">
          {result.summary.flags > 0 && (
            <span className="rounded bg-check-flagged-bg px-1.5 py-0.5 font-medium text-check-flagged">
              {result.summary.flags} Flagged
            </span>
          )}
          {result.summary.passes > 0 && (
            <span className="rounded bg-check-pass-bg px-1.5 py-0.5 font-medium text-check-pass">
              {result.summary.passes} Pass
            </span>
          )}
          {result.summary.fallbacks > 0 && (
            <span className="rounded bg-risk-medium-bg px-1.5 py-0.5 font-medium text-risk-medium">
              {result.summary.fallbacks} Fallback
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-5">
        {result.results.map((check) => (
          <CheckCard key={check.checkId} check={check} />
        ))}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

type Status =
  | { step: "idle" }
  | { step: "classifying"; request: RequestContext }
  | {
    step: "uploading";
    request: RequestContext;
    classification: Classification;
    file: File;
  }
  | {
    step: "reviewing";
    request: RequestContext;
    classification: Classification;
  }
  | {
    step: "done";
    request: RequestContext;
    classification: Classification;
    playbookResult?: PlaybookRunResult;
  }
  | { step: "error"; message: string };

function App() {
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem("gcai_api_key") ?? "",
  );
  const [keyValid, setKeyValid] = useState<boolean | null>(null);
  const [keyChecking, setKeyChecking] = useState(false);
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [status, setStatus] = useState<Status>({ step: "idle" });

  const checkKey = useCallback(async (key: string) => {
    if (!key.trim()) {
      setKeyValid(null);
      return;
    }
    setKeyChecking(true);
    const valid = await validateApiKey(key.trim());
    setKeyValid(valid);
    setKeyChecking(false);
    if (valid) {
      localStorage.setItem("gcai_api_key", key.trim());
      listPlaybooks(key.trim()).then(setPlaybooks).catch(() => { });
    }
  }, []);

  useEffect(() => {
    if (apiKey) checkKey(apiKey);
  }, []);

  function handleKeyChange(e: React.ChangeEvent<HTMLInputElement>) {
    setApiKey(e.target.value);
    setKeyValid(null);
  }

  const selectedPlaybook =
    status.step !== "idle" && status.step !== "error" && status.step !== "classifying"
      ? playbooks.find(
        (p) =>
          p.id ===
          (status as { classification: Classification }).classification
            .playbookId,
      )
      : undefined;

  async function handleSubmit(requestText: string, file?: File) {
    const key = apiKey.trim();
    const request: RequestContext = {
      requestText,
      fileName: file?.name,
    };
    try {
      setStatus({ step: "classifying", request });
      const classification = await classifyRequest(key, requestText, playbooks);

      if (!file || !classification.playbookId) {
        setStatus({ step: "done", request, classification });
        return;
      }

      setStatus({ step: "uploading", request, classification, file });
      const uploaded = await uploadFile(key, file);

      setStatus({ step: "reviewing", request, classification });
      const playbookResult = await runPlaybook(key, classification.playbookId, [
        uploaded.id,
      ]);

      setStatus({ step: "done", request, classification, playbookResult });
    } catch (err) {
      setStatus({
        step: "error",
        message: err instanceof Error ? err.message : "Something went wrong",
      });
    }
  }

  function reset() {
    setStatus({ step: "idle" });
  }

  const hasClassification =
    status.step === "uploading" ||
    status.step === "reviewing" ||
    status.step === "done";

  const hasRequest = status.step !== "idle" && status.step !== "error";

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="border-b border-border bg-card px-6 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <h1 className="shrink-0 text-base font-semibold text-ink">
            Triage &amp; Route
          </h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              checkKey(apiKey);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <input
                type="password"
                value={apiKey}
                onChange={handleKeyChange}
                onBlur={() => checkKey(apiKey)}
                placeholder="Paste your GC AI API key"
                className="w-56 rounded border border-border bg-surface px-3 py-1.5 pr-8 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
              />
              <span className="absolute top-1/2 right-2.5 -translate-y-1/2">
                {keyChecking && (
                  <span className="block size-3 animate-spin rounded-full border border-border border-t-accent" />
                )}
                {!keyChecking && keyValid === true && (
                  <span className="text-xs text-success">&#10003;</span>
                )}
                {!keyChecking && keyValid === false && (
                  <span className="text-xs text-error">&#10007;</span>
                )}
              </span>
            </div>
            <a
              href="https://app.gc.ai/settings/api"
              target="_blank"
              rel="noopener noreferrer"
              className="whitespace-nowrap text-xs text-ink-muted hover:text-accent"
            >
              Get a key
            </a>
          </form>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-6">
        {keyValid === false && (
          <div className="mb-4 rounded border border-error/20 bg-error-bg px-4 py-2 text-sm text-error">
            Invalid API key. Check your key in{" "}
            <a
              href="https://app.gc.ai/settings/api"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              Settings &rarr; API
            </a>
          </div>
        )}

        {!keyValid && !keyChecking && status.step === "idle" && (
          <div className="flex flex-1 flex-col items-center justify-center">
            <div className="rounded-lg border border-dashed border-border p-16 text-center">
              <p className="text-sm text-ink-secondary">
                Enter your GC AI API key above to get started
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Classify legal requests and route them to the right playbook
              </p>
            </div>
          </div>
        )}

        {keyValid === true && status.step === "idle" && (
          <div className="mx-auto w-full max-w-2xl pt-4">
            <RequestForm onSubmit={handleSubmit} disabled={false} />
          </div>
        )}

        {hasRequest && (
          <>
            <RequestSummary
              request={(status as { request: RequestContext }).request}
              onReset={reset}
            />

            <div className="mt-4 grid min-h-0 flex-1 grid-cols-[2fr_3fr] gap-6 pb-4">
              <div className="flex flex-col overflow-hidden rounded-lg border border-border-light bg-card shadow-sm">
                {status.step === "classifying" && (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3">
                    <div className="size-8 animate-spin rounded-full border-2 border-border border-t-accent" />
                    <p className="text-sm text-ink-secondary">
                      Classifying request...
                    </p>
                  </div>
                )}

                {hasClassification && (
                  <ClassificationPanel
                    classification={
                      (status as { classification: Classification })
                        .classification
                    }
                    selectedPlaybook={selectedPlaybook}
                  />
                )}
              </div>

              <div className="flex flex-col overflow-hidden rounded-lg border border-border-light bg-card shadow-sm">
                {status.step === "classifying" && (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-ink-muted">
                    Waiting for classification...
                  </div>
                )}

                {(status.step === "uploading" ||
                  status.step === "reviewing") && (
                    <>
                      <div className="border-b border-border-light px-5 py-3">
                        <h2 className="text-sm font-semibold text-ink">
                          {selectedPlaybook?.title ?? "Playbook Review"}
                        </h2>
                      </div>
                      <div className="flex flex-1 flex-col items-center justify-center gap-3">
                        <div className="size-8 animate-spin rounded-full border-2 border-border border-t-accent" />
                        <p className="text-sm text-ink-secondary">
                          {status.step === "uploading"
                            ? "Uploading document..."
                            : "Running playbook, this may take a few minutes..."}
                        </p>
                      </div>
                    </>
                  )}

                {status.step === "done" && status.playbookResult && (
                  <PlaybookPanel result={status.playbookResult} />
                )}

                {status.step === "done" && !status.playbookResult && (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 p-5 text-center">
                    <p className="text-sm text-ink-muted">
                      {(status as { classification: Classification })
                        .classification.playbookId
                        ? "No document attached, so no playbook was run."
                        : "No matching playbook found for this request type."}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {status.step === "error" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <div className="rounded border border-error/20 bg-error-bg px-4 py-3 text-sm text-error">
              {(status as { message: string }).message}
            </div>
            <button
              onClick={reset}
              className="text-sm text-accent hover:underline"
            >
              Try again
            </button>
          </div>
        )}
      </main>

      <footer className="border-t border-border px-6 py-3 text-center text-xs text-ink-muted">
        Powered by the{" "}
        <a
          href="https://docs.gc.ai/api-reference/introduction"
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent hover:underline"
        >
          GC AI API
        </a>
      </footer>
    </div>
  );
}

export default App;
