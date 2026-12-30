# Visual regression

The Chromium desktop suite captures six compositions at 1440 × 900 using the
web production bundle.

| Scene              | Visible state                                         |
| ------------------ | ----------------------------------------------------- |
| Start screen       | Create roll, Open roll and an empty Recent rolls list |
| One frame at Fit   | Developed CR3 in the editor                           |
| Portrait in a roll | Cropped frame selected in the film strip              |
| Manual zoom        | Frame at 100% with its Navigator                      |
| Roll setup         | Two developed thumbnails and a sampled film base      |
| About              | FrameLab branding and project links                   |

Run `pnpm test:visual` when visual verification is requested. Review
`pnpm test:visual:report` or `visual-test-results/` for the expected, actual and
diff images. The repository has no current visual baselines. Review all six
candidate images on macOS at this viewport before establishing references.
Baselines are platform-specific. After approval, create or update each selected
reference with `pnpm test:visual:update --project chromium-desktop --grep '<scene>'`.

The CR3 export overview is attached to the functional E2E report for review.
`e2e/photo-export.spec.ts-snapshots/park-export.png` is the historical export
reference for the previous conversion workflow.
