# api/query-limits

## Purpose

Refuse a query deeper than 10 fields or dearer than 10,000 points by Linear's cost model, before it runs.

## Requirements

### Requirement: Depth limit

An operation that nests more than 10 fields deep MUST be refused with the code `QUERY_TOO_DEEP`, carrying its depth and the limit as `depth` and `maxDepth`; exactly 10 deep SHALL run. Each field, including `__typename`, counts one level.

- **Scenario: One level too deep** <!-- accepted -->
  - **GIVEN** a depth limit of 2
  - **WHEN** the query `{ viewer { organization { name } } }` (3 deep) is sent
  - **THEN** it is refused with just `QUERY_TOO_DEEP`, depth 3 and maxDepth 2

### Requirement: Cost limit

An operation that costs more than 10,000 points MUST be refused with the code `QUERY_TOO_COSTLY`, carrying its cost and the limit as `cost` and `maxCost`; exactly 10,000 SHALL run. An operation past both limits MUST be refused with both errors, depth first.

- **Scenario: Too costly** <!-- accepted -->
  - **GIVEN** a cost limit of 10
  - **WHEN** the query `{ teams { id name key } }` (13 points) is sent
  - **THEN** it is refused with just `QUERY_TOO_COSTLY`, cost 13 and maxCost 10
- **Scenario: The schema's cycles followed down** <!-- accepted -->
  - **WHEN** a query follows teams, people, their matrices' Do issues, their assignees' matrices and so on three times over
  - **THEN** it is refused with `QUERY_TOO_DEEP` and then `QUERY_TOO_COSTLY`

### Requirement: Linear's cost model

An operation's cost SHALL be counted the way Linear counts: 0.1 points for a scalar or enum field (and for `__typename`), 1 point for an object field plus what is selected inside it, and a list field multiplying what each item costs by 10 for every level of list, whatever `first` or other arguments it is sent.

- **Scenario: Scalars, objects and lists** <!-- accepted -->
  - **WHEN** `{ today }`, `{ viewer { name } }` and `{ teams { id name } }` are measured
  - **THEN** they cost 0.1, 1.1 and 12 points (10 × 1.2), at depths 1, 2 and 2

### Requirement: Fragments count where they're spread

Fragment spreads and inline fragments SHALL count toward depth and cost as if their selections were written where they are spread, every time they are spread, and a fragment spread many times MUST still be measured quickly.

- **Scenario: Named and inline fragments** <!-- accepted -->
  - **WHEN** `{ ...V } fragment V on Query { viewer { ...N } } fragment N on User { name }` and `{ viewer { ... on User { name } } }` are measured
  - **THEN** each costs 1.1 points at depth 2, the same as `{ viewer { name } }`
- **Scenario: A fragment spread exponentially often** <!-- accepted -->
  - **GIVEN** 20 levels of fragments, each spreading the next four times, the last selecting `today`
  - **WHEN** the query spreading the first is sent
  - **THEN** it is promptly refused with `QUERY_TOO_COSTLY`, counting every spread

### Requirement: Introspection is free

The introspection fields `__schema` and `__type` MUST add nothing to an operation's depth or cost.

- **Scenario: Introspection query** <!-- accepted -->
  - **WHEN** `{ __schema { types { name fields { name } } } }` is measured
  - **THEN** it is depth 0 and cost 0, and runs

### Requirement: Checked before anything runs, on every operation

Every operation SHALL be checked against both limits while it is validated, before any of it runs or calls Linear, whether it came as a query of its own when run locally or by a trusted documentId; every operation the board sends, current or old, MUST sit within both limits.

- **Scenario: Refused when run locally, before running** <!-- accepted -->
  - **GIVEN** the request's host is `localhost`
  - **WHEN** the cyclic teams-people-matrix query is posted as a query of its own
  - **THEN** the answer carries `QUERY_TOO_DEEP` and `QUERY_TOO_COSTLY` and no data, and nothing is asked of Linear
- **Scenario: The board's own operations pass** <!-- accepted -->
  - **WHEN** each stored board operation is measured
  - **THEN** each is at most 10 deep and at most 10,000 points (the deepest about 7, the dearest about 3,000)
