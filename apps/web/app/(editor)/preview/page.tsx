import { redirect } from "next/navigation";
import AppearanceProvider from "@/components/appearance/AppearanceProvider";
import ForceLightTheme from "@/components/appearance/ForceLightTheme";
import PreviewScreen from "@/components/preview/PreviewScreen";
import Toaster from "@/components/ui/Toaster";
import { getAccountTheme } from "@/lib/accountTheme";
import { getSessionUser } from "@/lib/auth/session";
import { listTemplatesOrNone } from "@/lib/templates";

export const metadata = { title: "Preview | FileForge", robots: { index: false } };

/** A screen of its own, without the site's navigation. The file comes from the browser (lib/preview/store). */
export default async function PreviewPage({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id } = await searchParams;
  if (typeof id !== "string" || !id) redirect("/");
  const user = await getSessionUser();
  const [templates, theme] = user ? await Promise.all([listTemplatesOrNone(user.id), getAccountTheme(user.id)]) : [[], null];
  return (
    <>
      {theme ? <AppearanceProvider colors={theme.colors} /> : <ForceLightTheme />}
      <PreviewScreen key={id} id={id} templates={templates} signedIn={user !== null} />
      <Toaster />
    </>
  );
}
