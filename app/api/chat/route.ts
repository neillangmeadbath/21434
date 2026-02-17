import { NextRequest, NextResponse } from "next/server";

type ChatRequest = {
  question?: string;
};

type KnowledgeEntry = {
  keywords: string[];
  answer: string;
};

const KNOWLEDGE_BASE: KnowledgeEntry[] = [
  {
    keywords: ["tara", "threat", "risk assessment"],
    answer:
      "TARA in ISO/SAE 21434 identifies threat scenarios, assesses impact and attack feasibility, derives risk values, and defines treatment decisions that feed cybersecurity goals and requirements."
  },
  {
    keywords: ["cybersecurity case", "assurance case"],
    answer:
      "The cybersecurity case is a structured argument, supported by evidence, that your item achieves acceptable cybersecurity risk over the lifecycle. Keep it updated at key development and post-production gates."
  },
  {
    keywords: ["sbom", "software bill of materials", "spdx", "cyclonedx"],
    answer:
      "An SBOM supports vulnerability and supply-chain transparency by listing components and versions. CycloneDX and SPDX are common machine-readable formats used to support ISO 21434 cybersecurity activities."
  },
  {
    keywords: ["supplier", "distributed development", "third-party"],
    answer:
      "For distributed development, define cybersecurity responsibilities, interface agreements, evidence exchange, and acceptance criteria with suppliers to maintain traceability and assurance."
  },
  {
    keywords: ["incident", "post-production", "vulnerability management", "psirt"],
    answer:
      "ISO/SAE 21434 expects post-production monitoring, incident response, and vulnerability handling processes with triage, remediation, and lessons learned feedback into development."
  },
  {
    keywords: ["verification", "validation", "testing", "fuzz", "penetration"],
    answer:
      "Cybersecurity verification and validation should demonstrate requirement fulfillment and risk treatment effectiveness using evidence such as test plans, penetration test reports, and defect closure records."
  },
  {
    keywords: ["policy", "governance", "roles", "competence"],
    answer:
      "At organization level, define cybersecurity policy, responsibilities, and competence management so projects consistently execute required lifecycle activities."
  }
];

const EXAMPLE_QUESTIONS = [
  "What documents are typically needed for ISO 21434 audits?",
  "How should I structure TARA outputs for traceability?",
  "What is the difference between CycloneDX and SPDX for automotive compliance?",
  "How do I map supplier evidence to ISO 21434 activities?"
];

function findKnowledgeAnswer(question: string): string {
  const q = question.toLowerCase();
  const match = KNOWLEDGE_BASE.find((entry) => entry.keywords.some((keyword) => q.includes(keyword)));
  if (match) {
    return match.answer;
  }

  return "A practical approach is to map your question to lifecycle stages: governance, concept/TARA, requirements/design, verification, and post-production. Then identify expected work products and objective evidence for each stage.";
}

async function fetchWebSnippet(question: string): Promise<string | null> {
  try {
    const response = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(question + " ISO/SAE 21434")}&format=json&no_html=1&no_redirect=1`,
      { next: { revalidate: 0 } }
    );
    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as {
      AbstractText?: string;
      RelatedTopics?: Array<{ Text?: string } | { Topics?: Array<{ Text?: string }> }>;
    };

    if (payload.AbstractText?.trim()) {
      return payload.AbstractText.trim();
    }

    for (const topic of payload.RelatedTopics || []) {
      if ("Text" in topic && topic.Text?.trim()) {
        return topic.Text.trim();
      }
      if ("Topics" in topic) {
        const nested = topic.Topics?.find((nestedTopic) => nestedTopic.Text?.trim());
        if (nested?.Text?.trim()) {
          return nested.Text.trim();
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ChatRequest;
    const question = (body.question || "").trim();

    if (!question) {
      return NextResponse.json({ error: "question is required" }, { status: 400 });
    }

    const baseAnswer = findKnowledgeAnswer(question);
    const webSnippet = await fetchWebSnippet(question);

    const responseParts = [baseAnswer];
    if (webSnippet) {
      responseParts.push(`Web context: ${webSnippet}`);
    } else {
      responseParts.push("Web context: No reliable external snippet was retrieved for this question.");
    }

    return NextResponse.json({
      answer: responseParts.join("\n\n"),
      source: webSnippet ? "knowledge+web" : "knowledge",
      exampleQuestions: EXAMPLE_QUESTIONS
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to process chat question. Please try again." },
      { status: 400 }
    );
  }
}
