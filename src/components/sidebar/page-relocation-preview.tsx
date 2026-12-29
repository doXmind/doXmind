"use client";

import { ArrowRight, ChevronDown } from "@/components/icons";
import { useTranslations } from "next-intl";
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modal, ModalFooter, ModalHeader } from "@/components/ui/modal";
import { useFileStore } from "@/stores/file-store";
import { RelocationContext, type RelocationPlan } from "./use-page-relocation-confirmation";

interface Request {
  plan: RelocationPlan;
  resolve: (approved: boolean) => void;
}

export function PageRelocationPreview({ children }: { children: ReactNode }) {
  const root = useFileStore((s) => s.rootPath);
  return (
    <WorkspacePreview key={root} root={root}>
      {children}
    </WorkspacePreview>
  );
}

function WorkspacePreview({ root, children }: { root: string | null; children: ReactNode }) {
  const t = useTranslations("sidebar");
  const mounted = useRef(false);
  const pending = useRef<Request | null>(null);
  const [request, setRequest] = useState<Request | null>(null);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.resolve(false);
      pending.current = null;
    };
  }, []);

  // Planning is asynchronous. A result may arrive after its workspace or sidebar is gone.
  const confirm = useCallback(
    (plan: RelocationPlan) => {
      if (!mounted.current || pending.current || useFileStore.getState().rootPath !== root)
        return false;
      if (!plan.writes.length && !plan.skipped.length) return true;
      return new Promise<boolean>((resolve) => {
        pending.current = { plan, resolve };
        setRequest(pending.current);
      });
    },
    [root]
  );

  const finish = (approved: boolean) => {
    if (!request || pending.current !== request) return;
    pending.current = null;
    setRequest(null);
    request.resolve(approved && useFileStore.getState().rootPath === root);
  };

  return (
    <RelocationContext.Provider value={confirm}>
      {children}
      <Modal open={!!request} onClose={() => finish(false)} className="max-w-lg">
        {request && (
          <>
            <ModalHeader onClose={() => finish(false)}>{t("reviewLinks")}</ModalHeader>
            <Impact plan={request.plan} />
            <ModalFooter>
              <Button variant="ghost" onClick={() => finish(false)}>
                {t("cancel")}
              </Button>
              <Button onClick={() => finish(true)}>{t("applyRelocation")}</Button>
            </ModalFooter>
          </>
        )}
      </Modal>
    </RelocationContext.Provider>
  );
}

function Impact({ plan }: { plan: RelocationPlan }) {
  const t = useTranslations("sidebar");
  const [expanded, setExpanded] = useState(false);
  const links = plan.writes.reduce((n, write) => n + write.replacements.length, 0);

  return (
    <div className="space-y-3 break-words text-sm">
      <div className="flex items-center gap-2 rounded-md bg-muted/50 p-3 font-mono text-xs">
        <bdi className="min-w-0">{plan.relocation.fromPath}</bdi>
        <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
        <bdi className="min-w-0 font-semibold">{plan.relocation.toPath}</bdi>
      </div>
      <p>
        {t("confirmPageRelocation", {
          links,
          pages: plan.writes.length,
          skipped: plan.skipped.length,
        })}
      </p>
      <button
        type="button"
        className="flex items-center gap-1 font-medium hover:underline"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <ChevronDown aria-hidden className={expanded ? "h-4 w-4" : "h-4 w-4 -rotate-90"} />
        {expanded ? t("hideLinkDetails") : t("showLinkDetails")}
      </button>
      {expanded && (
        <div tabIndex={0} className="max-h-[38vh] space-y-3 overflow-y-auto border-t pt-3 text-xs">
          {plan.writes.map((write) => (
            <section key={write.sourceId}>
              <h3 className="mb-1 font-medium">
                <bdi>{write.sourcePath}</bdi>
              </h3>
              {write.replacements.map((change) => (
                <div
                  key={change.range.from}
                  className="grid grid-cols-[auto_1fr_auto_1fr] items-center gap-2 py-1 font-mono"
                >
                  <span className="whitespace-nowrap font-sans tabular-nums text-muted-foreground">
                    {t("linkBodyLine", { line: change.line })}
                  </span>
                  <del className="min-w-0 text-muted-foreground">
                    <bdi>{change.before}</bdi>
                  </del>
                  <ArrowRight aria-hidden className="h-3 w-3 text-muted-foreground" />
                  <ins className="min-w-0 no-underline">
                    <bdi>{change.after}</bdi>
                  </ins>
                </div>
              ))}
            </section>
          ))}
          {plan.skipped.map((item) => (
            <section key={item.sourceId + ":" + item.range.from}>
              <h3 className="mb-1 font-medium">
                <bdi>{item.sourcePath}</bdi>
              </h3>
              <span className="me-2 whitespace-nowrap tabular-nums text-muted-foreground">
                {t("linkBodyLine", { line: item.line })}
              </span>
              <bdi className="font-mono">{item.targetText}</bdi>
              <span className="ms-2 text-muted-foreground">{t(`skipReason.${item.reason}`)}</span>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
