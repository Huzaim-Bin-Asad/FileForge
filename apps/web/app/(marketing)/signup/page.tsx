import { redirect } from "next/navigation";
import { AccountPerks } from "@/components/auth/AuthAside";
import AuthShell from "@/components/auth/AuthShell";
import SignupForm from "@/components/auth/SignupForm";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = {
  title: "Sign up | FileForge",
};

export default async function SignupPage() {
  const user = await getSessionUser();
  if (user) {
    redirect("/dashboard");
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Free. Your converted files are saved so you can download them again."
      aside={<AccountPerks />}
    >
      <SignupForm />
    </AuthShell>
  );
}
