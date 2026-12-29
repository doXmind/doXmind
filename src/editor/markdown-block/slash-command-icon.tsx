"use client";

import {
  Code,
  GitBranch,
  Heading1,
  Heading2,
  Heading3,
  Image,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Sigma,
  Table,
  TextQuote,
} from "@/components/icons";

const glyphs = {
  Code,
  GitBranch,
  Heading1,
  Heading2,
  Heading3,
  Image,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Sigma,
  Table,
  TextQuote,
};

export function SlashCommandIcon({ name }: { name: string }) {
  const Icon = Object.hasOwn(glyphs, name) ? glyphs[name as keyof typeof glyphs] : Pilcrow;
  return <Icon className="h-4 w-4" aria-hidden="true" />;
}
