# Chart Notes for the Unified Demo

This directory records the design rationale for the charts used in the unified
demo. The live page is English; this note is also English so it can be reused in
the final report.

## Current Mainline Charts

| chart id | chart | source data | status |
| --- | --- | --- | --- |
| `race-track` | Recorded training-compute track | `ai_models/notable_ai_models.csv` | implemented |
| `eci-timeline` | ECI over release date with focused CI | `benchmark/epoch_capabilities_index/eci_scores.csv` | implemented |
| `compute-scatter` | Recorded FLOP versus ECI | ECI joined to `ai_models/all_ai_models.csv` | implemented |
| `country-atlas` | Country-anchor bubble map | model, ECI and data-center tables | implemented |
| `lab-compute-intervals` | H100e 5th/median/95th intervals | `ai_chip_users/year_end_by_lab.csv` | implemented |
| `hiring-composition` | Open postings by function | `frontier_lab_hiring_open_roles_by_category.csv` | implemented |
| `math-disclosure` | Global trend and field heatmap | `ai_in_math_res/math_acknowledgment_trends_monthly.csv` | implemented |

See `mainline-charts.md` for rationale and limitations.
