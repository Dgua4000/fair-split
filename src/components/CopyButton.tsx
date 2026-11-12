"use client";

import { useState } from "react";
import { track } from "@/lib/track";
import { secondaryButton } from "./styles";

/**
 * A button that copies something to the clipboard and briefly says "Copied!".
 * Pass `text` to copy a fixed string, or `copyPageLink` to copy the current URL.
 * (This is a client component because it needs a click handler and the browser's
 * clipboard, neither of which exist on the server.)
 */
export function CopyButton({
  label,
  text,
  copyPageLink = false,
}: {
  label: string;
  text?: string;
  copyPageLink?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    // A copied summary ends with a link back to the app, tagged so /stats can show how many
    // visitors arrive from summaries that people pasted into group chats.
    const value = copyPageLink
      ? window.location.href
      : `${text ?? ""}\n\nSplit yours: ${window.location.origin}/?utm_source=copied-summary`;
    try {
      await navigator.clipboard.writeText(value);
      track(copyPageLink ? "link_copied" : "summary_copied");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (e.g. insecure page). Fall back to a prompt.
      window.prompt("Copy this:", value);
    }
  }

  return (
    <button type="button" onClick={copy} className={secondaryButton}>
      {copied ? "Copied!" : label}
    </button>
  );
}
