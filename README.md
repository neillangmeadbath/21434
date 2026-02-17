# ISO/SAE 21434 Compliance Support Model + Web App

This repository now includes:
- A deployable Next.js web app for guided ISO/SAE 21434 compliance workflow
- Username/password protection (`tuxera` / `tuxera` by default)
- Checklist-driven gap analysis
- Evidence intake via uploaded files, public GitHub repository URL, and project ZIP upload
- Artifact scanning for SBOM and key ISO 21434 work products
- Downloadable gap analysis reports (JSON and CSV)
- Generate SBOM from GitHub repository option (CycloneDX + SPDX JSON)
- Built-in ISO 21434 chat assistant with example starter questions
- Chat actions: copy latest answer and export transcript

The repository includes a practical model to support cybersecurity compliance activities aligned with ISO/SAE 21434 in automotive development programs.

The model is designed for:
- Compliance planning
- Evidence tracking
- Gap assessment
- Maturity scoring
- Audit/readiness reporting

It does **not** reproduce standard text. It provides an implementation framework that you can tailor to your organization and map to your licensed copy of ISO/SAE 21434.

## What is included

- `app/`, `middleware.ts`, `lib/iso21434.ts`
	- Vercel-ready web application and analysis API.
- `.env.example`
	- Environment configuration template.
- `tools/score_compliance.py`
	- CLI scoring utility.

- `model/iso21434_compliance_model.yaml`
	- Core compliance model with domains, activities, expected work products, and weights.
- `model/sample_assessment.yaml`
	- Example organization assessment input.
- `tools/score_compliance.py`
	- Script that scores maturity and highlights priority gaps.

## Web app quick start

```bash
npm install
npm run dev
```

Open `http://localhost:3000` and log in with:
- Username: `tuxera`
- Password: `tuxera`

The app will guide users through:
- ISO 21434 checklist completion
- Uploading documents
- Linking a public GitHub repo
- Uploading a project ZIP
- Running a gap analysis with artifact detection (including SBOM)
- Downloading gap reports as JSON or CSV
- Generating and downloading SBOM from the linked GitHub repo (CycloneDX and SPDX)
- Asking the in-app chat assistant ISO 21434 questions (knowledge + optional web context)
- Copying the latest chat answer and exporting full chat transcript

## Deploy to Vercel (`https://21434.vercel.app/`)

1. Import this repo into Vercel (or run `vercel` in the repo).
2. In project settings, set environment variables:
	- `APP_BASIC_USER=tuxera`
	- `APP_BASIC_PASSWORD=tuxera`
	- `GITHUB_TOKEN=<optional>`
3. Ensure your Vercel project is assigned the `21434.vercel.app` domain.
4. Deploy to production.

CLI deployment example:

```bash
npm install
npm run build
npm i -g vercel
vercel --prod
```

If `21434.vercel.app` is already attached to your Vercel project, production deploys will update that URL.

## Model structure

The model has 7 compliance domains:
- Governance & Policy
- Project Cybersecurity Management
- Item Definition & TARA
- Cybersecurity Goals & Requirements
- Design, Integration & Verification
- Production, Operations & Incident Response
- Continuous Cybersecurity Activities

Each domain contains activities with:
- `id`: unique activity ID
- `clause_refs`: reference placeholders to map to your standard
- `weight`: importance weight
- `evidence_expected`: audit evidence examples
- `status_scale`: expected implementation maturity per activity

## Status scale

Use the following status values in assessments:
- `not_started` = 0.00
- `planned` = 0.25
- `in_progress` = 0.50
- `implemented` = 0.80
- `optimized` = 1.00

## How to run

From repository root:

```bash
python3 tools/score_compliance.py \
	--model model/iso21434_compliance_model.yaml \
	--assessment model/sample_assessment.yaml
```

## Output

The script outputs:
- Overall weighted compliance score (0-100)
- Domain-level scores
- Lowest scoring activities (priority remediation list)
- Missing activity declarations (if any)

Optional exports:
- JSON summary report (overall + domains + top gaps)
- CSV activity report (all activities, sorted by priority gap)
- Jira-ready remediation CSV (mandatory actionable gaps only: `not_started`, `planned`, `in_progress`)

Example:

```bash
python3 tools/score_compliance.py \
	--model model/iso21434_compliance_model.yaml \
	--assessment model/sample_assessment.yaml \
	--export-json reports/compliance_report.json \
	--export-csv reports/compliance_activities.csv
```

Jira remediation export example:

```bash
python3 tools/score_compliance.py \
	--model model/iso21434_compliance_model.yaml \
	--assessment model/sample_assessment.yaml \
	--export-jira-csv reports/jira_remediation.csv \
	--jira-min-gap 0.15 \
	--jira-max-items 20
```

Jira CSV columns include:
- `Summary`, `Issue Type`, `Priority`, `Description`, `Labels`
- `Domain`, `Activity ID`, `Current Status`, `Gap Score`, `Program`, `Assessment Date`

You can import this in Jira via CSV import and map fields directly.

## How to tailor for your company

1. Update `model/iso21434_compliance_model.yaml`
	 - adjust activity weights, owners, and expected evidence.
2. Create your own assessment file based on `model/sample_assessment.yaml`.
3. Integrate scoring in CI/CD or monthly governance reviews.
4. Add links to objective evidence (ticket IDs, work products, test reports).

## Suggested governance cadence

- Weekly: project-level activity status refresh
- Monthly: domain score review and risk treatment updates
- Gate reviews: confirm mandatory activities meet target level
- Quarterly: management review of trends and open gaps

## Important note

This repository provides a support model, not certification advice. Certification and conformity decisions should be made with qualified assessors and your organization’s licensed standards and regulatory obligations.
