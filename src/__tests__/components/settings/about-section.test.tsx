import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import { AboutSection } from "@/components/settings/sections/about-section";
import en from "@/messages/en.json";
import zh from "@/messages/zh.json";

it.each([
  {
    locale: "en",
    messages: en,
    title: "Open source & notices",
    source: "Source code",
    marks: "Trademark policy",
  },
  { locale: "zh", messages: zh, title: "开源与声明", source: "源代码", marks: "商标政策" },
])(
  "opens the desktop license and source links in $locale",
  async ({ locale, messages, title, source, marks }) => {
    const user = userEvent.setup();
    render(
      <NextIntlClientProvider locale={locale} messages={messages}>
        <AboutSection />
      </NextIntlClientProvider>
    );
    const trigger = screen.getByRole("button", { name: title });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: title });
    expect(dialog).toHaveTextContent(/Apache License 2\.0/);
    const repo = "https://github.com/doXmind/doXmind";
    for (const [name, path] of [
      [source, ""],
      ["Apache-2.0", "/blob/main/LICENSE"],
      ["NOTICE", "/blob/main/NOTICE"],
      [marks, "/blob/main/TRADEMARKS.md"],
    ]) {
      const link = within(dialog).getByRole("link", { name });
      expect(link).toHaveAttribute("href", repo + path);
      expect(link).toHaveAttribute("target", "_blank");
    }
    await user.keyboard("{Escape}");
    expect(trigger).toHaveFocus();
  }
);
