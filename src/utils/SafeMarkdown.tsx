import type { HTMLAttributes } from "react";
import { renderSafeMarkdown } from "./markdown";

export interface SafeMarkdownProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "dangerouslySetInnerHTML"> {
  source: string;
}

/** Renders only the escaped, allow-listed output produced by `renderSafeMarkdown`. */
export function SafeMarkdown({ source, ...attributes }: SafeMarkdownProps) {
  return (
    <div
      {...attributes}
      dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(source) }}
    />
  );
}
