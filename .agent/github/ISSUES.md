# Issue standards

- **Title:** one line, concise, capital first letter, no full stop. Describe the symptom or feature clearly, e.g. "Render fenced code blocks in MCQ/MSQ options".
- **Check duplicates first:** run `gh issue list --search "<keywords>"` before opening a new issue.
- **Labels (from repo labels — at least 3 required per issue, priority is mandatory):**
  - **Priority (mandatory, pick one):** `priority: high`, `priority: medium`, `priority: low`
  - **Type:** `bug`, `enhancement`, `documentation`, `accessibility`, `question`, `wontfix`, `duplicate`, `invalid`
  - **Scope / size:** `major-feature`, `minor-feature`, `future-feature`, `good first issue`, `help wanted`
- **Target branch:** note which branch the work belongs on (`fixes`, `feats`, or `cosmetic` per `AGENTS.md`, Branches).
- **Assignee:** assign to `@me` or the relevant owner (e.g. `slyofzero`) when known.

## Bug template

```markdown
## Problem
<!-- What is broken or behaving unexpectedly -->

## Expected
<!-- What should happen instead -->

## Actual
<!-- What currently happens -->

## Repro Steps
1. ...
2. ...

## Context
- **Target branch:** `fixes`
<!-- Screenshots, affected components, or notes -->
```

## Feature template

```markdown
## Motivation
<!-- Why this is needed -->

## Proposed Approach
<!-- High-level shape of the solution -->

## Context
- **Target branch:** `feats` (or `cosmetic`)
```
