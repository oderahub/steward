"use client";

/**
 * Lightweight markdown for assistant replies — bullets, bold, inline code —
 * on a soft paper backing so text stays legible over the video texture.
 * Deliberately tiny: chat replies only ever use this subset, so no dependency.
 */
import { Fragment, type ReactNode } from "react";

function inline(text: string, keyBase: string): ReactNode[] {
  // Split on **bold** and `code` spans, preserving order.
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    const key = `${keyBase}-${i}`;
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={key} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={key} className="rounded bg-[var(--raw-bg)] px-1 py-px font-mono text-[12px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={key}>{part}</Fragment>;
  });
}

export function ChatText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const lines = text.split("\n");

  const flushList = (key: string) => {
    if (!list.length) return;
    blocks.push(
      <ul key={key} className="my-1.5 space-y-1 pl-1">
        {list.map((item, i) => (
          <li key={i} className="flex gap-2">
            <span className="mt-[7px] h-1 w-1 flex-shrink-0 rounded-full bg-gold" />
            <span>{inline(item, `li-${key}-${i}`)}</span>
          </li>
        ))}
      </ul>,
    );
    list = [];
  };

  lines.forEach((line, i) => {
    const bullet = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
    if (bullet) {
      list.push(bullet[1]);
      return;
    }
    flushList(`ul-${i}`);
    if (line.trim()) {
      blocks.push(<p key={`p-${i}`}>{inline(line, `p-${i}`)}</p>);
    }
  });
  flushList("ul-end");

  return (
    <div className="anim-bubble mt-1 max-w-[62ch] space-y-1.5 rounded-[3px] border border-[var(--border)] bg-[rgba(251,248,241,0.88)] px-4 py-3 text-[14px] leading-[1.65] text-ink">
      {blocks}
    </div>
  );
}
