import { useId } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight } from "@/components/icons";
import { getDisplayName } from "@/lib/document-types";
import styles from "./launch.module.css";

// At 40px the moving parts have room to separate from the paper beneath them.
const drawings = {
  write: (
    <>
      <path d="M29 12V9.5Q29 4 23.5 4h-13Q5 4 5 9.5v21Q5 36 10.5 36h9" />
      <path d="M11 11h11m-11 5h7m-7 5h3" />
      <g className={styles.pencil}>
        <path
          d="m17.5 32 1.55-6.4L31.2 13.45a3.43 3.43 0 0 1 4.85 4.85L23.9 30.45Z"
          fill="currentColor"
          fillOpacity=".09"
        />
        <path d="m28.5 16.15 4.85 4.85M19.05 25.6l4.85 4.85" />
        <path d="m17.5 32 1.55-6.4 4.85 4.85Z" fill="currentColor" stroke="none" />
      </g>
    </>
  ),
  folder: (
    <>
      <path
        d="M3.5 29V12q0-4.5 4.5-4.5h5q1.9 0 3.15 1.55l1.7 2.1q1.2 1.45 3.05 1.45H30q4 0 4 4.4v2"
        fill="currentColor"
        fillOpacity=".18"
      />
      <g className={styles.insert}>
        <path
          d="m8.5 23-1.3-8q-.45-3.1 2.65-3.6l16.2-2.65q3.1-.5 3.6 2.6L31.5 23Z"
          fill="hsl(var(--background))"
        />
        <path d="m12.3 15.7 11.4-1.85" />
      </g>
      <path
        d="m3.8 28.6 2.85-7.2q1.1-2.8 4.5-2.8h22.7q4.6 0 3.1 4.3l-2.6 7.65Q33.15 34 29.15 34H8q-5.75 0-4.2-5.4Z"
        fill="hsl(var(--background))"
      />
      <path
        d="M7 28.4 9.5 22h24.2l-2.25 6.9q-.6 1.8-2.8 1.8H8.5q-2.4 0-1.5-2.3Z"
        fill="currentColor"
        fillOpacity=".095"
        stroke="none"
      />
    </>
  ),
  daily: (
    <>
      <rect x="4.5" y="7" width="31" height="28" rx="6" />
      <path d="M5 16h30M12.5 3.5v7m15-7v7" />
      <path d="M11.5 22h.5m7.75 0h.5m-8.75 6h.5m7.75 0h.5" strokeWidth="2.8" />
      <circle className={styles.today} cx="28" cy="25" r="3.4" stroke="none" fill="currentColor" />
    </>
  ),
  resume: (
    <>
      <path d="M6.5 11q0-7 7-7h13q7 0 7 7v13q0 2-1.5 3.5L25 34.5Q23.5 36 21.5 36h-8q-7 0-7-7Z" />
      <path d="M23 35.6V30q0-4.5 4.5-4.5h5.6" fill="currentColor" fillOpacity=".12" />
      <path d="M12.5 19h13m-13 5h6" />
      <path className={styles.ribbon} d="M20 4h7v10l-3.5-2.4L20 14Z" fill="currentColor" />
    </>
  ),
};

function Artwork({ kind }: { kind: keyof typeof drawings }) {
  return (
    <svg
      className={styles.art}
      width="40"
      height="40"
      viewBox="0 0 40 40"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {drawings[kind]}
    </svg>
  );
}

export function LaunchChoice({
  kind,
  label,
  detail,
  onClick,
  disabled,
}: {
  kind: "write" | "folder" | "daily";
  label: string;
  detail: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  const description = useId();
  return (
    <button
      type="button"
      className={styles.choice}
      aria-label={label}
      aria-describedby={description}
      onClick={onClick}
      disabled={disabled}
    >
      <Artwork kind={kind} />
      <span className={styles.choiceText}>
        <span className={styles.title}>{label}</span>
        <span id={description} className={styles.detail}>
          {detail}
        </span>
      </span>
      <ArrowRight className={styles.arrow} />
    </button>
  );
}

export function ResumePage({
  path,
  line,
  workspace,
  describedBy,
  onClick,
  disabled,
}: {
  path: string;
  line: number;
  workspace?: string;
  describedBy?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  const t = useTranslations("welcome");
  const split = path.lastIndexOf("/") + 1;
  const location = [workspace, split ? path.slice(0, split - 1) : ""].filter(Boolean).join(" / ");
  const position = t("resumeLine", { line });
  return (
    <button
      type="button"
      className={styles.resume}
      onClick={onClick}
      disabled={disabled}
      aria-label={[t("continueWriting"), path, position].join(" ")}
      aria-describedby={describedBy}
      title={path}
    >
      <Artwork kind="resume" />
      <span className="min-w-0 flex-1">
        <bdi className={styles.pageTitle}>{getDisplayName(path.slice(split))}</bdi>
        <span className={styles.detail + " flex items-center gap-2"}>
          {location && (
            <span className="truncate text-left" dir="rtl">
              <bdi dir="ltr">{location}</bdi>
            </span>
          )}
          <span className="shrink-0 tabular-nums">
            {location && "·  "}
            {position}
          </span>
        </span>
      </span>
      <span className={styles.continue}>
        {t("continueWriting")}
        <ArrowRight className={styles.arrow} />
      </span>
    </button>
  );
}
