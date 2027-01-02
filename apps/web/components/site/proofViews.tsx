import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * One sample document (a heading, two lines and a table) as it looks in each
 * format, and what the converters really return for it in every direction. If
 * a converter changes, run the sample through it again and update this file.
 */
const TITLE = "Harbour survey";
const LINES = ["Water levels were read at three stations in March.", "All three were higher than last year."];
const TABLE = [
  ["Station", "2025", "2026"],
  ["North pier", "1.42 m", "1.58 m"],
  ["Lock gate", "2.10 m", "2.31 m"],
  ["Old quay", "0.97 m", "1.05 m"],
];
const ROWS = TABLE.map((row) => row.join(" "));
const CELLS = TABLE.flat();
const MD_ROWS = [TABLE[0]!, ["---", "---", "---"], ...TABLE.slice(1)].map((row) => `| ${row.join(" | ")} |`);
const ALIGNED_ROWS = TABLE.map(([a, b, c]) => a!.padEnd(12) + b!.padEnd(8) + c);

/* The app each format opens in. These are pictures of files, so they keep their own colors in any theme. */
const body = "text-[max(0.72rem,2.5cqw)]";
const mono = "font-mono text-[max(0.64rem,2.2cqw)] whitespace-pre-wrap";

function Sheet({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("h-full w-full overflow-hidden bg-white text-[#1b1b1b]", className)}>{children}</div>;
}
const Word = ({ children }: { children: ReactNode }) => (
  <Sheet className={cn(body, "border-t-[1rem] @md:border-t-[1.75rem] border-[#1c5bb8] px-[11%] py-[5%] font-[Calibri,Carlito,sans-serif] leading-[1.6]")}>
    {children}
  </Sheet>
);
const Web = ({ children }: { children: ReactNode }) => (
  <Sheet className={cn(body, "border-t-[1rem] @md:border-t-[1.75rem] border-[#dfe3e6] px-[11%] py-[4%] font-[Times,serif] leading-[1.4]")}>
    {children}
  </Sheet>
);
const Book = ({ children }: { children: ReactNode }) => (
  <Sheet className={cn(body, "bg-[#fbf8f0] px-[13%] py-[6%] font-[Georgia,serif] leading-[1.7]")}>{children}</Sheet>
);
const Slide = ({ children }: { children: ReactNode }) => (
  <Sheet className="grid place-items-center bg-[#d9d4d1] p-[5%]">
    <div className={cn(body, "aspect-video w-full bg-white px-[6%] py-[4%] leading-[1.5] shadow-sm")}>{children}</div>
  </Sheet>
);
const Editor = ({ children }: { children: ReactNode }) => (
  <Sheet className={cn(mono, "bg-[#1f242c] px-[11%] py-[5%] leading-[1.9] text-[#e6e8ec]")}>{children}</Sheet>
);
const Notepad = ({ children }: { children: ReactNode }) => (
  <Sheet className={cn(mono, "px-[11%] py-[5%] leading-[1.8]")}>{children}</Sheet>
);
/** The top of a US Letter page as FileForge typesets it. */
const Page = ({ children }: { children: ReactNode }) => (
  <Sheet className="px-[10%] py-[5%] text-[max(0.66rem,2.05cqw)] leading-[1.35] @md:leading-[1.5] text-[#262626]">{children}</Sheet>
);

function Lines({ lines }: { lines: string[] }) {
  return lines.map((line, i) => <p key={i}>{line || "\u00a0"}</p>);
}
function Heading({ size, children }: { size: string; children: ReactNode }) {
  return <p className={cn("mb-[0.5em] leading-tight font-bold", size)}>{children}</p>;
}
const H1 = "text-[max(1.15rem,4.6cqw)]";

function Table({ ruled, header }: { ruled?: boolean; header?: boolean }) {
  return (
    <table className={cn("mt-[4%] border-collapse text-left", ruled ? "w-full" : "w-3/4")}>
      <tbody>
        {TABLE.map((row, i) => (
          <tr key={i} className={header && i === 0 ? "font-bold" : undefined}>
            {row.map((cell) => (
              <td key={cell} className={cn(ruled ? "border border-[#1b1b1b] px-[3%] py-[1.2%]" : "pr-[3%]")}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A sheet with the table, under any other text the file had. */
function Grid({ above = [], heading, header }: { above?: string[]; heading?: boolean; header?: boolean }) {
  const rows = [...above.map((line) => [line]), ...TABLE];
  const blank = Array.from({ length: 9 - rows.length }, () => ["", "", ""]);
  return (
    <Sheet className={body}>
      <table className="h-full w-full table-fixed border-collapse text-left">
        <tbody>
          <tr className="bg-[#e6ece9] text-center text-[#44524b]">
            {["", "A", "B", "C"].map((c) => (
              <td key={c} className="border border-[#c3cec8] first:w-[10%]">{c}</td>
            ))}
          </tr>
          {[...rows, ...blank].map((row, i) => (
            <tr key={i} className={(heading && i === 0) || (header && row === TABLE[0]) ? "font-bold" : undefined}>
              <td className="border border-[#c3cec8] bg-[#e6ece9] text-center font-normal text-[#44524b]">{i + 1}</td>
              {row.map((cell, j) => (
                <td key={j} colSpan={row.length === 1 ? 3 : 1} className="truncate border border-[#c3cec8] px-[3%]">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  );
}

const rich = (ruled: boolean) => (
  <>
    <Heading size={H1}>{TITLE}</Heading>
    <Lines lines={LINES} />
    <Table ruled={ruled} />
  </>
);
const plain = <Lines lines={[TITLE, ...LINES, ...ROWS]} />;

/** The sample before converting, by extension. */
export const SOURCES: Record<string, ReactNode> = {
  pdf: <Sheet className={cn(body, "px-[10%] py-[6%] leading-relaxed")}>{rich(true)}</Sheet>,
  docx: <Word>{rich(true)}</Word>,
  xlsx: <Grid />,
  pptx: <Slide>{rich(true)}</Slide>,
  epub: <Book>{rich(false)}</Book>,
  html: <Web>{rich(false)}</Web>,
  md: <Editor><Lines lines={[`# ${TITLE}`, "", ...LINES, "", ...MD_ROWS]} /></Editor>,
  txt: (
    <Notepad>
      <Lines lines={[TITLE, "", ...LINES, "", ...ALIGNED_ROWS]} />
    </Notepad>
  ),
};

interface Result {
  view: ReactNode;
  /** The one thing worth noticing. */
  note: string;
}

/** What comes out when one side is PDF, by "from-to". */
const PDF_RESULTS: Record<string, Result> = {
  "pdf-docx": {
    view: <Word>{plain}</Word>,
    note: "The text is yours to edit. The heading’s size and the table’s lines are gone.",
  },
  "pdf-xlsx": { view: <Grid />, note: "The ruled table becomes real cells, with the rest of the text in the rows above." },
  "pdf-pptx": {
    view: <Slide>{plain}</Slide>,
    note: "One slide per page, holding that page’s text. The table is now plain lines.",
  },
  "pdf-epub": {
    view: <Book><Heading size="text-[max(1rem,3.6cqw)]">Page 1</Heading>{plain}</Book>,
    note: "Each page becomes a chapter with its own entry in the contents.",
  },
  "pdf-html": { view: <Web>{plain}</Web>, note: "A bare web page you can style yourself." },
  "pdf-md": {
    view: <Editor>{plain}</Editor>,
    note: "Headings and tables arrive as ordinary text, ready for you to mark up.",
  },
  "pdf-txt": { view: <Notepad>{plain}</Notepad>, note: "Every selectable word, with nothing around it." },
  "docx-pdf": {
    view: <Page><Heading size="text-[max(1.15rem,4.1cqw)]">{TITLE}</Heading><Lines lines={[...LINES, ...CELLS]} /></Page>,
    note: "The heading stays large. Table cells are kept, one to a line.",
  },
  "md-pdf": {
    view: (
      <Page>
        <Heading size="text-[max(1.15rem,4.1cqw)]">{TITLE}</Heading>
        <Lines lines={[LINES.join(" "), MD_ROWS.join(" ")]} />
      </Page>
    ),
    note: "The # becomes a large heading. The table stays as Markdown source.",
  },
  "xlsx-pdf": {
    view: <Page><Heading size="text-[max(0.95rem,2.6cqw)]">Levels</Heading><Lines lines={ROWS} /></Page>,
    note: "The sheet’s name, then one line per row. The cell borders are gone.",
  },
  "pptx-pdf": {
    view: <Page><Heading size="text-[max(1rem,3cqw)]">Slide 1</Heading><Lines lines={[TITLE, ...LINES, ...CELLS]} /></Page>,
    note: "Each slide’s text under its number. Table cells are kept, one to a line.",
  },
  "epub-pdf": {
    view: <Page><Heading size="text-[max(1rem,3cqw)]">{TITLE}</Heading><Lines lines={[TITLE, ...LINES, ...CELLS]} /></Page>,
    note: "The chapter’s title, then its text. Table cells are kept, one to a line.",
  },
  "html-pdf": {
    view: <Page><Lines lines={[TITLE, TITLE, ...LINES, ...CELLS]} /></Page>,
    note: "The page’s title and its text, all one size. Table cells are kept, one to a line.",
  },
  "txt-pdf": {
    view: <Page><Lines lines={[TITLE, "", ...LINES, "", ...ROWS]} /></Page>,
    note: "Your lines on a printable page. Extra spaces close up, so columns stop lining up.",
  },
};

/** The other directions share a converter, so their results differ only by what the source had to give. */
function sharedView(from: string, to: string): ReactNode {
  // A sheet has only its name and its cells; plain text has no heading to recognize.
  const title = from === "xlsx" ? "Levels" : TITLE;
  const isHeading = from !== "txt";
  const lines = from === "xlsx" ? [] : from === "md" ? [LINES.join(" ")] : LINES;
  const separate = from === "docx" || from === "pptx" ? lines.flatMap((line) => [line, ""]) : [...lines, ""];
  const header = from === "md";

  if (to === "xlsx") {
    // Slides and chapters name their sheet, so the title isn't repeated inside it.
    const named = from === "pptx" || from === "epub";
    return <Grid header={header} heading={isHeading && !named} above={named ? lines : [title, ...lines]} />;
  }
  if (to === "md" || to === "txt") {
    const above = [to === "md" && isHeading ? `# ${title}` : title, "", ...(lines.length ? separate : [])];
    return to === "md" ? (
      <Editor><Lines lines={[...above, ...MD_ROWS]} /></Editor>
    ) : (
      <Notepad><Lines lines={[...above, ...ALIGNED_ROWS]} /></Notepad>
    );
  }
  const App = { docx: Word, pptx: Slide, epub: Book, html: Web }[to]!;
  return (
    <App>
      {isHeading ? <Heading size={H1}>{title}</Heading> : <p>{title}</p>}
      <Lines lines={lines} />
      <Table ruled={to !== "epub"} header={header && to !== "pptx"} />
    </App>
  );
}

const SHARED_NOTES: Record<string, string> = {
  "docx-xlsx": "The table lands in real cells, with the rest of the text in the rows above.",
  "docx-pptx": "The heading becomes the slide’s title. A new heading would start a new slide.",
  "docx-epub": "The heading becomes a chapter, with its own entry in the contents.",
  "docx-html": "A real heading and a real table, ready for your own styles.",
  "docx-md": "A real Markdown heading and table.",
  "docx-txt": "Just the words. The table is lined up with spaces.",
  "xlsx-docx": "The sheet’s name becomes a heading over a Word table.",
  "xlsx-pptx": "The sheet’s name becomes the slide’s title. Long tables run on to more slides.",
  "xlsx-epub": "Each sheet becomes a chapter holding its table.",
  "xlsx-html": "The sheet’s name, then a plain HTML table.",
  "xlsx-md": "A Markdown table under the sheet’s name.",
  "xlsx-txt": "The columns are lined up with spaces.",
  "pptx-docx": "The slide’s title becomes a heading, and each slide starts a new page.",
  "pptx-xlsx": "One sheet per slide, named after its title. The table lands in real cells.",
  "pptx-epub": "Each slide becomes a chapter named after its title.",
  "pptx-html": "All the slides on one page, with their titles as headings.",
  "pptx-md": "The slide’s title becomes a Markdown heading, and the table stays a table.",
  "pptx-txt": "The words of every slide, with the table lined up.",
  "epub-docx": "Each chapter starts a new page, with its title as a real Word heading.",
  "epub-xlsx": "One sheet per chapter, named after its title. The table lands in real cells.",
  "epub-pptx": "Each chapter starts a new slide, with its title at the top.",
  "epub-html": "The whole book on one page, with chapter titles as headings.",
  "epub-md": "Chapter titles become Markdown headings, and tables stay tables.",
  "epub-txt": "The whole book as plain words, with the table lined up.",
  "html-docx": "A real Word heading and table, without the page’s styling.",
  "html-xlsx": "The table lands in real cells, with the page’s text in the rows above.",
  "html-pptx": "The heading becomes the slide’s title. A new heading would start a new slide.",
  "html-epub": "The heading becomes a chapter, with its own entry in the contents.",
  "html-md": "The tags become Markdown marks, and the table stays a table.",
  "html-txt": "Just the words, without a tag in sight.",
  "md-docx": "The # becomes a real Word heading, and the table a real Word table.",
  "md-xlsx": "The table lands in real cells, with the rest of the text in the rows above.",
  "md-pptx": "The # becomes the slide’s title. A new heading would start a new slide.",
  "md-epub": "The # becomes a chapter, with its own entry in the contents.",
  "md-html": "Every Markdown mark becomes its HTML tag.",
  "md-txt": "The Markdown marks are gone, and the table is lined up with spaces.",
  "txt-docx": "The columns that lined up become a real Word table.",
  "txt-xlsx": "The columns that lined up land in real cells, and every other line gets a row.",
  "txt-pptx": "The columns that lined up become a table. Longer text runs on to more slides.",
  "txt-epub": "One chapter, named after your file. The columns that lined up become a table.",
  "txt-html": "Your lines as paragraphs, and the columns that lined up as a table.",
  "txt-md": "The columns that lined up become a Markdown table.",
};

export function resultFor(from: string, to: string): Result {
  const pair = `${from}-${to}`;
  return PDF_RESULTS[pair] ?? { view: sharedView(from, to), note: SHARED_NOTES[pair]! };
}
