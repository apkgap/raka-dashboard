"use client";

import { useState } from "react";
import { RiCheckLine, RiFileCopyLine, RiAlertLine } from "@remixicon/react";

import { Button } from "@/components/ui/button";

type CopyStatus = "idle" | "copied" | "failed";

export function CommandBlock({
  label,
  command,
  note,
}: {
  label: string;
  command: string;
  note?: string;
}) {
  const [status, setStatus] = useState<CopyStatus>("idle");

  async function handleCopy() {
    try {
      if (!navigator.clipboard) {
        throw new Error("clipboard unavailable");
      }
      await navigator.clipboard.writeText(command);
      setStatus("copied");
      window.setTimeout(() => setStatus("idle"), 1500);
    } catch {
      setStatus("failed");
    }
  }

  return (
    <div id="tools-command-block-div-1" data-testid="tools-command-block-div-1" className="space-y-1">
      <div id="tools-command-block-div-2" data-testid="tools-command-block-div-2" className="flex flex-wrap items-center justify-between gap-2">
        <p id="tools-command-block-p-1" data-testid="tools-command-block-p-1" className="text-sm font-medium">{label}</p>
        <Button data-testid="tools-command-block-Button-1" id="tools-command-block-Button-1" className="tools-command-block-Button-1" variant="ghost" size="sm" onClick={handleCopy}>
          {status === "copied" ? (
            <RiCheckLine data-testid="tools-command-block-RiCheckLine-1" id="tools-command-block-RiCheckLine-1" className="h-4 w-4" />
          ) : status === "failed" ? (
            <RiAlertLine data-testid="tools-command-block-RiAlertLine-1" id="tools-command-block-RiAlertLine-1" className="h-4 w-4" />
          ) : (
            <RiFileCopyLine data-testid="tools-command-block-RiFileCopyLine-1" id="tools-command-block-RiFileCopyLine-1" className="h-4 w-4" />
          )}
          {status === "copied"
            ? "คัดลอกแล้ว"
            : status === "failed"
              ? "คัดลอกอัตโนมัติไม่ได้"
              : "คัดลอก"}
        </Button>
      </div>
      <pre id="tools-command-block-pre-1" data-testid="tools-command-block-pre-1" className="overflow-x-auto rounded-md border bg-muted p-3">
        <code id="tools-command-block-code-1" data-testid="tools-command-block-code-1" className="font-mono text-xs leading-relaxed">{command}</code>
      </pre>
      {note && <p id="tools-command-block-p-2" data-testid="tools-command-block-p-2" className="text-xs text-muted-foreground">{note}</p>}
      {status === "failed" && (
        <p id="tools-command-block-p-3" data-testid="tools-command-block-p-3" className="text-xs text-muted-foreground">
          เบราว์เซอร์ไม่อนุญาตให้เข้าถึง clipboard — เลือกข้อความในบล็อกคำสั่งแล้วคัดลอกเองได้
        </p>
      )}
    </div>
  );
}