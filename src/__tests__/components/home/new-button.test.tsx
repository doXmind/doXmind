import { NextIntlClientProvider } from "next-intl";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NewButton } from "@/components/home/new-button";
import en from "@/messages/en.json";

describe("NewButton", () => {
  it("offers pages, folders, and templates without PDF or Excel creation", async () => {
    const user = userEvent.setup();
    const onCreateFile = vi.fn();

    render(
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <NewButton
          onCreateFile={onCreateFile}
          onCreateFolder={vi.fn()}
          onOpenTemplatePicker={vi.fn()}
        />
      </NextIntlClientProvider>
    );

    // With the sidebar narrowed to 200px the first action sits only ~100px
    // from the left edge. A 224px menu aligned on its right would clip.
    const trigger = screen.getByLabelText("New page");
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(new DOMRect(104, 52, 28, 28));
    await user.click(trigger);
    expect(screen.getByRole("menu")).toHaveStyle({ left: "104px" });

    const pageAction = screen.getByRole("menuitem", { name: "New page" });
    expect(screen.getByRole("menuitem", { name: "New folder" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "From Template" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "PDF" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Excel" })).not.toBeInTheDocument();

    await user.click(pageAction);
    expect(onCreateFile).toHaveBeenCalledOnce();
  });
});
