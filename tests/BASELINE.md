# Plain-language eval results

Run with `node tests/evalQueries.js` (no npm needed). Queries live in `tests/test-queries.json`.

| Metric | Baseline (9 electives, old engine) | After stemming + synonyms only | Final (15 electives, new data) |
|---|---|---|---|
| Elective top-1 hit rate | 46.7% | 52.0% | 86.7% |
| Elective top-3 hit rate | 49.3% | 54.7% | 98.9% |
| No match (empty result) | 38.7% | 14.7% | 0.0% |
| Program detected correctly | 6.7% | 6.7% | 52.2% |

The baseline and middle columns use the first 75 queries. The final column uses all 90.

The first 75 queries were written before the data, but some new tags were written with them in view, so the
75-query score is optimistic. The last 15 queries were added afterwards and not tuned for. On those alone,
10 of 15 hit top-1 and 14 of 15 hit top-3. Treat that as the more honest estimate.

Known weak spots: queries about reliability ("my app keeps crashing"), loose descriptions of ransomware,
and "vacuum that cleans my house" (robotics) still miss top-1. Typos in elective ranking are not handled.
