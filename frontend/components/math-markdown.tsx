"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import "katex/contrib/mhchem";

interface MathMarkdownProps {
  content: string;
  className?: string;
}

/**
 * Renders Markdown with KaTeX math ($...$, $$...$$) and mhchem chemistry (\ce{...}).
 * Highlights exam marking scheme tags like [1M], [1A], [1].
 */
export function MathMarkdown({ content, className = "" }: MathMarkdownProps) {
  if (!content) return null;

  // Format [1M], [1A], [1] into inline code badges if not already wrapped, or keep clean
  return (
    <div className={`prose prose-zinc prose-sm max-w-none leading-relaxed ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
        components={{
          blockquote: ({ children }) => (
            <blockquote className="my-2 border-l-2 border-amber-500 bg-amber-50/70 px-3 py-2 text-zinc-800 rounded-r-md not-italic">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-md border border-zinc-200">
              <table className="min-w-full divide-y divide-zinc-200 text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-zinc-50 text-zinc-700">{children}</thead>,
          th: ({ children }) => (
            <th className="px-3 py-2 text-left font-medium text-zinc-700">{children}</th>
          ),
          td: ({ children }) => (
            <td className="border-t border-zinc-100 px-3 py-2 text-zinc-700">{children}</td>
          ),
          code: ({ className: codeClass, children, ...props }) => {
            const text = String(children);
            if (/^\[?\d+[MA]?\]?$/.test(text.trim())) {
              return (
                <span className="inline-flex items-center rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-800">
                  {text}
                </span>
              );
            }
            return (
              <code
                className={`rounded bg-zinc-100 px-1 py-0.5 font-mono text-xs text-zinc-800 ${codeClass || ""}`}
                {...props}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
