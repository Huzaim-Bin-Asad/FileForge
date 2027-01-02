import type { Metadata } from "next";
import type { ReactNode } from "react";
import CodeBlock from "@/components/site/CodeBlock";
import { PageBand, container } from "@/components/site/Section";
import { FormatTag } from "@/components/convert/FormatIcon";
import { ButtonLink } from "@/components/ui/Button";
import { apiExamples, getAppUrl } from "@/lib/apiExamples";
import { CONVERSION_PAIRS } from "@/lib/converters/catalog";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "API documentation | FileForge",
  description: "Submit a document, poll the job and download the converted file over HTTP.",
  alternates: { canonical: "/docs" },
};

const SECTIONS = [
  { id: "authentication", title: "Authentication" },
  { id: "submit", title: "1. Submit a file" },
  { id: "poll", title: "2. Check the job" },
  { id: "download", title: "3. Download the result" },
  { id: "types", title: "Conversion types" },
  { id: "errors", title: "Errors and limits" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

const JOB_EXAMPLE = `{
  "id": "2f9b1c1e-5d0a-4a51-9c55-0f6f0f5f7a10",
  "type": "pdf-word",
  "status": "completed",
  "progress": 100,
  "conversion_id": "8a1c7d42-7a5e-4b0b-8a39-6b1f1e2d3c4b",
  "error": null,
  "created_at": "2026-01-15T09:30:00.000Z",
  "started_at": "2026-01-15T09:30:01.200Z",
  "completed_at": "2026-01-15T09:30:02.050Z",
  "failed_at": null,
  "processing_time_ms": 850
}`;

const STATUSES = [
  ["queued", "Accepted and waiting to start."],
  ["processing", "Being converted now."],
  ["completed", "Done. Use conversion_id to download the result."],
  ["failed", "Couldn’t be converted. error has a code and a message."],
  ["cancelled", "Stopped before it finished."],
];

const ERRORS = [
  ["400", "The file or conversionType is missing, or the two don’t match."],
  ["401", "The API key is missing, wrong or revoked."],
  ["404", "No job or conversion with that id belongs to your key’s account."],
  ["410", "The conversion exists but its file is no longer available."],
  ["413", `The file is larger than ${MAX_UPLOAD_LABEL}.`],
  ["429", "Too many requests. Wait for the number of seconds in Retry-After."],
  ["502 or 503", "Storage or the job queue is unavailable. Try again shortly."],
];

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-hover px-1.5 py-0.5 font-mono text-[0.88em] text-ink">{children}</code>;
}

function DocSection({ id, children }: { id: SectionId; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4 border-t-2 border-ink pt-5 text-[15px] leading-relaxed sm:pt-8 sm:text-base text-ink-muted">
      <h2 id={id} className="type-display scroll-mt-20 text-[1.75rem] sm:scroll-mt-28 sm:text-4xl text-ink">
        {SECTIONS.find((s) => s.id === id)!.title}
      </h2>
      {children}
    </section>
  );
}

function DefinitionTable({ head, rows }: { head: [string, string]; rows: string[][] }) {
  return (
    <table className="w-full text-left text-[15px]">
      <thead>
        <tr className="border-b border-line-strong text-ink">
          <th scope="col" className="w-32 py-2 pr-4 font-semibold">{head[0]}</th>
          <th scope="col" className="py-2 font-semibold">{head[1]}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([key, meaning]) => (
          <tr key={key} className="border-b border-line align-top">
            <th scope="row" className="py-2.5 pr-4 font-mono text-sm font-medium text-ink">{key}</th>
            <td className="py-2.5">{meaning}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function DocsPage() {
  const examples = apiExamples(getAppUrl());

  return (
    <>
      <PageBand
        title="API documentation"
        intro="Conversions run in the background: you submit a file, check the job until it finishes, then download the result."
        action={
          <ButtonLink href="/api-keys" prefetch={false} size="lg">
            Get an API key
          </ButtonLink>
        }
      />
      <div className={cn(container, "grid gap-7 py-9 sm:gap-10 sm:py-20 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-16")}>
        <nav aria-label="On this page" className="hidden lg:block">
          <ul className="sticky top-28 space-y-1">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="flex min-h-9 items-center text-[15px] text-ink-muted underline-offset-3 hover:text-ink hover:underline"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 max-w-4xl space-y-14">
          <DocSection id="authentication">
            <p>
              Send your key with every request, either as <Code>Authorization: Bearer ff_live_…</Code>{" "}
              or as <Code>x-api-key: ff_live_…</Code>. A key can read and convert files as your
              account, so keep it on your server and out of browser code.
            </p>
          </DocSection>

          <DocSection id="submit">
            <p>
              <Code>POST /api/v1/convert</Code> takes multipart form data with two fields:{" "}
              <Code>file</Code> and <Code>conversionType</Code>. It answers <Code>202</Code> with a job
              id.
            </p>
            <CodeBlock title="Submit a file" code={examples.submit} />
          </DocSection>

          <DocSection id="poll">
            <p>
              <Code>GET /api/v1/jobs/:id</Code> returns the job. Check every second or two until its
              status is <Code>completed</Code> or <Code>failed</Code>.
            </p>
            <CodeBlock title="Check a job" code={examples.poll} />
            <CodeBlock title="A finished job" code={JOB_EXAMPLE} />
            <DefinitionTable head={["Status", "Meaning"]} rows={STATUSES} />
          </DocSection>

          <DocSection id="download">
            <p>
              <Code>GET /api/v1/conversions/:id/download</Code> returns the converted file. The id is
              the <Code>conversion_id</Code> from the finished job. The result stays available, here
              and in your history, until you delete it.
            </p>
            <CodeBlock title="Download the result" code={examples.download} />
          </DocSection>

          <DocSection id="types">
            <p>
              Each type works in both directions. The file’s extension decides which: a{" "}
              <Code>.docx</Code> sent as <Code>pdf-word</Code> becomes a PDF. The exception is{" "}
              <Code>image-pdf</Code>, which only makes PDFs, from one <Code>.jpg</Code> or <Code>.png</Code> at a time.
            </p>
            <table className="w-full text-left text-[15px]">
              <thead>
                <tr className="border-b border-line-strong text-ink">
                  <th scope="col" className="py-2 pr-4 font-semibold">conversionType</th>
                  <th scope="col" className="py-2 font-semibold">Converts between</th>
                </tr>
              </thead>
              <tbody>
                {CONVERSION_PAIRS.map((p) => (
                  <tr key={p.type} className="border-b border-line">
                    <th scope="row" className="py-2.5 pr-4 font-mono text-sm font-medium text-ink">{p.type}</th>
                    <td className="py-2.5">
                      <span className="inline-flex items-center gap-2">
                        <FormatTag ext={p.extensions[0]} /> and <FormatTag ext={p.extensions[1]} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DocSection>

          <DocSection id="errors">
            <p>
              Errors come back as JSON with an <Code>error</Code> message.
            </p>
            <DefinitionTable head={["Status", "Why"]} rows={ERRORS} />
            <p>
              Each IP address can submit 30 files, make 120 job checks and download 60 results per
              minute.
            </p>
          </DocSection>
        </div>
      </div>
    </>
  );
}
