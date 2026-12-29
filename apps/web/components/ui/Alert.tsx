import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "error" | "success" | "warning";

const VARIANT_CLASSES: Record<Variant, string> = {
  error: "bg-danger-soft text-danger",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
};

export default function Alert({
  variant = "error",
  children,
}: {
  variant?: Variant;
  children: ReactNode;
}) {
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn("rounded-lg px-4 py-3 text-sm leading-relaxed", VARIANT_CLASSES[variant])}
    >
      {children}
    </div>
  );
}
