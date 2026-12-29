"use client";

import { useTranslations } from "next-intl";
import { Fragment } from "react";
import { Check, Monitor, Palette } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useThemeManager } from "@/hooks/use-theme-manager";
import { cn } from "@/lib/utils";
import type { ThemeDefinition } from "@/lib/themes/types";

interface QuickPickerProps {
  compact?: boolean;
}

function ThemeSample({
  preview,
  active,
}: {
  preview: ThemeDefinition["preview"];
  active: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-[22px] w-full items-center gap-2 overflow-hidden rounded-[4px] pr-1.5 ring-1 ring-foreground/15",
        active && "ring-foreground"
      )}
      style={{ backgroundColor: preview.backgroundColor, color: preview.foregroundColor }}
    >
      <span className="h-full w-[3px]" style={{ backgroundColor: preview.accentColor }} />
      <span className="flex flex-col gap-[3px]">
        <span className="h-0.5 w-4 rounded-full bg-current opacity-70" />
        <span className="h-0.5 w-6 rounded-full bg-current opacity-30" />
      </span>
      {active && <Check className="ml-auto h-3.5 w-3.5" />}
    </span>
  );
}

export function ThemeQuickPicker(_props: QuickPickerProps = {}) {
  const t = useTranslations("settings");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          aria-label={t("appearance")}
        >
          <Palette className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" aria-label={t("appearance")} className="w-[280px] p-3">
        <ThemePickerPanel />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ThemePickerPanel() {
  const t = useTranslations("settings");
  const { currentThemeId, selectTheme, isSystemMode, setSystemMode, allThemes } = useThemeManager();
  const names = Array.from(new Set(allThemes.map((theme) => theme.name)));

  return (
    <div>
      <div className="grid grid-cols-[1fr_68px_68px] items-center gap-x-2 gap-y-0.5">
        <span className="text-ui-xs pl-1 font-medium text-muted-foreground">{t("themeTab")}</span>
        <span className="text-ui-xs text-center font-medium text-muted-foreground">
          {t("light")}
        </span>
        <span className="text-ui-xs text-center font-medium text-muted-foreground">
          {t("dark")}
        </span>
        {names.map((name) => (
          <Fragment key={name}>
            <span className="text-ui-sm pl-1">{name}</span>
            {(["light", "dark"] as const).map((mode) => {
              const theme = allThemes.find((item) => item.name === name && item.baseMode === mode);
              if (!theme) return <span key={mode} />;
              const active = currentThemeId === theme.id;
              return (
                <DropdownMenuItem
                  key={mode}
                  role="menuitemradio"
                  aria-checked={active}
                  aria-label={name + " " + t(mode)}
                  closeOnSelect={false}
                  onClick={() => selectTheme(theme.id)}
                  className="px-1"
                >
                  <ThemeSample preview={theme.preview} active={active} />
                </DropdownMenuItem>
              );
            })}
          </Fragment>
        ))}
      </div>
      <div className="mt-2 border-t pt-2">
        <DropdownMenuItem
          role="menuitemcheckbox"
          aria-checked={isSystemMode}
          closeOnSelect={false}
          onClick={() => setSystemMode(!isSystemMode)}
          className="gap-2 px-1"
        >
          <Monitor className="h-4 w-4 text-muted-foreground" />
          {t("followSystem")}
          <span
            aria-hidden
            className={cn(
              "ml-auto inline-flex h-4 w-7 items-center rounded-full transition-colors",
              isSystemMode ? "bg-primary" : "bg-foreground/25"
            )}
          >
            <span
              className={cn(
                "h-3 w-3 rounded-full bg-background shadow-sm transition-transform motion-reduce:transition-none",
                isSystemMode ? "translate-x-[14px]" : "translate-x-[2px]"
              )}
            />
          </span>
        </DropdownMenuItem>
      </div>
    </div>
  );
}

/** @deprecated Use ThemeQuickPicker */
export function SharedThemeToggle() {
  return <ThemeQuickPicker />;
}
