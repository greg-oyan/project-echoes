# Project Echoes public explorer

A read-only reference browser for the 24 licensed UBS benchmark links. It
contains no scripture quotations, passage text, machine scores, or private
corpus data. A known link here is a curated reference pair, not proof of
quotation, dependence, or authorial intent.

## Run locally

From the repository root:

~~~sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory app
~~~

Open [Public explorer](http://127.0.0.1:4173/public_explorer/). The navigation
links to the [review console](../review_console/index.html), and the review
console links back. Use search to filter the published passages, then choose
a passage to see its links in either direction. **Export JSON** and **Export
CSV** download only the currently visible links, with their publication
status and the attribution for known links.

No account, API key, backend, browser runtime dependencies, or internet
connection is required on loopback. Keep the local server running. Already
loaded links can be searched and exported even if the browser goes offline.
Running locally costs $0/month in new services; no hosting or deployment is
configured.

## Data and candidate approval

The default view loads only `data/published_links.json`. On loopback,
**Preview proposed candidates locally** can fetch `data/public_links.json`
and show sample placeholders with a distinct badge. The toggle starts off
on every page load and is unavailable on non-loopback hosts. Preview exports
are named separately and mark every proposed row as unpublished. The
placeholders reuse reference labels to illustrate the interface; they are
not derived from or representative of the frozen discovery results.

If Greg approves a static release, allowlist only the explorer's HTML, CSS,
JS and `data/published_links.json`, and verify where the review-console link
should lead. Do not publish `data/public_links.json` or serve the whole local
app folder as a public site. The localhost toggle is a display safeguard,
not access control for files on a static host. No production candidates may
be published without Greg's approval and source-specific release review.

The UBS data is the **UBS Parallel Passage Database, copyright 2023 United
Bible Societies**, from the
[pinned upstream commit](https://github.com/ubsicap/ubs-open-license/tree/3a6edd8212df2e1189037ad39687726990c80d56).
Project Echoes selected 24 unordered reference pairs, omitted biblical text
and UBS word-match strings, and projected only the two references into the
explorer. The adapted references and further shared adaptations are licensed
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
See the [benchmark notice](../../data/benchmarks/POSITIVE_CONTROLS_NOTICE.md)
and the [source licensing determination](../../docs/data-licensing.md#ubs-reference-only-positive-control-determination).
This license applies to the reference adaptation, not to the explorer
software or independently governed materials.

To regenerate or check the datasets against the exact pinned CSV, run from the
repository root:

~~~sh
python3 app/public_explorer/generate_data.py
python3 app/public_explorer/generate_data.py --check
~~~

The generator does not retrieve sources or rerun the discovery pipeline.

## Browser checks

With the `app/` test dependencies and Playwright Chromium installed, run
`cd app && npx playwright test`. The explorer tests assert the public and
local-preview behavior, run axe, measure mobile time to readable links,
and capture reference-only screenshots at 1440px and 390px wide.
