import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
    const [copied, setCopied] = useState(false);

    async function copy() {
        try {
            await navigator.clipboard.writeText(value);
        } catch {
            toast.error("Could not copy", { description: "Select the text and copy it by hand." });
            return;
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }

    return (
        <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={copied ? "Copied" : label}
            onClick={() => void copy()}
        >
            {copied ? <Check /> : <Copy />}
        </Button>
    );
}
