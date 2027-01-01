import { redirect } from "next/navigation";
import QuickConvert from "@/components/convert/QuickConvert";
import CodeBlock from "@/components/site/CodeBlock";
import Faq from "@/components/site/Faq";
import FormatProof from "@/components/site/FormatProof";
import FormatRibbon from "@/components/site/FormatRibbon";
import { Section, container } from "@/components/site/Section";
import ToolFolders from "@/components/site/ToolFolders";
import { ButtonLink } from "@/components/ui/Button";
import { getSessionUser } from "@/lib/auth/session";
import { listTemplatesOrNone } from "@/lib/templates";
import { apiExamples, getAppUrl } from "@/lib/apiExamples";
import { TOOLS } from "@/lib/tools";
import { cn } from "@/lib/utils";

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
  const templates = user ? await listTemplatesOrNone(user.id) : [];

  return (
    <>
      <section id="top" className="on-ink">
        <div className={cn(
            container,
            "grid items-center pt-9 pb-12 sm:pt-20 sm:pb-28 lg:min-h-[min(100svh-4.5rem,52rem)] lg:py-16"
          )}>
          <div className="grid min-w-0 items-center gap-6 sm:gap-9 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
            <div>
              <h1 className="type-display text-[min(13.5vw,3.5rem)] whitespace-nowrap text-ink sm:text-[min(17.5vw,9rem)] lg:text-[min(9.2vw,7.5rem)]">
                <span className="unveil block">Turn this file</span>{" "}
                <span className="unveil block text-ember [animation-delay:110ms]">into that one.</span>
              </h1>
              <p className="mt-3 max-w-lg leading-relaxed text-ink-muted sm:mt-6 sm:text-xl sm:leading-relaxed">
                Turn PDF, Word, Excel, PowerPoint and more into any of the others.{" "}
                {signedIn
                  ? "Results are saved to your history."
                  : "Free, with no account, and we don’t keep your file."}
              </p>
            </div>
            <QuickConvert signedIn={signedIn} templates={templates} />
          </div>
        </div>
      </section>

      <Section
        id="proof"
        title="See what you’ll get before you convert"
        intro="Pick a format on each side to see a sample go from one to the other. Drag the line to compare."
      >
        <FormatProof />
      </Section>

      <Section
        id="tools"
        title={`All ${TOOLS.length} conversions`}
        intro="Open the folder for the file you have, then pick what it should become."
      >
        <ToolFolders />
      </Section>

      <Section
        id="api"
        tone="ink"
        title="Convert files from your own code"
        intro="Send a file, check on the job, download the result. Any language that can make an HTTP request will do."
      >
        <div className="reveal grid items-start gap-6 sm:gap-8 xl:grid-cols-[minmax(0,1fr)_17rem] xl:gap-12">
          <CodeBlock
            title="Convert a file in three calls"
            code={apiExamples(getAppUrl()).walkthrough}
            className="sm:[&_pre]:py-8 lg:[&_pre]:leading-[2]"
          />
          <div className="lg:flex lg:items-center lg:justify-between lg:gap-10 xl:block">
            <p className="max-w-xl leading-relaxed text-ink-muted sm:text-lg">
              Keys are free and come with every account. Results also appear in your history, next to
              the files you convert by hand.
            </p>
            <div className="mt-5 flex flex-wrap gap-3 sm:mt-7 lg:max-xl:mt-0 lg:max-xl:shrink-0">
              <ButtonLink href="/docs">Read the API docs</ButtonLink>
              <ButtonLink href="/api-keys" prefetch={false} variant="secondary">
                Get a key
              </ButtonLink>
            </div>
          </div>
        </div>
      </Section>

      <Section id="faq" title="Before you convert" split>
        <Faq />
      </Section>

      <section aria-labelledby="start-title" className="on-ink">
        <div className={cn(container, "flex flex-wrap items-end justify-between gap-5 py-11 sm:gap-8 sm:py-24")}>
          <h2 id="start-title" className="reveal type-display max-w-3xl text-4xl text-ink sm:text-8xl">
            Got a file that’s in the wrong format?
          </h2>
          <ButtonLink href="#top" size="lg">
            Convert it now
          </ButtonLink>
        </div>
        <FormatRibbon />
      </section>
    </>
  );
}
