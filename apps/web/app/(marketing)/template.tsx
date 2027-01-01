/** Remounts on every navigation, so each page settles into place. */
export default function MarketingTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-in flex min-w-0 flex-1 flex-col">{children}</div>;
}
