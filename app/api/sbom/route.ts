import { NextRequest, NextResponse } from "next/server";

import { fetchGitHubFileText, scanGitHubRepository } from "@/lib/githubRepo";

type BomComponent = {
  type: string;
  name: string;
  version: string;
  purl?: string;
};

function uniqueComponents(components: BomComponent[]): BomComponent[] {
  const seen = new Set<string>();
  const deduped: BomComponent[] = [];
  for (const component of components) {
    const key = `${component.type}:${component.name}:${component.version}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(component);
    }
  }
  return deduped;
}

function parseRequirementsTxt(content: string): BomComponent[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.split("#")[0].trim())
    .map((line) => {
      const exact = line.match(/^([A-Za-z0-9._-]+)==([A-Za-z0-9._+-]+)$/);
      if (exact) {
        return {
          type: "library",
          name: exact[1],
          version: exact[2],
          purl: `pkg:pypi/${encodeURIComponent(exact[1])}@${encodeURIComponent(exact[2])}`
        };
      }
      const range = line.match(/^([A-Za-z0-9._-]+)([<>=!~].*)$/);
      if (range) {
        return {
          type: "library",
          name: range[1],
          version: range[2],
          purl: `pkg:pypi/${encodeURIComponent(range[1])}`
        };
      }
      return {
        type: "library",
        name: line,
        version: "unknown",
        purl: `pkg:pypi/${encodeURIComponent(line)}`
      };
    });
}

function parsePackageJson(content: string): BomComponent[] {
  try {
    const pkg = JSON.parse(content) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    return Object.entries(deps).map(([name, version]) => ({
      type: "library",
      name,
      version,
      purl: `pkg:npm/${encodeURIComponent(name)}@${encodeURIComponent(version)}`
    }));
  } catch {
    return [];
  }
}

function parsePomXml(content: string): BomComponent[] {
  const components: BomComponent[] = [];
  const dependencyBlocks = content.match(/<dependency>[\s\S]*?<\/dependency>/g) || [];
  for (const block of dependencyBlocks) {
    const groupId = block.match(/<groupId>([^<]+)<\/groupId>/)?.[1]?.trim();
    const artifactId = block.match(/<artifactId>([^<]+)<\/artifactId>/)?.[1]?.trim();
    const version = block.match(/<version>([^<]+)<\/version>/)?.[1]?.trim() || "unknown";
    if (groupId && artifactId) {
      const name = `${groupId}:${artifactId}`;
      components.push({
        type: "library",
        name,
        version,
        purl: `pkg:maven/${encodeURIComponent(groupId)}/${encodeURIComponent(artifactId)}@${encodeURIComponent(version)}`
      });
    }
  }
  return components;
}

function buildCycloneDxJson(repoUrl: string, source: string, components: BomComponent[]) {
  const timestamp = new Date().toISOString();
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.5",
    version: 1,
    metadata: {
      timestamp,
      tools: [
        {
          vendor: "21434-app",
          name: "repo-manifest-scanner",
          version: "1.0.0"
        }
      ],
      component: {
        type: "application",
        name: repoUrl,
        version: "unknown",
        properties: [
          {
            name: "source",
            value: source
          }
        ]
      }
    },
    components
  };
}

export async function POST(request: NextRequest) {
  try {
    const { repositoryUrl } = (await request.json()) as { repositoryUrl?: string };
    const repoUrl = (repositoryUrl || "").trim();
    if (!repoUrl) {
      return NextResponse.json({ error: "repositoryUrl is required" }, { status: 400 });
    }

    const repoScan = await scanGitHubRepository(repoUrl);
    if (repoScan.warning) {
      return NextResponse.json({ error: repoScan.warning }, { status: 400 });
    }

    const candidateFiles = repoScan.fileNames.filter((name) =>
      /(^|\/)(package\.json|requirements\.txt|pom\.xml)$/i.test(name)
    );

    const components: BomComponent[] = [];
    const parsedManifests: string[] = [];

    for (const filePath of candidateFiles) {
      const fileContent = await fetchGitHubFileText(repoUrl, filePath);
      if (!fileContent) {
        continue;
      }

      if (/package\.json$/i.test(filePath)) {
        components.push(...parsePackageJson(fileContent));
        parsedManifests.push(filePath);
      } else if (/requirements\.txt$/i.test(filePath)) {
        components.push(...parseRequirementsTxt(fileContent));
        parsedManifests.push(filePath);
      } else if (/pom\.xml$/i.test(filePath)) {
        components.push(...parsePomXml(fileContent));
        parsedManifests.push(filePath);
      }
    }

    const deduped = uniqueComponents(components);
    const sbom = buildCycloneDxJson(repoUrl, repoScan.source, deduped);

    return NextResponse.json({
      summary: {
        repository: repoScan.source,
        manifestFilesScanned: parsedManifests.length,
        componentsDetected: deduped.length
      },
      manifests: parsedManifests,
      sbom
    });
  } catch {
    return NextResponse.json(
      {
        error: "Failed to generate SBOM from repository. Check repository URL and retry."
      },
      { status: 400 }
    );
  }
}
