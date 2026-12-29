/** Remounts on every navigation, so each page settles into place. Adds no Suspense boundary (see NavIcon). */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
