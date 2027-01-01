import { AppWindow } from "lucide-react";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";

/** Under the Convert button: where the preview went, or why it didn't open. */
export default function PreviewNotice({ isOpen, error, onShow }: { isOpen: boolean; error: string | null; onShow: () => void }) {
  return (
    <div role="status">
      {error ? (
        <Alert>{error}</Alert>
      ) : isOpen ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-strong p-3">
          <p className="min-w-0 flex-1 basis-48 text-sm text-ink">Your preview is open in another window. Edit it there, then download.</p>
          <Button variant="secondary" size="sm" onClick={onShow}>
            <AppWindow className="h-4 w-4" aria-hidden="true" />
            Show preview
          </Button>
        </div>
      ) : null}
    </div>
  );
}
