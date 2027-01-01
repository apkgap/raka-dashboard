"use client";

import Link from "next/link";
import {
  RiHome4Line,
  RiRefreshLine,
  RiLoginBoxLine,
  RiMoonLine,
  RiSunLine,
} from "@remixicon/react";
import { RakaMark } from "./raka-logo";
import { useTheme } from "./theme-provider";
import { errorPages } from "@/lib/error-pages";

const positions = {
  map: "0% 0%",
  gears: "50% 0%",
  lock: "100% 0%",
  clock: "0% 100%",
  sand: "50% 100%",
  plug: "100% 100%",
};

type Props = {
  code: string;
  retry?: () => void;
  title?: string;
  detail?: string;
  compact?: boolean;
  home?: string;
};
export function ErrorPage({
  code,
  retry,
  title,
  detail,
  compact = false,
  home = "/",
}: Props) {
  const { resolved, toggle } = useTheme();
  const info = errorPages[code] ?? errorPages.unknown;
  const label =
    code === "offline"
      ? "Offline"
      : code === "network" || code === "unknown"
        ? "RAKA"
        : code;
  const action =
    info.action === "login" ? "login" : retry ? "retry" : info.action;
  const actionStyle =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#183523] px-5 py-2.5 text-sm font-semibold text-[#f6e0ab] transition-colors hover:bg-[#284b35] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring dark:bg-[#1c3a29] dark:text-[#f6d68b] dark:hover:bg-[#284b35]";
  const Heading = compact ? "h2" : "h1";
  const art = (
    <div
      aria-hidden="true"
      className={
        compact
          ? "aspect-square w-24 shrink-0 sm:w-32"
          : "aspect-square w-[min(68vw,34svh,340px)] shrink-0 md:w-[49%] md:max-w-[560px]"
      }
      style={{
        backgroundImage: "url(/raka-errors.webp)",
        backgroundSize: "300% 200%",
        backgroundPosition: positions[info.art],
        backgroundRepeat: "no-repeat",
      }}
    />
  );
  return (
    <section
      data-error-code={code}
      className={
        compact
          ? "flex flex-col-reverse items-center justify-between gap-3 rounded-xl border bg-card p-5 text-center sm:flex-row sm:gap-6 sm:px-7 sm:text-left"
          : "flex min-h-dvh flex-col bg-[#f5f3ec] text-[#162e20] dark:bg-[#141413] dark:text-[#f4f0e6]"
      }
    >
      {!compact && (
        <header className="mx-auto flex w-full max-w-[1500px] items-center justify-between px-5 py-4 sm:px-10 sm:py-7 lg:px-16">
          <Link
            href="/"
            className="flex items-center gap-3 text-sm font-semibold tracking-[.14em] sm:text-base"
          >
            <RakaMark className="size-10" />
            RAKA GADGET
          </Link>
          <button
            type="button"
            onClick={toggle}
            aria-label={resolved === "dark" ? "ใช้โหมดสว่าง" : "ใช้โหมดมืด"}
            className="grid size-11 place-items-center rounded-full hover:bg-muted focus-visible:outline-ring"
          >
            {resolved === "dark" ? (
              <RiSunLine className="size-6 text-[#edce8a]" />
            ) : (
              <RiMoonLine className="size-6" />
            )}
          </button>
        </header>
      )}
      <div
        className={
          compact
            ? "contents"
            : "mx-auto flex w-full max-w-[1320px] flex-1 flex-col-reverse items-center justify-center gap-6 px-6 pb-12 text-center sm:px-10 md:flex-row md:justify-between md:text-left lg:px-16 lg:pb-20"
        }
      >
        <div className="min-w-0">
          <p
            className={`font-bold leading-none tracking-tight dark:text-[#f3d18b] ${compact ? "text-4xl" : label.length > 3 ? "text-[clamp(3rem,9vw,8rem)]" : "text-[clamp(5rem,14vw,12rem)]"}`}
          >
            {label}
          </p>
          <Heading
            className={
              compact
                ? "mt-1 text-lg font-semibold"
                : "mt-1 text-[clamp(1.65rem,3.3vw,3.25rem)] font-semibold leading-tight"
            }
          >
            {title || info.title}
          </Heading>
          <p
            className={
              compact
                ? "mt-1 text-sm text-muted-foreground"
                : "mt-3 max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg"
            }
          >
            {detail || info.detail}
          </p>
          <div className={compact ? "mt-4" : "mt-7"}>
            {action === "retry" ? (
              <button
                className={actionStyle}
                type="button"
                onClick={retry ?? (() => window.location.reload())}
              >
                <RiRefreshLine className="size-5" />
                ลองอีกครั้ง
              </button>
            ) : action === "login" ? (
              <Link className={actionStyle} href="/login">
                <RiLoginBoxLine className="size-5" />
                เข้าสู่ระบบ
              </Link>
            ) : (
              <Link className={actionStyle} href={home}>
                <RiHome4Line className="size-5" />
                {home === "/" ? "กลับหน้าหลัก" : "ไปที่สร้างออเดอร์"}
              </Link>
            )}
          </div>
        </div>
        {art}
      </div>
    </section>
  );
}
