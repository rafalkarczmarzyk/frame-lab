# Electron desktop

`pnpm desktop` runs the live editor. `pnpm desktop:preview` compiles the
renderer and opens it in Electron. Both use a private runtime bundle on macOS.

On macOS arm64, `pnpm desktop:build` produces
`release/FrameLab-darwin-arm64/FrameLab.app`. `pnpm desktop:package` creates
a local ad hoc signed DMG using Finder; use a graphical session.
`pnpm desktop:package:signed` requires `DEVELOPER_ID` identifying an installed
signing certificate. Run `pnpm desktop:compile` then `pnpm desktop:dist` to
create platform CI packages. GitHub Actions collects packages as artifacts.

Electron user data is stored in the OS application-data directory under
`FrameLab`. Desktop settings are in `~/FrameLab/config.json`. The desktop
app stores the imported photos in memory for the current session.
