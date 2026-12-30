# Caption Studio fonts

Bundled so exported captions look the same on every host (FFmpeg/libass reads
the font files in the parent folder via `fontsdir`; the non-font files live
here so libass does not try to parse them). All three families are Silver Open
Font License 1.1; the license texts sit in this folder.

| Family | Files | Source | License |
|---|---|---|---|
| Geist | `Geist-Regular.ttf`, `Geist-Bold.ttf`, `Geist-Italic.ttf` | [vercel/geist-font](https://github.com/vercel/geist-font/tree/main/fonts/Geist/ttf) | SIL OFL 1.1 (`OFL-Geist.txt`) |
| Instrument Serif | `InstrumentSerif-Regular.ttf`, `InstrumentSerif-Italic.ttf` | [Google Fonts — Instrument Serif](https://github.com/google/fonts/tree/main/ofl/instrumentserif) | SIL OFL 1.1 (`OFL-InstrumentSerif.txt`) |
| Bebas Neue | `BebasNeue-Regular.ttf` | [Google Fonts — Bebas Neue](https://github.com/google/fonts/tree/main/ofl/bebasneue) | SIL OFL 1.1 (`OFL-BebasNeue.txt`) |

Geist is the product's UI face; Instrument Serif is its display face. Bebas
Neue is included as an optional high-impact caption face. The web preview uses
the same family names already declared in `app/globals.css`, plus a local
`@font-face` for Bebas Neue.
