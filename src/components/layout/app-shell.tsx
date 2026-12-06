"use client";

import { createContext, useContext, useMemo, useState } from "react";
import Link from "next/link";
import {
  Brain,
  LogOut,
  Menu,
  MessageSquarePlus,
  Moon,
  Settings2,
  Sparkles,
  Sun,
  UserRound,
  X,
} from "lucide-react";

import { ConversationList } from "@/components/layout/conversation-list";
import { MemoriesView } from "@/components/memory/memories-view";
import { ProfileView } from "@/components/profile/profile-view";
import { InstallButton } from "@/components/pwa/pwa-provider";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/app/providers";
import { APP_VERSION_LABEL } from "@/lib/version";
import { cn } from "@/lib/utils";

type MemoryTab = "memories" | "profile";

interface ShellApi {
  openConversations: () => void;
  openMemoryDrawer: (tab?: MemoryTab) => void;
}

const ShellContext = createContext<ShellApi | null>(null);

export function useShell(): ShellApi {
  const context = useContext(ShellContext);
  if (!context) {
    throw new Error("useShell must be used within <AppShell>");
  }
  return context;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [conversationsOpen, setConversationsOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memoryTab, setMemoryTab] = useState<MemoryTab>("memories");

  const api = useMemo<ShellApi>(
    () => ({
      openConversations: () => setConversationsOpen(true),
      openMemoryDrawer: (tab: MemoryTab = "memories") => {
        setMemoryTab(tab);
        setMemoryOpen(true);
      },
    }),
    [],
  );

  return (
    <ShellContext.Provider value={api}>
      <div className="flex h-[100dvh] overflow-hidden bg-background pt-[env(safe-area-inset-top)]">
        {/* PC: 左カラム */}
        <aside className="hidden w-[272px] shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground md:flex">
          <SidebarContent />
        </aside>

        {/* メイン */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
      </div>

      {/* モバイル: 会話一覧ドロワー */}
      <Sheet open={conversationsOpen} onOpenChange={setConversationsOpen}>
        <SheetContent
          side="left"
          className="w-[86%] max-w-[320px] border-r bg-sidebar p-0 text-sidebar-foreground"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>メニュー</SheetTitle>
          </SheetHeader>
          <SidebarContent
            mobile
            onNavigate={() => setConversationsOpen(false)}
            onOpenMemories={() => {
              setConversationsOpen(false);
              api.openMemoryDrawer("memories");
            }}
            onOpenProfile={() => {
              setConversationsOpen(false);
              api.openMemoryDrawer("profile");
            }}
          />
        </SheetContent>
      </Sheet>

      {/* モバイル: 記憶 / プロフィールドロワー */}
      <Sheet open={memoryOpen} onOpenChange={setMemoryOpen}>
        <SheetContent side="right" className="w-[94%] max-w-[420px] p-0">
          <SheetHeader className="pb-2">
            <SheetTitle>メモリー</SheetTitle>
          </SheetHeader>

          <div className="px-3 pb-2">
            <div className="flex rounded-lg bg-muted p-1">
              {(
                [
                  { key: "memories", label: "記憶", icon: Sparkles },
                  { key: "profile", label: "プロフィール", icon: UserRound },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setMemoryTab(tab.key)}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                    memoryTab === tab.key
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground",
                  )}
                >
                  <tab.icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            {memoryTab === "memories" ? (
              <MemoriesView variant="sheet" />
            ) : (
              <ProfileView variant="sheet" />
            )}
          </div>

          <div className="border-t px-4 py-2 text-center text-[10px] text-muted-foreground">
            {APP_VERSION_LABEL}
          </div>
        </SheetContent>
      </Sheet>
    </ ShellContext.Provider>
  );
}

/* -------------------------------------------------------------------------- */
/*  サイドバー本体 (PC / モバイル共通)                                          */
/* -------------------------------------------------------------------------- */

function SidebarContent({
  mobile = false,
  onNavigate = () => {},
  onOpenMemories,
  onOpenProfile,
}: {
  mobile?: boolean;
  onNavigate?: () => void;
  onOpenMemories?: () => void;
  onOpenProfile?: () => void;
}) {
  const { theme, toggleTheme } = useTheme();

  return (
    <>
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <Link href="/chat" className="flex items-center gap-2" onClick={onNavigate}>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Brain className="h-3.5 w-3.5" />
          </span>
          <span className="text-sm font-semibold tracking-tight">Memoria</span>
        </Link>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="テーマ切替">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          {mobile && (
            <Button variant="ghost" size="icon" onClick={onNavigate} aria-label="閉じる">
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div className="shrink-0 px-3 pb-2">
        <Button asChild variant="outline" className="w-full justify-start gap-2 bg-background/60">
          <Link href="/chat" onClick={onNavigate}>
            <MessageSquarePlus className="h-4 w-4" />
            新しい会話
          </Link>
        </Button>
      </div>

      <ConversationList onNavigate={onNavigate} />

      <nav className="shrink-0 border-t px-2 py-2">
        {mobile ? (
          <>
            <NavButton icon={<Sparkles className="h-4 w-4" />} onClick={onOpenMemories}>
              記憶
            </NavButton>
            <NavButton icon={<UserRound className="h-4 w-4" />} onClick={onOpenProfile}>
              プロフィール
            </NavButton>
            <NavLink
              href="/settings/story"
              icon={<Settings2 className="h-4 w-4" />}
              onNavigate={onNavigate}
            >
              ストーリー設定
            </NavLink>
          </>
        ) : (
          <>
            <NavLink href="/memories" icon={<Sparkles className="h-4 w-4" />}>
              記憶
            </NavLink>
            <NavLink href="/profile" icon={<UserRound className="h-4 w-4" />}>
              プロフィール
            </NavLink>
            <NavLink href="/settings/story" icon={<Settings2 className="h-4 w-4" />}>
              ストーリー設定
            </NavLink>
          </>
        )}
      </nav>

      <div className="shrink-0 border-t px-3 py-2">
        <InstallButton />
      </div>

      <UserFooter />

      <div className="shrink-0 px-4 py-2 text-[10px] tracking-wide text-muted-foreground">
        {APP_VERSION_LABEL}
      </div>
    </>
  );
}

function NavLink({
  href,
  icon,
  children,
  onNavigate,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="flex items-center gap-2 rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      {icon}
      {children}
    </Link>
  );
}

function NavButton({
  icon,
  children,
  onClick,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      {icon}
      {children}
    </button>
  );
}

function UserFooter() {
  const { user, signOut } = useAuth();
  if (!user) return null;

  return (
    <div className="shrink-0 border-t p-2">
      <div className="flex items-center gap-2 rounded-md p-1.5">
        {user.photoURL ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.photoURL}
            alt={user.displayName ?? "ユーザー"}
            className="h-7 w-7 rounded-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs">
            {(user.displayName ?? "U").slice(0, 1)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium">{user.displayName ?? "ユーザー"}</p>
          <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => void signOut()} aria-label="ログアウト">
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  モバイル用ヘッダーボタン                                                    */
/* -------------------------------------------------------------------------- */

export function MobileMenuButton({ className }: { className?: string }) {
  const { openConversations } = useShell();
  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn("h-10 w-10 shrink-0 md:hidden", className)}
      onClick={openConversations}
      aria-label="会話一覧を開く"
    >
      <Menu className="h-5 w-5" />
    </Button>
  );
}

export function MobileMemoryButton({ className }: { className?: string }) {
  const { openMemoryDrawer } = useShell();
  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn("h-10 w-10 shrink-0 xl:hidden", className)}
      onClick={() => openMemoryDrawer("memories")}
      aria-label="記憶を開く"
    >
      <Sparkles className="h-4.5 w-4.5" />
    </Button>
  );
}
