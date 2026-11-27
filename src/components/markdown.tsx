"use client";

import { Fragment, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** **bold** と `code` だけをサポートする軽量インラインパーサ */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<Fragment key={`${keyPrefix}-t${index++}`}>{text.slice(lastIndex, match.index)}</Fragment>);
    }
    const token = match[0];
    if (token.startsWith("**")) {
      nodes.push(
        <strong key={`${keyPrefix}-b${index++}`} className="font-semibold">
          {token.slice(2, -2)}
        </strong>,
      );
    } else {
      nodes.push(
        <code
          key={`${keyPrefix}-c${index++}`}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(<Fragment key={`${keyPrefix}-t${index++}`}>{text.slice(lastIndex)}</Fragment>);
  }
  return nodes;
}

/**
 * アシスタント応答用の簡易 Markdown レンダラ。
 * 外部ライブラリを増やさず、見出し / 箇条書き / 番号付きリスト / コードブロック / 強調に対応する。
 */
export function Markdown({ content, className }: { content: string; className?: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let listBuffer: string[] = [];
  let orderedBuffer: string[] = [];
  let codeBuffer: string[] = [];
  let inCode = false;

  const flushList = () => {
    if (listBuffer.length > 0) {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="my-2 list-disc space-y-1 pl-5">
          {listBuffer.map((item, i) => (
            <li key={i}>{renderInline(item, `ul${blocks.length}-${i}`)}</li>
          ))}
        </ul>,
      );
      listBuffer = [];
    }
  };

  const flushOrdered = () => {
    if (orderedBuffer.length > 0) {
      blocks.push(
        <ol key={`ol-${blocks.length}`} className="my-2 list-decimal space-y-1 pl-5">
          {orderedBuffer.map((item, i) => (
            <li key={i}>{renderInline(item, `ol${blocks.length}-${i}`)}</li>
          ))}
        </ol>,
      );
      orderedBuffer = [];
    }
  };

  const flushCode = () => {
    if (codeBuffer.length > 0) {
      blocks.push(
        <pre
          key={`pre-${blocks.length}`}
          className="my-3 overflow-x-auto rounded-lg bg-muted p-3 text-xs leading-relaxed"
        >
          <code>{codeBuffer.join("\n")}</code>
        </pre>,
      );
      codeBuffer = [];
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        inCode = false;
        flushCode();
      } else {
        flushList();
        flushOrdered();
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeBuffer.push(line);
      continue;
    }

    if (!line.trim()) {
      flushList();
      flushOrdered();
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flushList();
      flushOrdered();
      const level = heading[1].length;
      const text = heading[2];
      const cls =
        level === 1
          ? "mt-4 mb-2 text-lg font-semibold"
          : level === 2
            ? "mt-4 mb-2 text-base font-semibold"
            : "mt-3 mb-1.5 text-sm font-semibold";
      blocks.push(
        <p key={`h-${blocks.length}`} className={cls}>
          {renderInline(text, `h${blocks.length}`)}
        </p>,
      );
      continue;
    }

    const bullet = /^\s*[-*・]\s+(.*)$/.exec(line);
    if (bullet) {
      flushOrdered();
      listBuffer.push(bullet[1]);
      continue;
    }

    const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (ordered) {
      flushList();
      orderedBuffer.push(ordered[1]);
      continue;
    }

    flushList();
    flushOrdered();
    blocks.push(
      <p key={`p-${blocks.length}`} className="my-1.5 leading-relaxed">
        {renderInline(line, `p${blocks.length}`)}
      </p>,
    );
  }

  flushList();
  flushOrdered();
  flushCode();

  return <div className={cn("text-[15px]", className)}>{blocks}</div>;
}
