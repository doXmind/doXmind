"use client";

import { createContext, useContext } from "react";
import type { FolderLinkRelocationPlan, PageLinkRelocationPlan } from "@/lib/page-link-relocation";

export type RelocationPlan = PageLinkRelocationPlan | FolderLinkRelocationPlan;
type Confirm = (plan: RelocationPlan) => boolean | Promise<boolean>;

export const RelocationContext = createContext<Confirm>(() => false);

export function usePageRelocationConfirmation() {
  return useContext(RelocationContext);
}
