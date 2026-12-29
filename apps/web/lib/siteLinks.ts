/**
 * A section of the landing page. Signed-in visits to a bare "/" go to the
 * dashboard (see app/(marketing)/page.tsx), so they need `view=marketing`.
 */
export function homeSection(id: string, signedIn: boolean): string {
  return signedIn ? `/?view=marketing#${id}` : `/#${id}`;
}
