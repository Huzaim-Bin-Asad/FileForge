import { ButtonLink } from "@/components/ui/Button";
import { TOOLS } from "@/lib/tools";
import { MAX_UPLOAD_LABEL } from "@/lib/uploadLimits";

const ROWS: { label: string; guest: string; account: string }[] = [
  { label: "Conversions", guest: `All ${TOOLS.length}`, account: `All ${TOOLS.length}` },
  { label: "File size", guest: `Up to ${MAX_UPLOAD_LABEL}`, account: `Up to ${MAX_UPLOAD_LABEL}` },
  { label: "Your files", guest: "Never saved", account: "Saved until you delete them" },
  { label: "Download again later", guest: "No", account: "Yes, from your history" },
  { label: "Collections", guest: "No", account: "Yes" },
  { label: "API access", guest: "No", account: "Yes, with your own keys" },
];

export default function Plans({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line-strong bg-surface-elevated">
      <table className="w-full table-fixed text-left text-[15px]">
        <caption className="sr-only">What you get without an account and with a free one</caption>
        <thead>
          <tr className="align-top">
            <td className="hidden w-1/4 sm:table-cell" />
            {[
              { name: "No account", note: "Just use it" },
              { name: "Free account", note: "Email or Google" },
            ].map((p) => (
              <th key={p.name} scope="col" className="p-4 font-normal sm:p-6">
                <span className="block text-lg font-semibold text-ink">{p.name}</span>
                <span className="block text-ink-muted">{p.note}</span>
                <span className="type-wide mt-3 block text-4xl font-bold text-ink">$0</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.label} className="border-t border-line align-top">
              <th scope="row" className="hidden px-6 py-3.5 font-medium text-ink-muted sm:table-cell">
                {r.label}
              </th>
              {[r.guest, r.account].map((value, i) => (
                <td key={i} className="px-4 py-3.5 text-ink sm:px-6">
                  <span aria-hidden="true" className="mb-0.5 block text-sm text-ink-muted sm:hidden">
                    {r.label}
                  </span>
                  {value}
                </td>
              ))}
            </tr>
          ))}
          <tr className="border-t border-line">
            <td className="hidden sm:table-cell" />
            <td className="p-4 sm:p-6">
              <ButtonLink href="#top" variant="secondary" className="w-full sm:w-auto">
                Convert a file
              </ButtonLink>
            </td>
            <td className="p-4 sm:p-6">
              <ButtonLink href={signedIn ? "/dashboard" : "/signup"} className="w-full sm:w-auto">
                {signedIn ? "Go to dashboard" : "Create account"}
              </ButtonLink>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
