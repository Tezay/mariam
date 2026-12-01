# Third-party notices

Mariam ships third-party components under their own licences. This file lists those that are
not plain code dependencies, and where each licence travels with the software.

## Fonts

| Font | Licence | Copyright | Shipped at |
|---|---|---|---|
| [Inter](https://github.com/rsms/inter), through [`@fontsource-variable/inter`](https://fontsource.org/fonts/inter) | SIL Open Font License 1.1 | © 2016 The Inter Project Authors | `/licenses/Inter-OFL.txt` in the frontend image ([source](client/public/licenses/Inter-OFL.txt)) |
| [Inter](https://github.com/rsms/inter) 4.1, static TTF, for the PDFs the API prints | SIL Open Font License 1.1 | © 2016 The Inter Project Authors | `app/data/fonts/` in the backend image ([source](server/app/data/fonts/Inter-OFL.txt)) |
| [Fugaz One](https://fonts.google.com/specimen/Fugaz+One), for the PDFs the API prints | SIL Open Font License 1.1, Reserved Font Name "Fugaz One" | © 2011 LatinoType Limitada | `app/data/fonts/` in the backend image ([source](server/app/data/fonts/FugazOne-OFL.txt)) |
| [Climate Crisis](https://github.com/dancoull/ClimateCrisis), its default instance cut to Latin glyphs, for the PDFs the API prints | SIL Open Font License 1.1 | © 2020 The Climate Crisis Project Authors | `app/data/fonts/` in the backend image ([source](server/app/data/fonts/ClimateCrisis-OFL.txt)) |

## Code dependencies

- **Frontend**: the packages bundled into the JavaScript are listed with their licence texts in
  `/licenses/third-party.txt`, generated at each build.
- **Backend**: the packages listed in `server/pyproject.toml` and pinned by `server/uv.lock`. Each
  installed package keeps its licence files in the image's `site-packages`.
