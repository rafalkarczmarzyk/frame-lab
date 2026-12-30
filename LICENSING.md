# FrameLab licensing

Copyright (c) 2026 Rafał Karczmarzyk.

FrameLab's software source code, including code derived from FrameNote (see [upstream provenance](docs/UPSTREAM.md)), build scripts, configuration and
documentation are licensed under **GNU GPL version 3 or, at your option, any
later version** (`GPL-3.0-or-later`). See [LICENSE](LICENSE) for the unmodified
license text. This declaration also covers original files whose formats do not
support comments. It does not replace third-party notices or the exceptions below.

You may use, modify and redistribute the software, including commercially, under
the GPL. It comes WITHOUT ANY WARRANTY, including implied warranties of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.

## Photographs and other assets

The software license does **not** grant rights to photographs or other artwork.

- `public/images/*.jpg`: copyright Rafał Karczmarzyk;
  governed by [the separate photograph terms](licenses/PHOTOGRAPHS.txt).
  Screenshots and test baselines containing these photographs retain those terms
  for the photographic content. The included photographs are not freely licensed.
- `tests/fixtures/negative-scans/`: photographs and derived previews included
  with permission for use in this public repository, including their photographic
  content in test references such as the E2E export PNG. The software license
  does not grant further rights to the photographs.
- `tests/fixtures/synthetic-cfa.dng` and `tests/fixtures/synthetic-film-base.dng`: generated test images covered by the repository license.
- `public/fonts/**`: SIL Open Font License 1.1; retain the supplied OFL.txt files.
  Montserrat from Fontsource retains its own OFL and copyright notices.
- Third-party dependencies retain their original licenses. Build-generated
  `legal/THIRD_PARTY_NOTICES.txt` contains their notices and complete license texts,
  including the Feather notices within Lucide. Bundled Electron/Chromium retains
  its additional license files; the Electron npm license alone does not cover it.
- `packages/editor/src/components/brand/github-mark.tsx`: GitHub mark from
  Primer Octicons, MIT license; see `licenses/third-party/octicons-LICENSE.txt`.
  Its notice is included in build-generated third-party notices.
- Other artwork and brand assets outside the font directory, including `canon.svg`,
  FrameLab and inherited FrameNote logo/icon files, `rt.png` and custom vector artwork:
  excluded from the blanket software license. No additional rights are granted
  here; their ownership and redistribution terms have not been established by
  this licensing task. Existing third-party rights and trademarks remain intact.
  The logotype and Canon asset were expressly excluded from further review.

The code is open source; this repository and its builds also contain assets with
separate restrictions. Do not describe every bundled asset as GPL or freely licensed.
Redistributors may need to replace or obtain permission for excluded assets.

Your own photographs, presets, text and exported images do not become GPL merely
because you process them with FrameLab. Rights to third-party material you insert
in an image remain subject to that material's own terms.

## Source for downloadable builds

New release downloads must include `FrameLab-<version>-source.tar.gz` alongside
the binaries, with matching checksums. It contains the tagged project, build
instructions, bundled JavaScript dependencies and pinned upstream source archives.
See [source distribution](docs/SOURCE_DISTRIBUTION.md). A missing required source
or notice fails release preparation; do not publish incomplete downloads.

This change does not rewrite historical commits or license old release artifacts
retroactively. Published archives and tags remain unchanged.

## Upstream notices and source overrides

Desktop bundles include LibRaw's `dcraw_emu` and `raw-identify` tools in their
`libraw` resources directory, alongside the copyright, license texts and
pinned upstream URL. The macOS and Windows binaries come from LibRaw's
archives, and Linux tools are built from the pinned source archive. Include
the corresponding source when preparing downloadable desktop releases.
The same directory includes the Microsoft Visual C++ runtime provenance in
Windows packages, and the distribution copyright notices for the bundled
JPEG, Little CMS and zlib libraries in Linux packages.

`licenses/third-party/react-remove-scroll-bar-LICENSE.txt` supplies the MIT text
for react-remove-scroll-bar 2.3.8, whose npm package omits a LICENSE file.
Its package.json and README explicitly declare MIT. The full notice is preserved
from upstream commit `7301c160fda44cb8cf2b9fdfde61efad35736196`, where the author
added LICENSE. Recheck this fallback when upgrading.

Two npm gitHead commits are no longer downloadable. `licenses/source-overrides.json`
pins available upstream commits for react-remove-scroll-bar and react-style-singleton.
Source preparation verifies that their TypeScript modules reproduce the published
ES2019 JavaScript after parsing and normalizing formatting and comments; a mismatch
blocks the source archive. No unrelated current branch is substituted.
