import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export default function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        "shrink-0 text-sm font-medium text-ember underline underline-offset-3 hover:text-ember-deep",
        className
      )}
      {...props}
    />
  );
}
