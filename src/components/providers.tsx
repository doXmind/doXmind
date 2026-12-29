"use client";

import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { notify } from "@/lib/notifications";
import { useThemeManager } from "@/hooks/use-theme-manager";
import { NativeMenuListener } from "@/components/native-menu-listener";
import { WorkspaceChangeListener } from "@/components/workspace-change-listener";
import { ContextMenuGuard } from "@/components/context-menu-guard";
import { AppearanceInjector } from "@/components/appearance-injector";
import { useEditorRefStore } from "@/stores/editor-ref-store";
import { useEditorStore } from "@/stores/editor-store";
import { onShellCloseRequested } from "@/lib/shell/close";

function ThemeInitializer() {
  useThemeManager();
  return null;
}

export function ShellCloseListener() {
  const t = useTranslations("editor");
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void onShellCloseRequested(
      async () => {
        // Every pane, not the focused one. Unsaved edits sitting in the other pane are just
        // as real, and saving only the active editor dropped them on close.
        const { editors, saveAllEditors } = useEditorRefStore.getState();
        if (Object.keys(editors).length > 0) return saveAllEditors();
        const { isDirty, isSaving } = useEditorStore.getState();
        return !isDirty && !isSaving;
      },
      undefined,
      () => notify.error(t("closeSaveTimeout"))
    ).then((nextUnlisten) => {
      if (disposed) {
        nextUnlisten();
      } else {
        unlisten = nextUnlisten;
      }
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [t]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  // Only pointer-opened surfaces need a spatial cue. Never delay a keyboard handoff.
  useEffect(() => {
    const root = document.documentElement;
    const pointer = () => root.setAttribute("data-pointer-ui", "");
    const keyboard = () => root.removeAttribute("data-pointer-ui");
    document.addEventListener("pointerdown", pointer, true);
    document.addEventListener("keydown", keyboard, true);
    return () => {
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("keydown", keyboard, true);
      keyboard();
    };
  }, []);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      storageKey="doxmind-next-theme"
      disableTransitionOnChange
      themes={["light", "dark"]}
    >
      <MotionConfig reducedMotion="user">
        <ThemeInitializer />
        <AppearanceInjector />
        <ShellCloseListener />
        <NativeMenuListener />
        <WorkspaceChangeListener />
        <ContextMenuGuard />
        {children}
      </MotionConfig>
    </ThemeProvider>
  );
}
