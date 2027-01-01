import { redirect } from "next/navigation";
import TemplatesManager from "@/components/templates/TemplatesManager";
import { getSessionUser } from "@/lib/auth/session";
import { listTemplates } from "@/lib/templates";

export const metadata = {
  title: "Templates | FileForge",
};

export default async function TemplatesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/templates");
  return <TemplatesManager templates={await listTemplates(user.id)} />;
}
