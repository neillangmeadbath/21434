export type ParsedGitHubRepo = {
  owner: string;
  repo: string;
};

export type RepoFileTreeResult = {
  source: string;
  fileNames: string[];
  warning?: string;
};

function githubHeaders(): HeadersInit {
  const token = process.env.GITHUB_TOKEN;
  const headers: HeadersInit = {
    Accept: "application/vnd.github+json"
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function parseGitHubUrl(repoUrl: string): ParsedGitHubRepo | null {
  const match = repoUrl
    .trim()
    .match(/^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/\s#?]+?)(?:\.git)?\/?$/i);
  if (!match) {
    return null;
  }
  return { owner: match[1], repo: match[2] };
}

export async function scanGitHubRepository(repoUrl: string): Promise<RepoFileTreeResult> {
  const parsed = parseGitHubUrl(repoUrl);
  if (!parsed) {
    return {
      source: "repo",
      fileNames: [],
      warning: "Repository scanning currently supports public GitHub URLs only."
    };
  }

  const headers = githubHeaders();

  const repoResponse = await fetch(
    `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`,
    {
      headers,
      next: { revalidate: 0 }
    }
  );

  if (!repoResponse.ok) {
    return {
      source: `github:${parsed.owner}/${parsed.repo}`,
      fileNames: [],
      warning: "Unable to read repository metadata (check URL visibility/rate limits)."
    };
  }

  const repoMeta = (await repoResponse.json()) as { default_branch?: string };
  const branch = repoMeta.default_branch || "main";

  const treeResponse = await fetch(
    `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/git/trees/${branch}?recursive=1`,
    {
      headers,
      next: { revalidate: 0 }
    }
  );

  if (!treeResponse.ok) {
    return {
      source: `github:${parsed.owner}/${parsed.repo}@${branch}`,
      fileNames: [],
      warning: "Unable to retrieve repository file tree."
    };
  }

  const treeData = (await treeResponse.json()) as {
    tree?: Array<{ path?: string; type?: string }>;
  };

  const fileNames = (treeData.tree || [])
    .filter((entry) => entry.type === "blob" && Boolean(entry.path))
    .map((entry) => entry.path as string);

  return {
    source: `github:${parsed.owner}/${parsed.repo}@${branch}`,
    fileNames
  };
}

export async function fetchGitHubFileText(repoUrl: string, filePath: string): Promise<string | null> {
  const parsed = parseGitHubUrl(repoUrl);
  if (!parsed) {
    return null;
  }

  const headers = githubHeaders();

  const repoResponse = await fetch(
    `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`,
    {
      headers,
      next: { revalidate: 0 }
    }
  );

  if (!repoResponse.ok) {
    return null;
  }

  const repoMeta = (await repoResponse.json()) as { default_branch?: string };
  const branch = repoMeta.default_branch || "main";

  const contentResponse = await fetch(
    `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${branch}/${filePath}`,
    {
      headers: {
        Accept: "text/plain",
        ...(process.env.GITHUB_TOKEN
          ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
          : {})
      },
      next: { revalidate: 0 }
    }
  );

  if (!contentResponse.ok) {
    return null;
  }

  return contentResponse.text();
}
