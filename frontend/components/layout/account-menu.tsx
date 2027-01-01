"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RiArrowDownSLine,
  RiCameraLine,
  RiDeleteBinLine,
  RiLogoutBoxRLine,
  RiShieldUserLine,
  RiUserLine,
  RiVipCrownLine,
} from "@remixicon/react";

import { filterNavItems } from "@/components/layout/nav-items";
import { ROLE_LABELS } from "@/components/settings/role-labels";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import * as authApi from "@/lib/api/auth";
import { compressImageToWebp, formatKB } from "@/lib/image-compress";
import { useAuthStore } from "@/stores/auth";
import type { User } from "@/types/api";

const actionClass =
  "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-muted focus-visible:outline focus-visible:outline-ring disabled:opacity-60";

const AVATAR_MAX_BYTES = 80 * 1024; // 80 KB target after WebP compression

// Center-crop to a 256×256 square, then compress and convert to WebP (<= 80 KB).
async function buildWebpAvatar(file: File): Promise<{ blob: Blob; filename: string; bytes: number }> {
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    const side = Math.min(image.width, image.height);
    ctx.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      256,
      256,
    );
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("ไม่สามารถครอปรูปได้"))),
        "image/png",
      );
    });
    const baseName = file.name.replace(/\.[^.]+$/, "") || "avatar";
    const cropped = new File([pngBlob], `${baseName}.png`, { type: "image/png" });
    const compressed = await compressImageToWebp(cropped, AVATAR_MAX_BYTES);
    URL.revokeObjectURL(compressed.previewUrl);
    return {
      blob: compressed.blob,
      filename: compressed.filename,
      bytes: compressed.compressedBytes,
    };
  } finally {
    image.close();
  }
}

export function AccountMenu({ user }: { user: User }) {
  const router = useRouter();
  const logout = useAuthStore((state) => state.logout);
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState(() => authApi.resolveAvatarUrl(user.avatar_url));
  const [note, setNote] = useState("บันทึกลงระบบ · แปลงเป็น WebP อัตโนมัติ");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const role = ROLE_LABELS[user.role] ?? user.role;
  const canViewAccount = filterNavItems(user.role).some((item) => item.href === "/settings");
  const displayLabel = user.display_name?.trim() || user.email;
  const initial = Array.from(displayLabel.trim())[0]?.toUpperCase() || "R";
  const RoleIcon = user.role === "owner" ? RiVipCrownLine : RiShieldUserLine;

  useEffect(() => {
    setPhoto(authApi.resolveAvatarUrl(user.avatar_url));
  }, [user.avatar_url]);

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 50 * 1024 * 1024) {
      setError("เลือกรูปภาพขนาดไม่เกิน 50 MB (ระบบจะบีบเป็น WebP ≤ 80 KB ให้เอง)");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const prepared = await buildWebpAvatar(file);
      const uploaded = await authApi.uploadAvatar(prepared.blob, prepared.filename);
      const resolved = authApi.resolveAvatarUrl(uploaded.avatar_url);
      setPhoto(resolved);
      setNote(`บันทึกแล้ว · WebP ${formatKB(uploaded.size_bytes)}`);
      useAuthStore.setState((state) => ({
        user: state.user ? { ...state.user, avatar_url: uploaded.avatar_url } : state.user,
      }));
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "อัปโหลดรูปไม่สำเร็จ กรุณาลองใหม่",
      );
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    setBusy(true);
    setError("");
    try {
      await authApi.deleteAvatar();
      setPhoto("");
      setNote("บันทึกลงระบบ · แปลงเป็น WebP อัตโนมัติ");
      useAuthStore.setState((state) => ({
        user: state.user ? { ...state.user, avatar_url: undefined } : state.user,
      }));
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "ลบรูปไม่สำเร็จ กรุณาลองใหม่",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    await logout();
    router.replace("/login");
  }

  return (
    <div
      id="header-account"
      data-testid="header-account"
      className="flex items-center sm:before:mr-3 sm:before:h-6 sm:before:w-px sm:before:bg-border"
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id="header-account-trigger"
            data-testid="header-account-trigger"
            type="button"
            aria-label={`เมนูบัญชี ${user.email} · ${role}`}
            className="group flex min-h-11 items-center gap-3 rounded-xl px-1 text-left transition-colors hover:bg-muted/60 focus-visible:outline focus-visible:outline-ring data-[state=open]:bg-muted sm:py-1.5 sm:pl-2 sm:pr-2"
          >
            <span
              id="header-account-avatar"
              data-testid="header-account-avatar"
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-[#A67C3B]/70 bg-[#1F3123] text-lg font-semibold text-[#F0E3C2] sm:size-10"
            >
              {photo ? (
                <Image
                  id="header-account-photo"
                  data-testid="header-account-photo"
                  className="size-full object-cover"
                  src={photo}
                  alt=""
                  width={40}
                  height={40}
                  unoptimized
                  onError={() => setPhoto("")}
                />
              ) : (
                initial
              )}
            </span>
            <span
              id="header-account-summary"
              data-testid="header-account-summary"
              className="hidden max-w-[min(24vw,240px)] flex-col sm:flex"
            >
              <span
                id="layout-site-header-span-1"
                data-testid="layout-site-header-span-1"
                className="truncate text-sm font-medium leading-5"
              >
                {displayLabel}
              </span>
              <span
                id="layout-site-header-Badge-1"
                data-testid="layout-site-header-Badge-1"
                className="layout-site-header-Badge-1 flex items-center gap-1.5 text-xs leading-5 text-muted-foreground"
              >
                <RoleIcon
                  id="header-account-role-icon"
                  data-testid="header-account-role-icon"
                  className="size-3.5 text-ring"
                  aria-hidden="true"
                />
                {role}
              </span>
            </span>
            <RiArrowDownSLine
              id="header-account-chevron"
              data-testid="header-account-chevron"
              aria-hidden="true"
              className="hidden size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 sm:block"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          collisionPadding={10}
          sideOffset={10}
          aria-label="เมนูบัญชี"
          className="w-[min(19rem,calc(100vw-20px))] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-2"
        >
          <div
            id="header-account-details"
            data-testid="header-account-details"
            className="border-b px-3 py-2 sm:hidden"
          >
            <p id="header-account-email" data-testid="header-account-email" className="break-all font-medium">
              {displayLabel}
            </p>
            <p
              id="header-account-role"
              data-testid="header-account-role"
              className="text-xs text-muted-foreground"
            >
              {role}
            </p>
          </div>
          <input
            id="header-account-file"
            data-testid="header-account-file"
            ref={input}
            type="file"
            className="hidden"
            accept="image/*"
            aria-label="เลือกรูปโปรไฟล์"
            onChange={choosePhoto}
          />
          <button
            id="header-account-select"
            data-testid="header-account-select"
            type="button"
            className={actionClass}
            disabled={busy}
            onClick={() => input.current?.click()}
            aria-describedby="header-account-note"
          >
            <RiCameraLine
              id="header-account-camera"
              data-testid="header-account-camera"
              className="size-[18px]"
              aria-hidden="true"
            />
            {photo ? "เปลี่ยนรูปโปรไฟล์" : "เพิ่มรูปโปรไฟล์"}
          </button>
          <p
            id="header-account-note"
            data-testid="header-account-note"
            className="pb-2 pl-[42px] pr-2 text-xs text-muted-foreground"
          >
            {note}
          </p>
          {error && (
            <p
              id="header-account-error"
              data-testid="header-account-error"
              className="px-3 pb-2 text-xs text-destructive"
              role="alert"
            >
              {error}
            </p>
          )}
          {photo && (
            <button
              id="header-account-remove"
              data-testid="header-account-remove"
              type="button"
              className={actionClass}
              disabled={busy}
              onClick={removePhoto}
            >
              <RiDeleteBinLine
                id="header-account-delete-icon"
                data-testid="header-account-delete-icon"
                className="size-[18px]"
                aria-hidden="true"
              />
              ลบรูปโปรไฟล์
            </button>
          )}
          <Link
            id="header-account-profile-link"
            data-testid="header-account-profile-link"
            className={actionClass}
            href="/account"
            onClick={() => setOpen(false)}
          >
            <RiUserLine
              id="header-account-profile-icon"
              data-testid="header-account-profile-icon"
              className="size-[18px]"
              aria-hidden="true"
            />
            บัญชีและข้อมูลส่วนตัว
          </Link>
          {canViewAccount && (
            <Link
              id="header-account-settings"
              data-testid="header-account-settings"
              className={actionClass}
              href="/settings?tab=account"
              onClick={() => setOpen(false)}
            >
              <RiShieldUserLine
                id="header-account-settings-icon"
                data-testid="header-account-settings-icon"
                className="size-[18px]"
                aria-hidden="true"
              />
              บัญชีและสิทธิ์
            </Link>
          )}
          <div id="header-account-footer" data-testid="header-account-footer" className="mt-1 border-t pt-1">
            <button
              id="layout-site-header-Button-3"
              data-testid="layout-site-header-Button-3"
              type="button"
              className={`layout-site-header-Button-3 ${actionClass} text-destructive hover:bg-destructive/10`}
              disabled={busy}
              onClick={handleLogout}
            >
              <RiLogoutBoxRLine
                id="layout-site-header-RiLogoutBoxRLine-1"
                data-testid="layout-site-header-RiLogoutBoxRLine-1"
                className="size-[18px]"
                aria-hidden="true"
              />
              ออกจากระบบ
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
