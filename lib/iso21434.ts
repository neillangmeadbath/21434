export type ChecklistItem = {
  id: string;
  title: string;
  domain: string;
  description: string;
};

export type ArtifactRequirement = {
  id: string;
  title: string;
  patterns: RegExp[];
  guidance: string;
};

export const ISO21434_CHECKLIST: ChecklistItem[] = [
  {
    id: "governance-policy",
    domain: "Governance",
    title: "Cybersecurity policy and roles are defined",
    description: "Document policy, ownership, accountability, and competency program."
  },
  {
    id: "project-plan",
    domain: "Project",
    title: "Project cybersecurity plan is established",
    description: "Maintain milestones, responsibilities, and cybersecurity gates."
  },
  {
    id: "item-definition",
    domain: "Concept",
    title: "Item definition is complete",
    description: "Capture asset boundaries, interfaces, and assumptions."
  },
  {
    id: "tara",
    domain: "Risk",
    title: "TARA is performed and updated",
    description: "Define threat scenarios, impact, attack feasibility, and risk treatment."
  },
  {
    id: "cybersecurity-goals",
    domain: "Requirements",
    title: "Cybersecurity goals and requirements are traceable",
    description: "Allocate requirements and link to TARA outputs."
  },
  {
    id: "architecture",
    domain: "Design",
    title: "Secure architecture and design mechanisms are documented",
    description: "Demonstrate defense-in-depth and architecture rationale."
  },
  {
    id: "verification-validation",
    domain: "Verification",
    title: "Security verification and validation evidence exists",
    description: "Include penetration, fuzz, and requirement verification reports."
  },
  {
    id: "supplier-management",
    domain: "Supply Chain",
    title: "Supplier cybersecurity responsibilities are defined",
    description: "Track supplier agreements, requirements, and evidence exchange."
  },
  {
    id: "vulnerability-management",
    domain: "Operations",
    title: "Vulnerability management process is active",
    description: "Handle intake, triage, remediation timelines, and disclosure."
  },
  {
    id: "incident-response",
    domain: "Operations",
    title: "Incident response and post-production monitoring are in place",
    description: "Include runbooks, escalation flow, and lessons learned."
  },
  {
    id: "change-management",
    domain: "Continuous",
    title: "Cybersecurity impact analysis for changes is executed",
    description: "Assess cybersecurity impact for every significant change."
  },
  {
    id: "cybersecurity-case",
    domain: "Assurance",
    title: "Cybersecurity case is maintained",
    description: "Build structured argument with evidence across lifecycle stages."
  }
];

export const ARTIFACT_REQUIREMENTS: ArtifactRequirement[] = [
  {
    id: "sbom",
    title: "SBOM (CycloneDX/SPDX)",
    patterns: [/sbom/i, /bom/i, /cyclonedx/i, /spdx/i, /cdx\.json$/i],
    guidance: "Provide machine-readable SBOM (CycloneDX or SPDX)."
  },
  {
    id: "item-definition-doc",
    title: "Item definition document",
    patterns: [/item[-_ ]?definition/i],
    guidance: "Add an item definition with boundaries, assets, interfaces, and assumptions."
  },
  {
    id: "tara-report",
    title: "TARA report",
    patterns: [/tara/i, /threat[-_ ]?analysis/i, /risk[-_ ]?assessment/i],
    guidance: "Include TARA output showing threat scenarios and risk treatment decisions."
  },
  {
    id: "cybersecurity-plan",
    title: "Project cybersecurity plan",
    patterns: [/cyber.*plan/i, /security[-_ ]?plan/i],
    guidance: "Maintain project cybersecurity plan and gate criteria."
  },
  {
    id: "cybersecurity-case-doc",
    title: "Cybersecurity case",
    patterns: [/cyber.*case/i, /assurance[-_ ]?case/i],
    guidance: "Create a cybersecurity case linked to objective evidence."
  },
  {
    id: "requirements-trace",
    title: "Security requirements and traceability",
    patterns: [/traceability/i, /requirements/i, /req[-_ ]?matrix/i],
    guidance: "Link cybersecurity goals to product requirements and tests."
  },
  {
    id: "verification-reports",
    title: "Cybersecurity verification reports",
    patterns: [/security[-_ ]?test/i, /penetration/i, /fuzz/i, /verification/i],
    guidance: "Add verification/validation reports with pass/fail and issue closure."
  },
  {
    id: "vuln-process",
    title: "Vulnerability management process",
    patterns: [/vulnerab/i, /cve/i, /psirt/i, /disclosure/i],
    guidance: "Document vulnerability intake, triage, remediation and disclosure process."
  },
  {
    id: "incident-response-plan",
    title: "Incident response plan",
    patterns: [/incident[-_ ]?response/i, /playbook/i, /monitoring/i],
    guidance: "Add incident playbooks and post-production monitoring procedures."
  }
];
