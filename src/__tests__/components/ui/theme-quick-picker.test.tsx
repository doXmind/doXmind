import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import { ThemeQuickPicker } from "@/components/shared/shared-theme-toggle";
import { THEME_LIST } from "@/lib/themes/registry";
import zh from "@/messages/zh.json";

const selectTheme = vi.fn();
const setSystemMode = vi.fn();
vi.mock("@/hooks/use-theme-manager", () => ({
  useThemeManager: () => ({
    currentThemeId: "doxmind",
    isSystemMode: false,
    selectTheme,
    setSystemMode,
    allThemes: THEME_LIST,
    lightThemes: THEME_LIST.filter((t) => t.baseMode === "light"),
    darkThemes: THEME_LIST.filter((t) => t.baseMode === "dark"),
  }),
}));

it("names every theme variant, exposes the selection and keeps the picker open for comparison", () => {
  render(
    <NextIntlClientProvider locale="zh" messages={zh} timeZone="UTC">
      <ThemeQuickPicker />
    </NextIntlClientProvider>
  );
  fireEvent.click(screen.getByRole("button", { name: "外观" }));
  for (const theme of THEME_LIST) {
    const name = theme.name + " " + zh.settings[theme.baseMode];
    const item = screen.getByRole("menuitemradio", { name });
    expect(item).toHaveAttribute("aria-checked", String(theme.id === "doxmind"));
  }
  expect(screen.getAllByText("Catppuccin")).toHaveLength(1);
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Catppuccin 深色" }));
  expect(selectTheme).toHaveBeenCalledWith("catppuccin-mocha");
  fireEvent.keyDown(document, { key: "Home" });
  expect(screen.getByRole("menuitemradio", { name: "doXmind 浅色" })).toHaveFocus();
  fireEvent.keyDown(document, { key: "End" });
  const follow = screen.getByRole("menuitemcheckbox", { name: "跟随系统", checked: false });
  expect(follow).toHaveFocus();
  fireEvent.keyDown(follow, { key: "Enter" });
  expect(setSystemMode).toHaveBeenCalledWith(true);
  expect(screen.getByRole("menu")).toBeInTheDocument();
});
