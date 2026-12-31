# Project Echoes

A research toolkit that compares Bible passages in Hebrew, Aramaic and Greek to find possible connections between them.

**See it live:** https://greg-oyan.github.io/project-echoes/

![The Project Echoes site: the Bible drawn as a line of verses, with the pairs the engine found arcing below it](docs/site-screenshot.jpg)

The site unrolls the whole Bible as a scroll of 31,156 verses and lets you read all 2,060 pairs the final run kept. Most turned out to be the Bible's refrains: the set phrases it uses to open a prophecy, title a psalm or change speakers.

A second, separate search then compared the New Testament with the Greek Old Testament, by wording and by meaning. It found known links more often than wording alone did, and three unreviewed leads worth a specialist's attention, among them [2 Peter 2:22 and the death of King Ahab](https://greg-oyan.github.io/project-echoes/#link=2PE.2.22_1KI.22.38). See [the experiment](experiments/between_testaments/).

## Look up a verse

[![The lookup page for Matthew 12:5: arcs over the whole Bible, the verse, and its ten closest verses in the Old Testament](docs/lookup-screenshot.jpg)](https://greg-oyan.github.io/project-echoes/verse/#MAT.12.5)

[Type any verse](https://greg-oyan.github.io/project-echoes/verse/) of the New Testament to see its ten closest verses in the Old, with the Greek words they share and whether anyone has linked them before: on a public list, on a list of quotations, or in 24 commentaries and reference works. It works from the Old Testament side too. A computer ranked these, and almost none have been checked.

**Do you read Greek?** The [review page](https://greg-oyan.github.io/project-echoes/review/) shows 46 pairs one at a time and asks what you think before it tells you what the computer made of them.

## What it does

- Compares passages in Hebrew, Aramaic and Greek using preregistered methods.
- Tests the methods first on connections scholars already know.
- Records the shared textual evidence behind each candidate.
- Publishes its results as a [public site](site/), and includes two local browser tools: the [Public Explorer](app/public_explorer/) for known reference pairs and the [Review Console](app/review_console/) for reviewing candidate pairs.

## Why it matters

It was tested first on connections scholars already know, with its settings fixed in advance, so its suggestions can be checked. The computing is finished. Expert review of the results is not, and no new discovery is claimed.

## Status

The completed `final-discovery-v1` run is frozen. The command-line toolkit and both local browser tools work. The quality gate passed 1,238 tests without local corpus data.

Expert human review is incomplete. The full corpus and private research outputs are not included in this checkout. The public site shows references, scores and openly licensed text only ([pairs](docs/decisions/0028-publish-the-final-discovery-pairs.md), [links between the Testaments](docs/decisions/0029-explore-links-between-the-testaments.md), [verse lookup](docs/decisions/0030-publish-the-verse-lookup.md)).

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

Created by: [Greg Oyan](https://greg-oyan.github.io/) · [Citation](CITATION.cff). The code is under the [MIT license](LICENSE). The writing and results are under CC BY 4.0, and some data files under CC BY-SA 4.0: [which covers what](LICENSE-CONTENT.md).
