# JOKER 2 — 100-team coefficient and data-processing line

JOKER 2 is a parallel line in ZLATKO AI MODE. It has a planned organization of 100 operational teams. Each team has one chief and ten groups of ten logical workers. The numbers describe the design; they do not mean that separate workers, computers, crawlers, or autonomous agents are already running.

## System totals

- Operational AI teams: 100.
- Chiefs per team: 1.
- Groups per team: 10.
- Workers per group: 10.
- Workers per team: 100.
- Total chiefs: 100.
- Total workers: 10,000.
- Total positions including chiefs: 10,100.
- Parliament votes: 100.
- Value per vote: 1%.
- Total vote allocation: 100%.

## Ten groups and their responsibilities in each team

1. **Group 1 — exact coefficient 2 (10 workers).** Handles coefficient exactly equal to 2 as its own boundary category so it is not double-counted.
2. **Group 2 — coefficient greater than 2 and less than 5 (10 workers).** Classifies values in (2, 5).
3. **Group 3 — coefficient from 5 to less than 10 (10 workers).** Classifies values in [5, 10).
4. **Group 4 — coefficient from 10 to less than 20 (10 workers).** Classifies values in [10, 20).
5. **Group 5 — coefficient from 20 through 30 (10 workers).** Classifies values in [20, 30], including exactly 20 and exactly 30.
6. **Group 6 — coefficient greater than 30 (10 workers).** Classifies values strictly above 30.
7. **Group 7 — FLASTER data diggers (10 workers).** This group is attached like a persistent “flaster” to each of the 100 teams. All ten workers are assigned to dig/search for available team data, match data, and coefficient data from configured sources; record source and timestamp; detect changes, duplicates, and missing fields; and forward raw records to Groups 8–10 and the relevant coefficient group. Actual automatic web scraping only runs when a real source/connector or crawler is configured; the group definition alone does not create a live crawler.
8. **Group 8 — team data (10 workers).** Normalizes team names and identifiers, matches equivalent team records, and flags duplicates or inconsistent data.
9. **Group 9 — match data (10 workers).** Organizes match identifiers, home/away teams, dates/times, and available markets/coefficients. It does not invent missing match data.
10. **Group 10 — processing and control (10 workers).** Combines outputs, checks completeness and duplicates, verifies coefficient boundaries, excludes invalid values, and prepares a report for the team chief.

## Team chief

Each chief coordinates the ten groups, assigns work, tracks completion, reviews conflicts and missing data, prevents duplicate counting, and sends the checked report to the central system/Parliament. A task with missing input must be marked incomplete rather than falsely marked successful.

## Coefficient boundaries

- Exactly 2 → Group 1.
- Greater than 2 and less than 5 → Group 2.
- Exactly 5 and less than 10 → Group 3.
- Exactly 10 and less than 20 → Group 4.
- From 20 through 30, inclusive → Group 5.
- Greater than 30 → Group 6.
- Values below 2, non-numeric values, NaN, and positive/negative infinity are excluded.

The original wording “up to 2” and “2 to 5” overlaps at 2. For implementation, this specification assigns exactly 2 to Group 1 and uses greater than 2 for Group 2, preventing double-counting while retaining the rule that values below 2 are excluded.

## Implementation status and cost

The current PLUTON UI imports match data and classifies coefficients locally. It does not automatically fetch live SportLife data, provision 10,000 independent workers, or call an external AI provider. The architecture is designed to run in local mode without provider API charges; this does not imply that any external infrastructure is deployed.
