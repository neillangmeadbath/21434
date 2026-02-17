#!/usr/bin/env python3

import argparse
import csv
import json
from pathlib import Path

import yaml


def load_yaml(path: Path):
    with path.open("r", encoding="utf-8") as file:
        return yaml.safe_load(file)


def calculate_scores(model_data, assessment_data):
    status_scale = model_data.get("status_scale", {})
    domains = model_data.get("domains", [])
    activity_status = assessment_data.get("activity_status", {})

    domain_results = {}
    missing_activities = []
    all_activity_results = []

    weighted_domain_score_sum = 0.0
    weighted_domain_weight_sum = 0.0

    for domain in domains:
        domain_id = domain["id"]
        domain_weight = float(domain.get("weight", 0.0))
        activities = domain.get("activities", [])

        activity_weight_sum = 0.0
        activity_score_sum = 0.0

        for activity in activities:
            activity_id = activity["id"]
            activity_weight = float(activity.get("weight", 1.0))

            declared_status = activity_status.get(activity_id)
            if declared_status is None:
                missing_activities.append(activity_id)
                status_value = 0.0
                declared_status = "not_started"
            else:
                status_value = float(status_scale.get(declared_status, 0.0))

            activity_weight_sum += activity_weight
            activity_score_sum += activity_weight * status_value

            gap = 1.0 - status_value
            priority_gap = gap * activity_weight * domain_weight

            all_activity_results.append(
                {
                    "activity_id": activity_id,
                    "name": activity["name"],
                    "domain_id": domain_id,
                    "domain_name": domain["name"],
                    "status": declared_status,
                    "score": status_value,
                    "priority_gap": priority_gap,
                    "mandatory": bool(activity.get("mandatory", False)),
                }
            )

        domain_score = (activity_score_sum / activity_weight_sum) if activity_weight_sum else 0.0
        domain_results[domain_id] = {
            "name": domain["name"],
            "weight": domain_weight,
            "score": domain_score,
        }

        weighted_domain_score_sum += domain_score * domain_weight
        weighted_domain_weight_sum += domain_weight

    overall_score = (
        weighted_domain_score_sum / weighted_domain_weight_sum
        if weighted_domain_weight_sum
        else 0.0
    )

    return {
        "overall_score": overall_score,
        "domains": domain_results,
        "activities": all_activity_results,
        "missing_activities": missing_activities,
    }


def print_report(scores):
    print("ISO/SAE 21434 Compliance Report")
    print("=" * 36)
    print(f"Overall score: {scores['overall_score'] * 100:.1f}/100")
    print()

    print("Domain scores")
    print("-" * 36)
    for domain_id, domain_data in scores["domains"].items():
        print(
            f"{domain_id:<4} {domain_data['name']:<55} "
            f"{domain_data['score'] * 100:>5.1f}/100"
        )
    print()

    print("Priority gaps (top 8)")
    print("-" * 36)
    priority_sorted = sorted(
        scores["activities"], key=lambda activity: activity["priority_gap"], reverse=True
    )
    for activity in priority_sorted[:8]:
        mandatory_marker = "M" if activity["mandatory"] else "O"
        print(
            f"{activity['activity_id']:<8} "
            f"[{mandatory_marker}] "
            f"{activity['status']:<12} "
            f"gap={activity['priority_gap']:.3f} "
            f"{activity['name']}"
        )
    print()

    if scores["missing_activities"]:
        print("Missing activity declarations")
        print("-" * 36)
        for activity_id in scores["missing_activities"]:
            print(f"- {activity_id}")
    else:
        print("All activities declared in assessment.")


def build_export_payload(model_data, assessment_data, scores):
    priority_sorted = sorted(
        scores["activities"], key=lambda activity: activity["priority_gap"], reverse=True
    )
    domain_scores = [
        {
            "domain_id": domain_id,
            "domain_name": domain_data["name"],
            "domain_weight": domain_data["weight"],
            "score": domain_data["score"],
            "score_100": round(domain_data["score"] * 100, 2),
        }
        for domain_id, domain_data in scores["domains"].items()
    ]

    return {
        "model": {
            "name": model_data.get("name"),
            "version": model_data.get("version"),
            "last_updated": model_data.get("last_updated"),
        },
        "assessment": assessment_data.get("assessment", {}),
        "overall_score": scores["overall_score"],
        "overall_score_100": round(scores["overall_score"] * 100, 2),
        "domain_scores": domain_scores,
        "top_priority_gaps": priority_sorted[:8],
        "missing_activities": scores["missing_activities"],
    }


def export_json(path: Path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as file:
        json.dump(payload, file, indent=2)
        file.write("\n")


def export_csv(path: Path, scores):
    path.parent.mkdir(parents=True, exist_ok=True)
    priority_sorted = sorted(
        scores["activities"], key=lambda activity: activity["priority_gap"], reverse=True
    )
    with path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(
            file,
            fieldnames=[
                "activity_id",
                "name",
                "domain_id",
                "domain_name",
                "status",
                "score",
                "score_100",
                "priority_gap",
                "mandatory",
            ],
        )
        writer.writeheader()
        for activity in priority_sorted:
            row = dict(activity)
            row["score_100"] = round(float(activity["score"]) * 100, 2)
            row["score"] = round(float(activity["score"]), 4)
            row["priority_gap"] = round(float(activity["priority_gap"]), 4)
            writer.writerow(row)


def jira_priority_from_gap(priority_gap: float) -> str:
    if priority_gap >= 0.45:
        return "Highest"
    if priority_gap >= 0.3:
        return "High"
    if priority_gap >= 0.15:
        return "Medium"
    return "Low"


def export_jira_csv(
    path: Path,
    scores,
    assessment_data,
    min_gap: float,
    max_items: int,
):
    path.parent.mkdir(parents=True, exist_ok=True)
    priority_sorted = sorted(
        scores["activities"], key=lambda activity: activity["priority_gap"], reverse=True
    )
    actionable_statuses = {"not_started", "planned", "in_progress"}
    filtered = [
        activity
        for activity in priority_sorted
        if activity["mandatory"]
        and activity["status"] in actionable_statuses
        and float(activity["priority_gap"]) >= min_gap
    ]
    selected = filtered[:max_items]

    assessment_meta = assessment_data.get("assessment", {})
    program_name = assessment_meta.get("program", "")
    assessment_date = assessment_meta.get("date", "")

    with path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(
            file,
            fieldnames=[
                "Summary",
                "Issue Type",
                "Priority",
                "Description",
                "Labels",
                "Domain",
                "Activity ID",
                "Current Status",
                "Gap Score",
                "Program",
                "Assessment Date",
            ],
        )
        writer.writeheader()
        for activity in selected:
            gap = round(float(activity["priority_gap"]), 4)
            writer.writerow(
                {
                    "Summary": f"[ISO21434] Close gap: {activity['activity_id']} {activity['name']}",
                    "Issue Type": "Task",
                    "Priority": jira_priority_from_gap(gap),
                    "Description": (
                        "Mandatory ISO/SAE 21434 activity requires remediation. "
                        f"Domain: {activity['domain_name']}. "
                        f"Current status: {activity['status']}. "
                        f"Weighted gap score: {gap}."
                    ),
                    "Labels": "iso21434,cybersecurity-compliance,remediation",
                    "Domain": activity["domain_name"],
                    "Activity ID": activity["activity_id"],
                    "Current Status": activity["status"],
                    "Gap Score": gap,
                    "Program": program_name,
                    "Assessment Date": assessment_date,
                }
            )

    return len(selected)


def validate_input(model_data, assessment_data):
    required_model_keys = {"status_scale", "domains"}
    required_assessment_keys = {"activity_status"}

    missing_model = required_model_keys - set(model_data.keys())
    missing_assessment = required_assessment_keys - set(assessment_data.keys())

    if missing_model:
        raise ValueError(f"Model file missing required keys: {sorted(missing_model)}")
    if missing_assessment:
        raise ValueError(
            f"Assessment file missing required keys: {sorted(missing_assessment)}"
        )


def main():
    parser = argparse.ArgumentParser(
        description="Score ISO/SAE 21434 compliance maturity from a structured model and assessment."
    )
    parser.add_argument("--model", required=True, help="Path to compliance model YAML")
    parser.add_argument(
        "--assessment", required=True, help="Path to assessment status YAML"
    )
    parser.add_argument(
        "--export-json",
        help="Optional path to write a JSON report (e.g., reports/compliance_report.json)",
    )
    parser.add_argument(
        "--export-csv",
        help="Optional path to write a CSV activity report (e.g., reports/compliance_activities.csv)",
    )
    parser.add_argument(
        "--export-jira-csv",
        help="Optional path to write Jira-ready remediation CSV (e.g., reports/jira_remediation.csv)",
    )
    parser.add_argument(
        "--jira-min-gap",
        type=float,
        default=0.15,
        help="Minimum priority gap to include in Jira export (default: 0.15)",
    )
    parser.add_argument(
        "--jira-max-items",
        type=int,
        default=20,
        help="Maximum number of Jira rows to export (default: 20)",
    )
    args = parser.parse_args()

    model_path = Path(args.model)
    assessment_path = Path(args.assessment)

    model_root = load_yaml(model_path)
    assessment_root = load_yaml(assessment_path)

    model_data = model_root.get("model", {})
    model_data["status_scale"] = model_root.get("status_scale", {})
    model_data["domains"] = model_root.get("domains", [])

    assessment_data = assessment_root

    validate_input(model_data, assessment_data)
    scores = calculate_scores(model_data, assessment_data)
    print_report(scores)

    payload = build_export_payload(model_data, assessment_data, scores)

    if args.export_json:
        export_json(Path(args.export_json), payload)
        print(f"JSON report exported: {args.export_json}")

    if args.export_csv:
        export_csv(Path(args.export_csv), scores)
        print(f"CSV report exported: {args.export_csv}")

    if args.export_jira_csv:
        written_rows = export_jira_csv(
            Path(args.export_jira_csv),
            scores,
            assessment_data,
            min_gap=args.jira_min_gap,
            max_items=args.jira_max_items,
        )
        print(f"Jira CSV exported: {args.export_jira_csv} ({written_rows} rows)")


if __name__ == "__main__":
    main()