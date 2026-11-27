"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Download, Share, X } from "lucide-react";

import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaContextValue {
  canInstall: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  promptInstall: () => Promise<boolean>;
}

const PwaContext = createContext<PwaContextValue>({
  canInstall: false,
  isInstalled: false,
  isIOS: false,
  promptInstall: async () => false,
});

const DISMISS_KEY = "memoria-install-dismissed";

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  /* ---------------- Service Worker 登録 ---------------- */
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (window.location.protocol !== "https:" && window.location.hostname !== "localhost") {
      // 開発時は localhost のみ許可
      return;
    }

    let registration: ServiceWorkerRegistration | undefined;

    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });

        // 新しい SW が見つかったら更新を促す
        registration.addEventListener("updatefound", () => {
          const installing = registration?.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              window.dispatchEvent(new CustomEvent("memoria:update-available"));
            }
          });
        });
      } catch (error) {
        console.warn("[pwa] service worker registration failed", error);
      }
    };

    void register();

    return () => {
      registration = undefined;
    };
  }, []);

  /* ---------------- インストール可否 ---------------- */
  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);
    setDismissed(window.localStorage.getItem(DISMISS_KEY) === "1");

    const ua = window.navigator.userAgent;
    const iosDevice = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
    setIsIOS(iosDevice);

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallEvent(null);
      window.localStorage.setItem(DISMISS_KEY, "1");
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!installEvent) return false;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") {
      setInstallEvent(null);
      return true;
    }
    return false;
  }, [installEvent]);

  const value = useMemo(
    () => ({ canInstall: Boolean(installEvent), isInstalled, isIOS, promptInstall }),
    [installEvent, isInstalled, isIOS, promptInstall],
  );

  const showBanner = !isInstalled && !dismissed && (Boolean(installEvent) || isIOS);

  return (
    <PwaContext.Provider value={value}>
      {children}
      {showBanner && (
        <InstallBanner
          ios={isIOS && !installEvent}
          onInstall={() => void promptInstall()}
          onDismiss={() => {
            setDismissed(true);
            window.localStorage.setItem(DISMISS_KEY, "1");
          }}
        />
      )}
    </PwaContext.Provider>
  );
}

function InstallBanner({
  ios,
  onInstall,
  onDismiss,
}: {
  ios: boolean;
  onInstall: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[55] flex justify-center px-3 pb-[calc(env(safe-area-inset-bottom)+8px)]">
      <div className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border bg-popover p-3 pr-2 shadow-lg animate-in slide-in-from-bottom-4">
        <img
          src="/icons/icon-192.png"
          alt=""
          width={36}
          height={36}
          className="h-9 w-9 shrink-0 rounded-lg"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium">ホーム画面に追加</p>
          <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
            {ios ? (
              <>
                <Share className="mr-0.5 inline h-3 w-3 align-[-1px]" />
                共有 → 「ホーム画面に追加」
              </>
            ) : (
              "アプリとして全画面で使えます"
            )}
          </p>
        </div>
        {!ios && (
          <Button size="sm" className="h-7 shrink-0 gap-1 px-2.5 text-[11px]" onClick={onInstall}>
            <Download className="h-3 w-3" />
            追加
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-muted-foreground"
          onClick={onDismiss}
          aria-label="閉じる"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function usePwa() {
  return useContext(PwaContext);
}

/** 設定画面などに置く明示的なインストールボタン */
export function InstallButton() {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePwa();

  if (isInstalled) {
    return (
      <p className="text-[11px] text-muted-foreground">
        ホーム画面から起動中 (スタンドアロンモード)
      </p>
    );
  }

  if (canInstall) {
    return (
      <Button size="sm" variant="outline" onClick={() => void promptInstall()}>
        <Download className="h-3.5 w-3.5" />
        ホーム画面に追加
      </Button>
    );
  }

  return (
    <p className="text-[11px] leading-relaxed text-muted-foreground">
      {isIOS
        ? "Safari の共有メニュー →「ホーム画面に追加」でインストールできます。"
        : "ブラウザのメニュー →「アプリをインストール」から追加できます。"}
    </p>
  );
}
