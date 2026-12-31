# Project Echoes

A research toolkit that compares Bible passages in Hebrew, Aramaic and Greek to find possible connections between them.

**See it live:** https://greg-oyan.github.io/project-echoes/

![The Project Echoes site: the Bible drawn as a line of verses, with the pairs the engine found arcing below it](docs/site-screenshot.jpg)

The site unrolls the whole Bible as a scroll of 31,156 verses and lets you read all 2,060 pairs the final run kept. Most turned out to be the Bible's refrains: the set phrases it uses to open a prophecy, title a psalm or change speakers.

## What it does

- Compares passages in Hebrew, Aramaic and Greek using preregistered methods.
- Tests the methods first on connections scholars already know.
- Records the shared textual evidence behind each candidate.
- Publishes its results as a [public site](site/), and includes two local browser tools: the [Public Explorer](app/public_explorer/) for known reference pairs and the [Review Console](app/review_console/) for reviewing candidate pairs.

## Why it matters

It was tested first on connections scholars already know, with its settings fixed in advance, so its suggestions can be checked. The computing is finished. Expert review of the results is not, and no new discovery is claimed.

## Status

The completed `final-discovery-v1` run is frozen. The command-line toolkit and both local browser tools work. The quality gate passed 1,212 tests without local corpus data.

Expert human review is incomplete. The full corpus and private research outputs are not included in this checkout. The public site shows references, scores and public-domain text only ([decision record](docs/decisions/0028-publish-the-final-discovery-pairs.md)).

## Run it locally

From the repository root, use [uv](https://docs.astral.sh/uv/) to set up the command-line toolkit and run its checks:

```bash
uv sync --locked
uv run echoes --help
uv run echoes list-sources
make quality
```

To open the public site locally, run `python3 -m http.server 4174 --directory site`. To open the other browser tools, start a local server from the repository root:

```bash
python3 -m http.server 4173 --bind 127.0.0.1 --directory app
```

Open the [Public Explorer](http://127.0.0.1:4173/public_explorer/) or [Review Console](http://127.0.0.1:4173/review_console/).

## Limits, credits and license

Tier A candidates met statistical criteria; Tier B candidates are exploratory. Neither tier establishes novelty, literary dependence, or authorial intent. Follow the source-specific terms: permission to process a source is not permission to publish it.

[Master plan](docs/master-plan.md) · [Data licensing](docs/data-licensing.md) · [Limitations](docs/limitations.md) · [Operational history](docs/operational-history.md) · [Previous README](docs/readme-archive.md)

<a name="governance-validation"></a>
<a name="macula-hebrew-workflow"></a>
<a name="passage-workflow"></a>
<a name="known-link-benchmark-workflow"></a>
<a name="run-manifests"></a>
<a name="data-policy"></a>

The operational history includes the detailed CLI workflows.

Created by: [Greg Oyan](https://greg-oyan.github.io/) · [Citation](CITATION.cff). The repository's software and documentation license is [pending](LICENSE).
