# Visual regression

The Chromium desktop suite covers six compositions: empty workspace, a developed
CR3 at Fit, a cropped vertical frame selected from a roll with two CR3 scans,
manual zoom, photo actions, and About. It uses the web production bundle at
1440 × 900. See [test images](../tests/fixtures/README.md).

Run `pnpm test:visual`, then use `pnpm test:visual:report` or inspect
`visual-test-results/` for any actual, expected and diff images. Baselines are
platform-specific. After reviewing the output, create or update an intended
reference with `pnpm test:visual:update --project chromium-desktop --grep '<scene>'`.
