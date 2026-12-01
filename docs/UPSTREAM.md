# Upstream provenance

FrameLab is based on the tracked FrameNote source tree at commit
[`f7a545ddcff2ed6b55d41d63bfb9d8a5c2ed9f5c`](https://github.com/rafalkarczmarzyk/frame-note/tree/f7a545ddcff2ed6b55d41d63bfb9d8a5c2ed9f5c).
The source working tree was clean at the time of import.

FrameLab retains FrameNote's pnpm workspace, React and Electron stack, local
JPEG/PNG decoder, film roll, viewport geometry, view memory and zoom controls,
shared UI and Storybook, packaging tools, and licensing notices. The shared
code lives in this workspace. The initial renderer exposes the photo session,
Navigator, and an export placeholder. Existing caption-related source, unit
tests, and component examples are retained for reuse within the design system.
