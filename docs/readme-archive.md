> This is the archived previous README; its relative links are written from the repository root.

# Project Echoes

Project contributor [Greg Oyan](https://greg-oyan.github.io/) · [Citation](CITATION.cff)

Project Echoes is a research toolkit for comparing Bible passages in Hebrew,
Aramaic, and Greek. It checks whether its methods can recover known links
between passages, then identifies other pairs for people to review. It records
the evidence behind each candidate so a reviewer can check why it appeared.

It is for biblical studies researchers, reviewers, and developers who want to
inspect or reproduce the methods. It runs from the command line.

## Requirements and setup

Open a terminal in the repository. You need Git and
[`uv`](https://docs.astral.sh/uv/), which can install Python 3.12 for you.

```bash
uv sync --locked
uv run echoes --help
uv run echoes list-sources
```

Listing sources reads the catalog; it does not download any texts. To work
with the full corpus, follow the approved local acquisition and validation
steps in the [operational history](docs/operational-history.md).

## Quality gate

Use these checks to test the code and build the package. The normal test suite
does not require a local copy of the full corpus.

```bash
make quality
uv build
uv --preview-features audit-command audit --locked --no-dev --no-group models
```

The audit checks core production dependencies. It does not cover development
tools or the separately pinned research model runtime.

## Limits

- The completed `final-discovery-v1` run is frozen. Its settings, scores, and
  thresholds are not changed by maintenance to the tooling or documentation.
- The full corpus and private research outputs are not included in this
  checkout. Corpus workflows require approved source files acquired locally.
- The run's Tier A candidates met statistical criteria. Its Tier B candidates
  are exploratory. Human review is incomplete; neither tier establishes
  novelty, literary dependence, or authorial intent.
- Permission to access or process a source is not permission to publish it.
  Follow the source-specific terms and keep restricted data and private
  results out of Git. The repository's software and documentation license is
  still pending.

## Governing documents

- [Master plan](docs/master-plan.md) — research scope and acceptance criteria.
- [Data licensing](docs/data-licensing.md) — what can be processed or shared.
- [Limitations](docs/limitations.md) — what the results can and cannot show.
- [Operational history](docs/operational-history.md) — milestones, closeout records, and detailed commands.

For the detailed CLI workflows, see:

- <a name="governance-validation"></a>[Governance validation](docs/operational-history.md#governance-validation)
- <a name="macula-hebrew-workflow"></a>[MACULA Hebrew workflow](docs/operational-history.md#macula-hebrew-workflow)
- <a name="passage-workflow"></a>[Passage workflow](docs/operational-history.md#passage-workflow)
- <a name="known-link-benchmark-workflow"></a>[Known-link benchmark workflow](docs/operational-history.md#known-link-benchmark-workflow)
- <a name="run-manifests"></a>[Run manifests](docs/operational-history.md#run-manifests)
- <a name="data-policy"></a>[Data policy](docs/operational-history.md#data-policy)
