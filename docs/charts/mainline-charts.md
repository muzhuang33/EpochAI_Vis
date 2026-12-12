# Mainline Chart Rationale

## Shared Design

The demo uses a single dark scientific visual system: deep blue-black canvas,
subtle panel borders, high-contrast warm white text, cyan for primary
interaction and amber for selection. Numerical labels use tabular figures to
avoid jitter during interaction.

The main story deliberately keeps each section narrow: one question, one main
visual encoding, one conclusion, and one limitation. Advanced filters and export
tools are reserved for later Explore work so the default story remains readable.

## Race Track

Data comes from `notable_ai_models.csv`, filtered to models with positive
recorded training compute. Horizontal position is log training FLOP; vertical
lanes encode parameter-count bands. Color encodes one displayed domain. Frontier
models receive an amber outline.

The chart introduces the historical scale of training compute. It does not rank
capability, and horizontal spacing is a presentation scale rather than a direct
distance ratio.

## ECI Timeline and Compute Scatter

The ECI timeline uses the 274 ECI records. Points encode model release date and
ECI, with shape for accessibility group. Open and closed-weight frontiers are
computed as cumulative maxima over release time. Confidence intervals are drawn
on focus or through the `Show all CI` control, using `eci_ci_low` and
`eci_ci_high`.

The compute scatter joins ECI records to `all_ai_models.csv` by exact model name.
Only records with positive training FLOP are plotted. The comparison band around
a selected model shows 0.5x to 2x FLOP; the side panel lists close peers within
1.25x FLOP and parameters when both inputs are available.

Both views preserve missing values as missing. ECI is an index, not a percent,
and peer differences are point-estimate comparisons rather than causal claims.

## Country Atlas

The atlas aggregates country-level views for model releases, highest ECI and
data-center H100 equivalents. The current implementation uses country anchors
for a compact first pass rather than facility coordinates. Additive metrics use
bubble area; ECI uses equal-size colored dots.

This chart compares geography across different data meanings. Model countries
are organization locations, while data-center countries are facility locations.
They should not be merged into a compute-flow map.

## Lab Compute Intervals

The lab compute chart uses `year_end_by_lab.csv` and displays the 5th percentile,
median and 95th percentile H100e estimates on a log scale. Interval lines are
used instead of zero-based bars because the values are uncertainty intervals,
not measured totals.

The view highlights growth and uncertainty at the same time. It should not be
used to produce precise lab rankings when intervals overlap.

## Hiring Composition

OpenAI and Anthropic job postings are grouped into five high-level categories:
Research, Compute, Product, Go-to-market and Corporate. The first-pass chart
uses synchronized stacked areas and can toggle between absolute counts and
shares.

The chart describes open advertisements, not hires or headcount. A future pass
should add the planned 7-day moving average while preserving raw counts in the
tooltip.

## Math Disclosure

The disclosure view uses `ai_ack_rate`, `population=all`, the `math` global row
and 18 math subfields through 2026-09. The global line uses its own denominator;
field heatmap cells use their own numerator and denominator. A dark-background
sequential ramp maps higher disclosure rates to brighter colors, while missing
cells remain visually distinct.

Disclosure is not total AI use. Lack of disclosure is not proof of no use, and
global rates are not averages of the field rates.
