import { redirect } from "next/navigation";
import QuickConvert from "@/components/convert/QuickConvert";
import CodeBlock from "@/components/site/CodeBlock";
import Faq from "@/components/site/Faq";
import FormatRibbon from "@/components/site/FormatRibbon";
import { Section } from "@/components/site/Section";
import ToolDirectory from "@/components/site/ToolDirectory";
import { ButtonLink } from "@/components/ui/Button";
import { getSessionUser } from "@/lib/auth/session";
import { apiExamples, getAppUrl } from "@/lib/apiExamples";
import { TOOLS } from "@/lib/tools";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const user = await getSessionUser();
  const { view } = await searchParams;

  // A signed-in visit to bare "/" (typed in, or the logo) goes to the
  // dashboard instead of the landing page. `?view=marketing` says the visit
  // is deliberate and shows the page anyway.
  if (user && view !== "marketing") {
    redirect("/dashboard");
  }

  const signedIn = user !== null;

  return (
    <>
      <section id="top" className="mx-auto w-full max-w-6xl px-4 pt-10 pb-12 sm:px-6 sm:pt-16 sm:pb-16">
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
          <div>
            <h1 className="type-wide text-[2.5rem] leading-[1.04] font-bold text-ink sm:text-6xl">
              <span className="unveil block">Drop a document.</span>{" "}
              <span className="unveil block [animation-delay:110ms]">Get the format you need.</span>
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-muted">
              Move text between PDF, Word, Excel, PowerPoint and more. {signedIn
                ? "Results are saved to your history."
                : "Free, with no account, and we don’t keep your file."}
            </p>
          </div>
          <QuickConvert signedIn={signedIn} />
        </div>
      </section>

      <FormatRibbon />

      <Section
        id="tools"
        title={`${TOOLS.length} conversions, and what each one gives you`}
        intro="Converters often promise a perfect copy. Here is what actually comes out."
      >
        <ToolDirectory headingLevel="h3" />
      </Section>

      <Section
        id="api"
        title="Convert files from your own code"
        intro="Send a file, check on the job, download the result. Any language that can make an HTTP request will do."
      >
        <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr] lg:gap-14 reveal">
          <CodeBlock title="Submit a file" code={apiExamples(getAppUrl()).submit} />
          <div>
            <p className="leading-relaxed text-ink-muted">
              Keys are free and come with every account. Results also appear in your history, next to
              the files you convert by hand.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <ButtonLink href="/docs">Read the API docs</ButtonLink>
              <ButtonLink href="/api-keys" prefetch={false} variant="secondary">
                Get a key
              </ButtonLink>
            </div>
          </div>
        </div>
      </Section>

      <Section id="faq" title="Before you convert">
        <Faq />
      </Section>
    </>
  );
}
