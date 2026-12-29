import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PageConflictBanner } from "@/editor/markdown-block/page-conflict-banner";
import en from "@/messages/en.json";
import zh from "@/messages/zh.json";

const { pick, invoke } = vi.hoisted(() => ({ pick: vi.fn(), invoke: vi.fn() }));
vi.mock("@/lib/native-dialog", () => ({
  isNativeDialogAvailable: () => true,
  pickNativeSaveLocation: pick,
}));
vi.mock("@/lib/native-shell", () => ({ invokeDesktop: invoke }));

function show(locale = "en") {
  const keep = vi.fn();
  const reload = vi.fn();
  render(
    <NextIntlClientProvider locale={locale} messages={locale === "zh" ? zh : en} timeZone="UTC">
      <PageConflictBanner
        name="Plan.markdown"
        draft={"Intro\r\n草稿\r\nEnd"}
        disk={"Intro\r\n磁盘\r\nEnd"}
        blocked
        keep={keep}
        reload={reload}
      />
    </NextIntlClientProvider>
  );
  return { keep, reload };
}

describe("Page conflict", () => {
  beforeEach(() => {
    pick.mockReset();
    invoke.mockReset();
  });

  it("shows just the affected body range in the current locale", () => {
    show("zh");
    fireEvent.click(screen.getByRole("button", { name: "对比版本" }));
    expect(screen.getByText("正文从第 2 行开始有差异")).toBeInTheDocument();
    expect(screen.getByText("草稿")).toBeInTheDocument();
    expect(screen.getByText("磁盘")).toBeInTheDocument();
    expect(screen.queryByText(/Intro/)).toBeNull();
  });

  it("creates an independent copy of the exact editor body without resolving the conflict", async () => {
    pick.mockResolvedValue("/tmp/safe/Plan copy.markdown");
    const { keep, reload } = show();
    fireEvent.click(screen.getByRole("button", { name: "Save draft copy…" }));
    expect(await screen.findByText(/Draft body saved to Plan copy.markdown/)).toBeInTheDocument();
    expect(pick).toHaveBeenCalledWith(expect.any(String), "Plan copy.markdown", [
      { name: "Markdown", extensions: ["md", "markdown"] },
    ]);
    expect(invoke).toHaveBeenCalledExactlyOnceWith("doc_create", {
      root: "/tmp/safe/",
      payload: { path: "Plan copy.markdown", markdown: "Intro\r\n草稿\r\nEnd", draftCopy: true },
    });
    expect(keep).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("keeps both options after cancelling, choosing a non-Page or failing a copy", async () => {
    pick
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce("/tmp/a.pdf")
      .mockResolvedValueOnce("/tmp/a.md");
    invoke.mockRejectedValue(new Error("document already exists"));
    const { keep, reload } = show();
    const save = screen.getByRole("button", { name: "Save draft copy…" });
    for (let attempt = 0; attempt < 3; attempt++) {
      fireEvent.click(save);
      await waitFor(() => expect(save).toBeEnabled());
      expect(invoke).toHaveBeenCalledTimes(attempt === 2 ? 1 : 0);
      if (attempt === 0) expect(screen.queryByText(/Could not save/)).toBeNull();
      else expect(screen.getByText(/Could not save/)).toBeInTheDocument();
    }
    expect(keep).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
