"""为统一网页版 Demo 生成紧凑 JSON 数据。

脚本只读 data/ 下的 Epoch AI 原始 CSV，不改写原始文件。输出供浏览器直接加载，
避免在前端读取大 CSV 或无关字段。
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = ROOT / "public" / "data"
OUT.mkdir(parents=True, exist_ok=True)


COUNTRY_POINTS = {
    "United States of America": (-98, 39),
    "United States": (-98, 39),
    "China": (104, 35),
    "United Kingdom": (-2, 54),
    "France": (2, 46),
    "Germany": (10, 51),
    "Canada": (-106, 57),
    "South Korea": (128, 36),
    "Japan": (138, 37),
    "United Arab Emirates": (54, 24),
    "Norway": (8, 61),
    "Malaysia": (102, 4),
    "Australia": (134, -25),
    "Finland": (26, 64),
    "Portugal": (-8, 39),
    "Iceland": (-19, 65),
    "Indonesia": (118, -2),
    "Israel": (35, 31),
    "India": (78, 22),
    "Singapore": (104, 1),
    "Netherlands": (5, 52),
    "Switzerland": (8, 47),
    "Russia": (105, 61),
    "Saudi Arabia": (45, 24),
    "Italy": (12, 42),
    "Spain": (-4, 40),
    "Sweden": (15, 62),
    "Denmark": (10, 56),
}

OPEN_GROUP = {
    "Open weights (unrestricted)": "Open weights",
    "Open weights (restricted use)": "Open weights",
    "Open weights (non-commercial)": "Open weights",
    "API access": "Closed weights",
    "Hosted access (no API)": "Closed weights",
    "Unreleased": "Closed weights",
    "Limited access": "Closed weights",
}


def read_csv(relative: str) -> list[dict[str, str]]:
    with (DATA / relative).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def number(value: str | None) -> float | None:
    if value is None or value.strip() == "":
        return None
    try:
        parsed = float(value)
    except ValueError:
        return None
    return parsed if math.isfinite(parsed) else None


def split_unique(value: str | None) -> list[str]:
    if not value:
        return []
    return list(dict.fromkeys(part.strip() for part in value.split(",") if part.strip()))


def country_key(value: str) -> str:
    return "United States" if value == "United States of America" else value


def country_list(value: str | None) -> list[str]:
    return [country_key(country) for country in split_unique(value)]


def file_hash(relative: str) -> str:
    return hashlib.sha256((DATA / relative).read_bytes()).hexdigest()


def race_models() -> list[dict[str, object]]:
    rows = read_csv("ai_models/notable_ai_models.csv")
    models = []
    for row in rows:
        compute = number(row.get("Training compute (FLOP)"))
        date = row.get("Publication date", "")
        if not compute or len(date) < 7 or not date[:4].isdigit():
            continue
        models.append(
            {
                "name": row["Model"],
                "date": date,
                "year": int(date[:4]),
                "compute": compute,
                "params": number(row.get("Parameters")),
                "domain": split_unique(row.get("Domain")),
                "organization": split_unique(row.get("Organization"))[:3],
                "frontier": row.get("Frontier model", "").lower() == "true",
            }
        )
    models.sort(key=lambda item: (item["date"], item["name"]))
    return models


def eci_and_compute() -> list[dict[str, object]]:
    model_by_name = {row["Model"]: row for row in read_csv("ai_models/all_ai_models.csv")}
    records = []
    for row in read_csv("benchmark/epoch_capabilities_index/eci_scores.csv"):
        model = model_by_name.get(row["Model"], {})
        accessibility = row.get("Accessibility group") or OPEN_GROUP.get(model.get("Model accessibility", ""), "Other")
        records.append(
            {
                "name": row["Display name"] or row["Model"],
                "model": row["Model"],
                "date": row["date"],
                "year": int(row["date"][:4]),
                "organization": row.get("Organization") or "Not recorded",
                "country": country_key(row.get("Country (of organization)") or "Not recorded"),
                "access": accessibility,
                "eci": number(row.get("eci")),
                "ciLow": number(row.get("eci_ci_low")),
                "ciHigh": number(row.get("eci_ci_high")),
                "flop": number(model.get("Training compute (FLOP)")),
                "parameters": number(model.get("Parameters")),
            }
        )
    return records


def map_records() -> list[dict[str, object]]:
    countries: dict[str, dict[str, float | str]] = {}

    def ensure(name: str) -> dict[str, float | str]:
        if name not in countries:
            lon, lat = COUNTRY_POINTS.get(name, (0, 0))
            countries[name] = {
                "country": name,
                "lon": lon,
                "lat": lat,
                "models": 0.0,
                "eci": 0.0,
                "centers": 0.0,
                "h100": 0.0,
            }
        return countries[name]

    notable = {row["Model"] for row in read_csv("ai_models/notable_ai_models.csv")}
    for row in read_csv("ai_models/all_ai_models.csv"):
        if not row.get("Publication date"):
            continue
        for country in country_list(row.get("Country (of organization)")):
            if country in COUNTRY_POINTS:
                ensure(country)["models"] = float(ensure(country)["models"]) + 1
                if row["Model"] in notable:
                    ensure(country)["notable"] = float(ensure(country).get("notable", 0.0)) + 1

    for row in read_csv("benchmark/epoch_capabilities_index/eci_scores.csv"):
        value = number(row.get("eci"))
        if value is None:
            continue
        for country in country_list(row.get("Country (of organization)")):
            if country in COUNTRY_POINTS:
                ensure(country)["eci"] = max(float(ensure(country)["eci"]), value)

    for row in read_csv("data_centers/data_centers.csv"):
        value = number(row.get("Current H100 equivalents")) or 0
        for country in country_list(row.get("Country")):
            if country in COUNTRY_POINTS:
                ensure(country)["centers"] = float(ensure(country)["centers"]) + 1
                ensure(country)["h100"] = float(ensure(country)["h100"]) + value

    return sorted(countries.values(), key=lambda item: str(item["country"]))


def lab_compute() -> list[dict[str, object]]:
    rows = []
    for row in read_csv("ai_chip_users/year_end_by_lab.csv"):
        rows.append(
            {
                "lab": row["Lab"],
                "year": int(row["Year"]),
                "p5": number(row.get("h100e_p5")),
                "median": number(row.get("h100e_med")),
                "p95": number(row.get("h100e_p95")),
            }
        )
    return rows


def hiring() -> list[dict[str, object]]:
    grouped: dict[tuple[str, str, str], float] = defaultdict(float)
    for row in read_csv("frontier_lab_hiring/frontier_lab_hiring_open_roles_by_category.csv"):
        category = row["category"]
        if category == "Other":
            continue
        key = (row["date"], row["lab"], category)
        grouped[key] += number(row.get("open_postings")) or 0
    return [
        {"date": date, "lab": lab, "category": category, "openPostings": count}
        for (date, lab, category), count in sorted(grouped.items())
    ]


def math_disclosure() -> dict[str, object]:
    fields = Counter()
    rows = []
    for row in read_csv("ai_in_math_res/math_acknowledgment_trends_monthly.csv"):
        if row["metric"] != "ai_ack_rate":
            continue
        field = row["field"]
        category = row.get("category") or ""
        if category:
            continue
        if row["period"] > "2026-09":
            continue
        numerator = number(row.get("numerator")) or 0
        denominator = number(row.get("denominator")) or 0
        rate = (numerator / denominator * 100) if denominator else None
        rows.append(
            {
                "field": field,
                "population": row["population"],
                "period": row["period"],
                "rate": rate,
                "numerator": numerator,
                "denominator": denominator,
                "partial": row.get("is_partial") == "True",
            }
        )
        fields[field] += 1
    return {"rows": rows, "fields": sorted(fields)}


def write_json(name: str, value: object) -> str:
    path = OUT / name
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text, encoding="utf-8")
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def main() -> None:
    data = {
        "snapshot": "Epoch AI local CSV snapshot, prepared for CSC_51052 demo",
        "raceModels": race_models(),
        "eciModels": eci_and_compute(),
        "mapRecords": map_records(),
        "labCompute": lab_compute(),
        "hiring": hiring(),
        "mathDisclosure": math_disclosure(),
    }
    digest = write_json("demo-data.json", data)
    manifest = {
        "outputs": {"demo-data.json": digest},
        "inputs": {
            "ai_models/notable_ai_models.csv": file_hash("ai_models/notable_ai_models.csv"),
            "ai_models/all_ai_models.csv": file_hash("ai_models/all_ai_models.csv"),
            "benchmark/epoch_capabilities_index/eci_scores.csv": file_hash(
                "benchmark/epoch_capabilities_index/eci_scores.csv"
            ),
            "data_centers/data_centers.csv": file_hash("data_centers/data_centers.csv"),
            "ai_chip_users/year_end_by_lab.csv": file_hash("ai_chip_users/year_end_by_lab.csv"),
            "frontier_lab_hiring/frontier_lab_hiring_open_roles_by_category.csv": file_hash(
                "frontier_lab_hiring/frontier_lab_hiring_open_roles_by_category.csv"
            ),
            "ai_in_math_res/math_acknowledgment_trends_monthly.csv": file_hash(
                "ai_in_math_res/math_acknowledgment_trends_monthly.csv"
            ),
        },
    }
    write_json("manifest.json", manifest)
    print(f"Wrote {OUT / 'demo-data.json'}")


if __name__ == "__main__":
    main()
