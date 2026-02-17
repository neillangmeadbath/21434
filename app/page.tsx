"use client";

import { FormEvent, useMemo, useState } from "react";

import { ISO21434_CHECKLIST } from "@/lib/iso21434";

type AnalysisResponse = {
  summary: {
    checklistCompleted: number;
    checklistTotal: number;
    checklistCompletionPercent: number;
    artifactsPresent: number;
    artifactsTotal: number;
    totalGaps: number;
  };
  intake: {
    sources: string[];
    warnings: string[];
    discoveredFileCount: number;
  };
  artifactScan: Array<{
    id: string;
    title: string;
    present: boolean;
    guidance: string;
  }>;
  gaps: {
    checklist: Array<{
      type: string;
      id: string;
      title: string;
      domain: string;
      recommendation: string;
    }>;
    artifacts: Array<{
      type: string;
      id: string;
      title: string;
      recommendation: string;
    }>;
  };
  error?: string;
};

type SbomResponse = {
  summary: {
    repository: string;
    manifestFilesScanned: number;
    componentsDetected: number;
  };
  manifests: string[];
  sbom: {
    cyclonedx: Record<string, unknown>;
    spdx: Record<string, unknown>;
  };
  error?: string;
};

type ChatResponse = {
  answer: string;
  source: string;
  exampleQuestions: string[];
  error?: string;
};

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
};

const DEFAULT_CHAT_EXAMPLES = [
  "What documents are typically needed for ISO 21434 audits?",
  "How should I structure TARA outputs for traceability?",
  "What is the difference between CycloneDX and SPDX for automotive compliance?",
  "How do I map supplier evidence to ISO 21434 activities?"
];

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function buildGapCsv(result: AnalysisResponse): string {
  const headers = ["type", "id", "title", "domain", "recommendation"];
  const rows: string[][] = [];

  result.gaps.checklist.forEach((gap) => {
    rows.push(["checklist", gap.id, gap.title, gap.domain, gap.recommendation]);
  });

  result.gaps.artifacts.forEach((gap) => {
    rows.push(["artifact", gap.id, gap.title, "Artifacts", gap.recommendation]);
  });

  const escapeCell = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const lines = [headers.join(","), ...rows.map((row) => row.map(escapeCell).join(","))];
  return lines.join("\n");
}

function buildChatTranscript(messages: ChatMessage[]): string {
  const timestamp = new Date().toISOString();
  const lines = [`ISO 21434 Chat Transcript`, `Generated: ${timestamp}`, ""];
  messages.forEach((message) => {
    const speaker = message.role === "assistant" ? "Assistant" : "User";
    lines.push(`${speaker}:`);
    lines.push(message.text);
    lines.push("");
  });
  return lines.join("\n");
}

export default function HomePage() {
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [documents, setDocuments] = useState<FileList | null>(null);
  const [projectZip, setProjectZip] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [sbomLoading, setSbomLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [sbomResult, setSbomResult] = useState<SbomResponse | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text:
        "Ask me questions about ISO/SAE 21434. I can answer from built-in guidance and include web context when available."
    }
  ]);
  const [chatQuestion, setChatQuestion] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatExamples, setChatExamples] = useState<string[]>(DEFAULT_CHAT_EXAMPLES);
  const [copyStatus, setCopyStatus] = useState("");
  const [error, setError] = useState("");
  const [sbomError, setSbomError] = useState("");
  const [chatError, setChatError] = useState("");

  const latestAssistantAnswer = useMemo(() => {
    for (let index = chatMessages.length - 1; index >= 0; index -= 1) {
      if (chatMessages[index].role === "assistant") {
        return chatMessages[index].text;
      }
    }
    return "";
  }, [chatMessages]);

  const selectedChecklist = useMemo(
    () => Object.entries(checkedItems).filter(([, checked]) => checked).map(([id]) => id),
    [checkedItems]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const formData = new FormData();
      formData.set("completedChecklist", selectedChecklist.join(","));
      formData.set("repositoryUrl", repositoryUrl.trim());

      if (documents) {
        Array.from(documents).forEach((file) => formData.append("documents", file));
      }

      if (projectZip) {
        formData.set("projectZip", projectZip);
      }

      const response = await fetch("/api/analyze", {
        method: "POST",
        body: formData
      });

      const payload = (await response.json()) as AnalysisResponse;
      if (!response.ok) {
        throw new Error(payload.error || "Analysis failed");
      }

      setResult(payload);
    } catch (analysisError) {
      setError(
        analysisError instanceof Error
          ? analysisError.message
          : "Could not process compliance analysis"
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerateSbom() {
    setSbomLoading(true);
    setSbomError("");
    setSbomResult(null);

    try {
      if (!repositoryUrl.trim()) {
        throw new Error("Please provide a GitHub repository URL first.");
      }

      const response = await fetch("/api/sbom", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ repositoryUrl: repositoryUrl.trim() })
      });

      const payload = (await response.json()) as SbomResponse;
      if (!response.ok) {
        throw new Error(payload.error || "SBOM generation failed");
      }

      setSbomResult(payload);
      downloadBlob(
        JSON.stringify(payload.sbom.cyclonedx, null, 2),
        "sbom.cyclonedx.json",
        "application/json"
      );
    } catch (sbomGenerationError) {
      setSbomError(
        sbomGenerationError instanceof Error
          ? sbomGenerationError.message
          : "Could not generate SBOM"
      );
    } finally {
      setSbomLoading(false);
    }
  }

  function downloadGapReportJson() {
    if (!result) {
      return;
    }
    downloadBlob(
      JSON.stringify(result, null, 2),
      "iso21434-gap-analysis.json",
      "application/json"
    );
  }

  function downloadGapReportCsv() {
    if (!result) {
      return;
    }
    downloadBlob(buildGapCsv(result), "iso21434-gap-analysis.csv", "text/csv");
  }

  async function askChat(question: string) {
    const trimmed = question.trim();
    if (!trimmed) {
      return;
    }

    setChatLoading(true);
    setChatError("");
    setChatMessages((prev) => [...prev, { role: "user", text: trimmed }]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ question: trimmed })
      });

      const payload = (await response.json()) as ChatResponse;
      if (!response.ok) {
        throw new Error(payload.error || "Chat request failed");
      }

      setChatMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: payload.answer
        }
      ]);
      if (payload.exampleQuestions?.length) {
        setChatExamples(payload.exampleQuestions);
      }
      setChatQuestion("");
    } catch (chatRequestError) {
      setChatError(
        chatRequestError instanceof Error ? chatRequestError.message : "Could not get chat answer"
      );
    } finally {
      setChatLoading(false);
    }
  }

  function handleChatSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void askChat(chatQuestion);
  }

  async function copyLatestAnswer() {
    if (!latestAssistantAnswer) {
      setCopyStatus("No assistant answer available yet.");
      return;
    }
    try {
      await navigator.clipboard.writeText(latestAssistantAnswer);
      setCopyStatus("Latest answer copied.");
    } catch {
      setCopyStatus("Clipboard copy failed on this browser.");
    }
  }

  function exportChatTranscript() {
    if (!chatMessages.length) {
      return;
    }
    downloadBlob(buildChatTranscript(chatMessages), "iso21434-chat-transcript.txt", "text/plain");
  }

  return (
    <main className="page">
      <section className="panel">
        <h1>ISO/SAE 21434 Compliance Assistant</h1>
        <p>
          Complete your current checklist status, upload evidence files, add a repository, and
          optionally upload a project ZIP. The assistant produces a gap analysis and artifact scan,
          including SBOM coverage.
        </p>
      </section>

      <section className="panel">
        <h2>ISO 21434 Chat Assistant</h2>
        <p>Ask questions about the standard and compliance activities.</p>
        <div className="example-chips">
          {chatExamples.map((question) => (
            <button
              key={question}
              type="button"
              className="chip"
              onClick={() => {
                setChatQuestion(question);
                void askChat(question);
              }}
              disabled={chatLoading}
            >
              {question}
            </button>
          ))}
        </div>
        <div className="inline-actions">
          <button type="button" onClick={() => void copyLatestAnswer()}>
            Copy Latest Answer
          </button>
          <button type="button" onClick={exportChatTranscript}>
            Export Chat Transcript
          </button>
        </div>
        {copyStatus && <p className="chat-status">{copyStatus}</p>}
        <div className="chat-log">
          {chatMessages.map((message, index) => (
            <div key={`${message.role}-${index}`} className={`chat-message ${message.role}`}>
              <strong>{message.role === "assistant" ? "Assistant" : "You"}</strong>
              <p>{message.text}</p>
            </div>
          ))}
        </div>
        <form className="chat-input" onSubmit={handleChatSubmit}>
          <input
            type="text"
            placeholder="Ask about ISO 21434 controls, artifacts, TARA, SBOM..."
            value={chatQuestion}
            onChange={(event) => setChatQuestion(event.target.value)}
          />
          <button type="submit" disabled={chatLoading}>
            {chatLoading ? "Thinking..." : "Ask"}
          </button>
        </form>
        {chatError && <p className="chat-error">{chatError}</p>}
      </section>

      <form className="panel" onSubmit={handleSubmit}>
        <h2>1) Compliance checklist</h2>
        <div className="checklist-grid">
          {ISO21434_CHECKLIST.map((item) => (
            <label key={item.id} className="check-item">
              <input
                type="checkbox"
                checked={Boolean(checkedItems[item.id])}
                onChange={(event) =>
                  setCheckedItems((prev) => ({
                    ...prev,
                    [item.id]: event.target.checked
                  }))
                }
              />
              <span>
                <strong>{item.title}</strong>
                <em>{item.domain}</em>
                <small>{item.description}</small>
              </span>
            </label>
          ))}
        </div>

        <h2>2) Evidence intake</h2>
        <div className="field-block">
          <label htmlFor="documents">Upload files (docs, reports, process artifacts)</label>
          <input
            id="documents"
            type="file"
            multiple
            onChange={(event) => setDocuments(event.target.files)}
          />
        </div>
        <div className="field-block">
          <label htmlFor="repoUrl">Link Git repository (public GitHub URL)</label>
          <input
            id="repoUrl"
            type="url"
            placeholder="https://github.com/owner/repo"
            value={repositoryUrl}
            onChange={(event) => setRepositoryUrl(event.target.value)}
          />
          <div className="inline-actions">
            <button type="button" onClick={handleGenerateSbom} disabled={sbomLoading}>
              {sbomLoading ? "Generating SBOM..." : "Generate SBOM from GitHub Repo"}
            </button>
          </div>
        </div>
        <div className="field-block">
          <label htmlFor="projectZip">Upload project ZIP</label>
          <input
            id="projectZip"
            type="file"
            accept=".zip,application/zip"
            onChange={(event) => setProjectZip(event.target.files?.[0] || null)}
          />
        </div>

        <button type="submit" disabled={loading}>
          {loading ? "Analyzing..." : "Run gap analysis"}
        </button>
      </form>

      {error && (
        <section className="panel error">
          <h2>Analysis error</h2>
          <p>{error}</p>
        </section>
      )}

      {sbomError && (
        <section className="panel error">
          <h2>SBOM generation error</h2>
          <p>{sbomError}</p>
        </section>
      )}

      {sbomResult && (
        <section className="panel results">
          <h2>SBOM Result</h2>
          <p>
            Repository: {sbomResult.summary.repository} | Manifests scanned: {" "}
            {sbomResult.summary.manifestFilesScanned} | Components detected: {" "}
            {sbomResult.summary.componentsDetected}
          </p>
          {sbomResult.manifests.length > 0 && (
            <ul className="simple-list">
              {sbomResult.manifests.map((manifest) => (
                <li key={manifest}>{manifest}</li>
              ))}
            </ul>
          )}
          <div className="inline-actions">
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  JSON.stringify(sbomResult.sbom.cyclonedx, null, 2),
                  "sbom.cyclonedx.json",
                  "application/json"
                )
              }
            >
              Download CycloneDX SBOM
            </button>
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  JSON.stringify(sbomResult.sbom.spdx, null, 2),
                  "sbom.spdx.json",
                  "application/json"
                )
              }
            >
              Download SPDX SBOM
            </button>
          </div>
        </section>
      )}

      {result && (
        <section className="panel results">
          <h2>3) Results</h2>
          <div className="inline-actions">
            <button type="button" onClick={downloadGapReportJson}>
              Download Gap Report (JSON)
            </button>
            <button type="button" onClick={downloadGapReportCsv}>
              Download Gap Report (CSV)
            </button>
          </div>
          <div className="summary-grid">
            <article>
              <h3>Checklist completion</h3>
              <p>
                {result.summary.checklistCompleted}/{result.summary.checklistTotal} (
                {result.summary.checklistCompletionPercent}%)
              </p>
            </article>
            <article>
              <h3>Artifacts found</h3>
              <p>
                {result.summary.artifactsPresent}/{result.summary.artifactsTotal}
              </p>
            </article>
            <article>
              <h3>Total gaps</h3>
              <p>{result.summary.totalGaps}</p>
            </article>
            <article>
              <h3>Files discovered</h3>
              <p>{result.intake.discoveredFileCount}</p>
            </article>
          </div>

          <h3>Artifact scan (including SBOM)</h3>
          <ul className="artifact-list">
            {result.artifactScan.map((artifact) => (
              <li key={artifact.id} className={artifact.present ? "present" : "missing"}>
                <span>{artifact.title}</span>
                <strong>{artifact.present ? "Detected" : "Missing"}</strong>
                {!artifact.present && <small>{artifact.guidance}</small>}
              </li>
            ))}
          </ul>

          <h3>Checklist gaps</h3>
          <ul className="gap-list">
            {result.gaps.checklist.length === 0 && <li>No checklist gaps detected.</li>}
            {result.gaps.checklist.map((gap) => (
              <li key={gap.id}>
                <strong>{gap.title}</strong>
                <em>{gap.domain}</em>
                <span>{gap.recommendation}</span>
              </li>
            ))}
          </ul>

          <h3>Missing artifact gaps</h3>
          <ul className="gap-list">
            {result.gaps.artifacts.length === 0 && <li>No artifact gaps detected.</li>}
            {result.gaps.artifacts.map((gap) => (
              <li key={gap.id}>
                <strong>{gap.title}</strong>
                <span>{gap.recommendation}</span>
              </li>
            ))}
          </ul>

          {result.intake.sources.length > 0 && (
            <>
              <h3>Intake sources</h3>
              <ul className="simple-list">
                {result.intake.sources.map((source) => (
                  <li key={source}>{source}</li>
                ))}
              </ul>
            </>
          )}

          {result.intake.warnings.length > 0 && (
            <>
              <h3>Warnings</h3>
              <ul className="simple-list warnings">
                {result.intake.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </main>
  );
}
