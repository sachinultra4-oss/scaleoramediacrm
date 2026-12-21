"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { createClient } from "@/lib/supabase/client";
import {
  Building2,
  CalendarClock,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings as SettingsIcon,
  User,
  UserPlus,
} from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/layout/mode-toggle";
import { useTranslations } from "next-intl";
import { contactSearchFilter } from "@/lib/contacts/search-filter";

const pageTitles: Record<string, string> = {
  "/dashboard": "dashboard",
  "/inbox": "inbox",
  "/notifications": "notifications",
  "/contacts": "contacts",
  "/appointments": "appointments",
  "/invoices": "invoices",
  "/services": "services",
  "/reports": "reports",
  "/pipelines": "pipelines",
  "/broadcasts": "broadcasts",
  "/automations": "automations",
  "/team": "team",
  "/admin": "admin",
  "/settings": "settings",
};

function getPageTitleKey(pathname: string): string {
  if (pageTitles[pathname]) return pageTitles[pathname];
  const match = Object.entries(pageTitles).find(([path]) =>
    pathname.startsWith(path),
  );
  return match ? match[1] : "dashboard";
}

interface HeaderProps {
  onOpenSidebar?: () => void;
}

interface SearchContactResult {
  id: string;
  name: string | null;
  phone: string;
  company: string | null;
  lead_status?: string | null;
}

export function Header({ onOpenSidebar }: HeaderProps) {
  const t = useTranslations("Header");
  const pathname = usePathname();
  const router = useRouter();
  const { profile, signOut } = useAuth();
  const titleKey = getPageTitleKey(pathname);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchContactResult[]>([]);
  const [searching, setSearching] = useState(false);

  const initial =
    profile?.full_name?.charAt(0)?.toUpperCase() ??
    profile?.email?.charAt(0)?.toUpperCase() ??
    "U";

  // Ctrl+K / Cmd+K global search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen) {
      setQuery("");
      setResults([]);
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const filter = contactSearchFilter(trimmed);
        if (!filter) {
          setResults([]);
          return;
        }
        const supabase = createClient();
        const { data } = await supabase
          .from("contacts")
          .select("id, name, phone, company, lead_status")
          .or(filter)
          .limit(8);
        setResults((data ?? []) as SearchContactResult[]);
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query, searchOpen]);

  return (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-md lg:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label={t("openMenu")}
            className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <h1 className="truncate text-base font-semibold text-foreground sm:text-lg">
            {t(titleKey as string)}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {/* Global search trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground md:flex"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="max-w-44 truncate">{t("searchPlaceholder")}</span>
            <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              Ctrl K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t("searchPlaceholder")}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:text-foreground md:hidden"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* Quick Action button */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button size="sm" className="h-9 gap-1.5 px-2.5 sm:px-3" />
              }
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">{t("quickAction")}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className="min-w-48 bg-popover text-popover-foreground ring-border"
            >
              <DropdownMenuItem
                render={<Link href="/contacts?new=1" />}
                className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
              >
                <UserPlus className="size-4 text-primary" />
                {t("newLead")}
              </DropdownMenuItem>
              <DropdownMenuItem
                render={<Link href="/appointments?new=1" />}
                className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
              >
                <CalendarClock className="size-4 text-cyan-400" />
                {t("newAppointment")}
              </DropdownMenuItem>
              <DropdownMenuItem
                render={<Link href="/inbox" />}
                className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
              >
                <MessageSquare className="size-4 text-emerald-400" />
                {t("openInbox")}
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem
                render={<Link href="/settings?tab=workspace" />}
                className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
              >
                <Building2 className="size-4" />
                {t("workspaceSetup")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <ModeToggle />

          <DropdownMenu>
            <DropdownMenuTrigger
              className="flex items-center gap-2 rounded-md px-1 py-1 transition-colors hover:bg-muted/70 focus:bg-muted/70 focus:outline-none data-popup-open:bg-muted/70 sm:gap-2.5 sm:pl-1 sm:pr-2"
              aria-label={t("openAccountMenu")}
            >
              <Avatar className="size-8">
                {profile?.avatar_url ? (
                  <AvatarImage
                    src={profile.avatar_url}
                    alt={profile.full_name ?? t("defaultAvatar")}
                  />
                ) : null}
                <AvatarFallback className="bg-primary/10 text-sm font-medium text-primary">
                  {initial}
                </AvatarFallback>
              </Avatar>
              <span className="hidden text-sm font-medium text-foreground sm:inline">
                {profile?.full_name ?? t("defaultUser")}
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className="min-w-56 bg-popover text-popover-foreground ring-border"
            >
              <div className="px-2 py-1.5">
                <p className="truncate text-sm font-medium text-foreground">
                  {profile?.full_name ?? t("defaultUser")}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {profile?.email ?? ""}
                </p>
              </div>
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem
                render={
                  <Link
                    href="/settings?tab=profile"
                    className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
                  />
                }
              >
                <User className="size-4" />
                {t("menuProfile")}
              </DropdownMenuItem>
              <DropdownMenuItem
                render={
                  <Link
                    href="/settings"
                    className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
                  />
                }
              >
                <SettingsIcon className="size-4" />
                {t("menuSettings")}
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem
                onClick={signOut}
                className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
              >
                <LogOut className="size-4" />
                {t("menuSignOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Search className="h-4 w-4 text-primary" />
              {t("searchPlaceholder")}
            </DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="h-10"
          />
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {searching ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Searching...
              </p>
            ) : query.trim() && results.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {t("searchNoResults")}
              </p>
            ) : (
              results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    router.push(`/contacts?contact=${encodeURIComponent(item.id)}`);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition-colors hover:bg-muted"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {item.name || item.phone}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.phone}
                      {item.company ? ` · ${item.company}` : ""}
                    </p>
                  </div>
                  {item.lead_status ? (
                    <span className="ml-2 shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                      {item.lead_status}
                    </span>
                  ) : null}
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
