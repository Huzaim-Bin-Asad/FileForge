# FileForge

FileForge is a file conversion tool for everyday document formats — PDF, Word, Excel, PowerPoint, EPUB, Markdown, HTML, and plain text — built as a fast, no-frills web app.

Drop in a file, pick a target format, and get a converted copy back. Conversions currently run in-app (no third-party upload service), which keeps things quick and keeps your files private.

## Supported conversions

| Conversion       | Directions |
| ---------------- | ---------- |
| PDF ↔ Word       | Both       |
| PDF ↔ Excel      | Both       |
| PDF ↔ PowerPoint | Both       |
| PDF ↔ EPUB       | Both       |
| PDF ↔ HTML       | Both       |
| PDF ↔ Markdown   | Both       |
| PDF ↔ Text       | Both       |
| Word ↔ Markdown  | Both       |

Files can be up to 4 MB. Text and basic structure carry over; page layout, images and scanned pages do not. Each converter's page under `/tools` says what to expect.

## Preview and editing

Pressing Convert on the site opens a preview of the result in its own window (`/preview`), where the text, lists and tables can be changed before downloading. The browser sends back only the changes, and the server applies them to a fresh read of the file (`apps/web/lib/converters/edits.ts`). The file reaches that window through IndexedDB, never a link (`apps/web/lib/preview/store.ts`). PDFs don't record headings, lists or tables, so those are worked out from text size, weight and position (`pdfLayout.ts`). Very long documents are previewed in part and converted whole. The public API converts without a preview.

## Styles and templates

Excel, Word, PDF, PowerPoint, HTML and EPUB output can be styled: fonts, colors, tables and page setup. Anyone can use a ready-made style. Customizing one, saving templates, and copying the look of an existing Excel, Word or PowerPoint file need an account. Markdown and text have no styling, and the public API always returns plain output.

The settings and ready-made styles are in `apps/web/lib/converters/style.ts`. Saved templates need the `templates` table, so run `pnpm db:migrate` in `apps/web` before deploying.

## Project structure

This is a [Turborepo](https://turborepo.dev/) monorepo managed with pnpm workspaces.

```
apps/
  web/                 Next.js app: site, workspace, API and converters
packages/
  ui/                  shared React component library
  eslint-config/       shared ESLint configs
  typescript-config/   shared tsconfig presets
```

Converters are in `apps/web/lib/converters`, and the converter UI is in `apps/web/components/convert`. See [STATUS.md](apps/web/STATUS.md) for open work and [DEPLOYMENT.md](apps/web/DEPLOYMENT.md) for environment variables and deployment.

## Getting started

Requires Node 18+ and [pnpm](https://pnpm.io/).

```sh
pnpm install
pnpm dev
```

This starts the `web` app in development mode (via Turborepo).

Other useful commands, run from the repo root:

```sh
pnpm build         # build all apps/packages
pnpm lint          # lint all apps/packages
pnpm check-types   # typecheck all apps/packages
pnpm format        # format the codebase with Prettier
```

## Tech stack

- [Next.js](https://nextjs.org/) + React 19
- [Turborepo](https://turborepo.dev/) for monorepo task orchestration
- [pdf-lib](https://github.com/Hopding/pdf-lib) / [pdf-parse](https://www.npmjs.com/package/pdf-parse) for PDF generation and text extraction
- [docx](https://github.com/dolanmiu/docx) / [mammoth](https://github.com/mwilliamson/mammoth.js) for Word document conversion
- [exceljs](https://github.com/exceljs/exceljs) for Excel document conversion
- [pptxgenjs](https://gitbrent.github.io/PptxGenJS/) / [jszip](https://stuk.github.io/jszip/) for PowerPoint document conversion
- Tailwind CSS for styling

## Contributing

This project is under active development — expect rough edges. Issues and PRs are welcome.
