"use client";

import { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Service Worker の更新通知。
 * 新しいビルドが検出されたら画面下部にバーを出し、ワンタップで反映する。
 */
export function PwaUpdateToast() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handler = () => setVisible(true);
    window.addEventListener("memoria:update-available", handler);
    return () => window.removeEventListener("memoria:update-available", handler);
  }, []);

  if (!visible) return null;

  const apply = async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
    setVisible(false);
    // 新しい SW が制御を奪ったらリロード
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      window.location.reload();
    });
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] flex justify-center px-3 pb-[calc(env(safe-area-inset-bottom)+8px)]">
      <div className="flex w-full max-w-sm items-center gap-2 rounded-xl border bg-popover p-2.5 shadow-lg">
        <RefreshCw className="h-4 w-4 shrink-0 text-muted-foreground" />
        <p className="flex-1 text-[11px] leading-snug">新しいバージョンがあります</p>
        <Button size="sm" className="h-7 px-2.5 text-[11px]" onClick={() => void apply()}>
          更新
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => setVisible(false)}
          aria-label="閉じる"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
