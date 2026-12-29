"use client";

import Button from "@/components/ui/Button";
import { toast } from "@/lib/toast";

/**
 * There's no billing processor wired up yet — this card is a deliberate
 * placeholder, built ahead of the real thing at the user's explicit
 * request (see the surrounding page). It must never claim a purchase
 * succeeded: clicking it says plainly that billing isn't live, rather than
 * silently doing nothing or pretending to upgrade the account.
 */
export default function UpgradeButton() {
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => toast.info("Billing isn't live yet — check back soon.")}
      className="mt-4"
    >
      Upgrade
    </Button>
  );
}
