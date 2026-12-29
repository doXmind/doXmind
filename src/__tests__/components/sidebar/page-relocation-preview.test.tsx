import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PageRelocationPreview } from "@/components/sidebar/page-relocation-preview";
import { usePageRelocationConfirmation } from "@/components/sidebar/use-page-relocation-confirmation";
import type { PageLinkRelocationPlan } from "@/lib/page-link-relocation";
import en from "@/messages/en.json";
import { useFileStore } from "@/stores/file-store";

const range = { from: 2, to: 5 };
const plan: PageLinkRelocationPlan = {
  relocation: { pageId: "p", fromPath: "Old.md", toPath: "New.md", expectedRevision: "A" },
  checks: [],
  writes: [
    {
      sourceId: "r",
      sourcePath: "Refs.md",
      destinationPath: "Refs.md",
      expectedRevision: "B",
      markdown: "[[New]]\nPrivate text",
      replacements: [{ kind: "wiki", targetId: "p", line: 1, range, before: "Old", after: "New" }],
    },
  ],
  skipped: [
    {
      sourceId: "s",
      sourcePath: "More.md",
      kind: "wiki",
      targetText: "Duplicate",
      line: 17,
      range,
      reason: "ambiguous",
    },
  ],
};

function fixture(input = plan) {
  const complete = vi.fn();
  function Action() {
    const confirm = usePageRelocationConfirmation();
    return <button onClick={async () => complete(await confirm(input))}>Rename</button>;
  }
  const view = render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <PageRelocationPreview>
        <Action />
      </PageRelocationPreview>
    </NextIntlClientProvider>
  );
  fireEvent.click(screen.getByText("Rename"));
  return { complete, ...view };
}

describe("link repair preview", () => {
  beforeEach(() => {
    useFileStore.setState({ rootPath: "/workspace" });
  });

  it("shows exact destinations, source paths and skipped targets before explicit approval", async () => {
    const { complete } = fixture();
    const dialog = screen.getByRole("dialog", { name: "Review link changes" });
    expect(dialog).toHaveTextContent("Old.md");
    expect(dialog).toHaveTextContent("New.md");
    expect(dialog).toHaveTextContent("Update 1 link in 1 page. Leave 1 link unchanged.");
    expect(dialog).not.toHaveTextContent("Private text");
    expect(dialog).not.toHaveTextContent("Refs.md");
    fireEvent.click(screen.getByRole("button", { name: "Show details" }));
    await waitFor(() => expect(dialog).toBeVisible());
    for (const text of ["Refs.md", "Old", "New", "More.md", "Duplicate", "Multiple matches"]) {
      expect(screen.getByText(text)).toBeVisible();
    }
    expect(screen.getByText("Old").closest("section")).toHaveTextContent("Body line 1");
    expect(screen.getByText("Duplicate").closest("section")).toHaveTextContent("Body line 17");
    expect(complete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apply changes" }));
    await Promise.resolve();
    expect(complete).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each(["escape", "cancel", "workspace switch", "unmount"])(
    "refuses the plan on %s",
    async (action) => {
      const { complete, unmount } = fixture();
      if (action === "escape") fireEvent.keyDown(document, { key: "Escape" });
      if (action === "cancel") fireEvent.click(screen.getByText("Cancel"));
      if (action === "workspace switch") act(() => useFileStore.setState({ rootPath: "/other" }));
      if (action === "unmount") unmount();
      await Promise.resolve();
      expect(complete).toHaveBeenCalledExactlyOnceWith(false);
    }
  );

  it("does not interrupt a move without link changes or warnings", async () => {
    const { complete } = fixture({ ...plan, writes: [], skipped: [] });
    await Promise.resolve();
    expect(complete).toHaveBeenCalledExactlyOnceWith(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
