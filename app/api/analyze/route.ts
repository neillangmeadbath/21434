import JSZip from "jszip";
import { NextRequest, NextResponse } from "next/server";

import { scanGitHubRepository } from "@/lib/githubRepo";
import { ARTIFACT_REQUIREMENTS, ISO21434_CHECKLIST } from "@/lib/iso21434";

function parseChecklist(completed: string | null): Set<string> {
  if (!completed) {
    return new Set<string>();
  }
  return new Set(
    completed
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean)
  );
}

async function scanZipFile(file: File): Promise<string[]> {
  const zipBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(zipBuffer);
  const names: string[] = [];
  Object.keys(zip.files).forEach((name) => {
    if (!zip.files[name].dir) {
      names.push(name);
    }
  });
  return names;
}

function evaluateArtifacts(fileNames: string[]) {
  const normalized = fileNames.map((name) => name.toLowerCase());
  return ARTIFACT_REQUIREMENTS.map((requirement) => {
    const matched = normalized.some((fileName) =>
      requirement.patterns.some((pattern) => pattern.test(fileName))
    );
    return {
      id: requirement.id,
      title: requirement.title,
      present: matched,
      guidance: requirement.guidance
    };
  });
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const completedChecklist = parseChecklist(
      formData.get("completedChecklist")?.toString() ?? null
    );
    const repositoryUrl = formData.get("repositoryUrl")?.toString().trim() || "";

    const uploadedDocs = formData
      .getAll("documents")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);
    const zipFile = formData.get("projectZip");

    const fileNames: string[] = uploadedDocs.map((file) => file.name);
    const intakeWarnings: string[] = [];
    const intakeSources: string[] = [];

    if (uploadedDocs.length) {
      intakeSources.push(`uploaded-documents:${uploadedDocs.length}`);
    }

    if (zipFile instanceof File && zipFile.size > 0) {
      const zipNames = await scanZipFile(zipFile);
      fileNames.push(...zipNames);
      intakeSources.push(`project-zip:${zipNames.length}`);
    }

    if (repositoryUrl) {
      const repoResult = await scanGitHubRepository(repositoryUrl);
      fileNames.push(...repoResult.fileNames);
      intakeSources.push(repoResult.source);
      if (repoResult.warning) {
        intakeWarnings.push(repoResult.warning);
      }
    }

    const artifactScan = evaluateArtifacts(fileNames);

    const checklistGaps = ISO21434_CHECKLIST.filter(
      (item) => !completedChecklist.has(item.id)
    ).map((item) => ({
      type: "checklist",
      id: item.id,
      title: item.title,
      domain: item.domain,
      recommendation: item.description
    }));

    const artifactGaps = artifactScan
      .filter((artifact) => !artifact.present)
      .map((artifact) => ({
        type: "artifact",
        id: artifact.id,
        title: artifact.title,
        recommendation: artifact.guidance
      }));

    const completionPct = Number(
      (
        (completedChecklist.size / Math.max(1, ISO21434_CHECKLIST.length)) *
        100
      ).toFixed(1)
    );

    return NextResponse.json({
      summary: {
        checklistCompleted: completedChecklist.size,
        checklistTotal: ISO21434_CHECKLIST.length,
        checklistCompletionPercent: completionPct,
        artifactsPresent: artifactScan.filter((item) => item.present).length,
        artifactsTotal: artifactScan.length,
        totalGaps: checklistGaps.length + artifactGaps.length
      },
      intake: {
        sources: intakeSources,
        warnings: intakeWarnings,
        discoveredFileCount: fileNames.length
      },
      artifactScan,
      gaps: {
        checklist: checklistGaps,
        artifacts: artifactGaps
      }
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Failed to analyze inputs. Validate file types and repository URL format, then retry."
      },
      { status: 400 }
    );
  }
}
