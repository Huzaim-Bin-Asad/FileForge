import AuthShell from "@/components/auth/AuthShell";
import Alert from "@/components/ui/Alert";
import { ButtonLink } from "@/components/ui/Button";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";

export const metadata = {
  title: "Reset password | FileForge",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Use at least 8 characters."
    >
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="space-y-5">
          <Alert>This reset link is incomplete. Request a new one.</Alert>
          <ButtonLink href="/forgot-password" className="w-full">
            Send a new link
          </ButtonLink>
        </div>
      )}
    </AuthShell>
  );
}
