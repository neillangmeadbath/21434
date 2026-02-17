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

export default function HomePage() {
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [documents, setDocuments] = useState<FileList | null>(null);
  const [projectZip, setProjectZip] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [error, setError] = useState("");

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

      {result && (
        <section className="panel results">
          <h2>3) Results</h2>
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
