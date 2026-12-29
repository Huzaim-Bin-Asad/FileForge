import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export default function Logo({
  href = "/",
  markOnly = false,
  className,
}: {
  href?: string;
  markOnly?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label="FileForge home"
      className={cn("inline-flex min-h-10 shrink-0 items-center gap-2.5 text-ink", className)}
    >
      <Image src="/logo-mark.png" alt="" width={32} height={32} loading="eager" className="h-8 w-8" />
      {markOnly ? null : <span className="type-wide text-lg font-bold">FileForge</span>}
    </Link>
  );
}
