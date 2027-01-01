"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import {
  RiCameraLine,
  RiCheckLine,
  RiComputerLine,
  RiDeleteBinLine,
  RiEyeLine,
  RiEyeOffLine,
  RiKeyLine,
  RiLogoutBoxRLine,
  RiShieldUserLine,
  RiSmartphoneLine,
  RiUserLine,
  RiVipCrownLine,
} from "@remixicon/react";

import { PageHeader } from "@/components/layout/page-header";
import { ROLE_LABELS } from "@/components/settings/role-labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import * as authApi from "@/lib/api/auth";
import { formatDateTime } from "@/lib/format";
import { compressImageToWebp, formatKB } from "@/lib/image-compress";
import { useAuthStore } from "@/stores/auth";

const AVATAR_MAX_BYTES = 80 * 1024;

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

function summarizeUserAgent(ua: string): { label: string; mobile: boolean } {
  const lower = ua.toLowerCase();
  const mobile = /iphone|ipad|android|mobile/.test(lower);
  let browser = "เบราว์เซอร์";
  if (lower.includes("edg/")) browser = "Edge";
  else if (lower.includes("opr/") || lower.includes("opera")) browser = "Opera";
  else if (lower.includes("chrome/")) browser = "Chrome";
  else if (lower.includes("firefox/")) browser = "Firefox";
  else if (lower.includes("safari/")) browser = "Safari";

  let os = "";
  if (lower.includes("windows")) os = "Windows";
  else if (lower.includes("iphone")) os = "iPhone";
  else if (lower.includes("ipad")) os = "iPad";
  else if (lower.includes("mac os")) os = "macOS";
  else if (lower.includes("android")) os = "Android";
  else if (lower.includes("linux")) os = "Linux";

  return { label: os ? `${browser} · ${os}` : browser, mobile };
}

export default function AccountPage() {
  const user = useAuthStore((state) => state.user);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState(() => authApi.resolveAvatarUrl(user?.avatar_url));
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [sessions, setSessions] = useState<authApi.SessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsBusy, setSessionsBusy] = useState<string | null>(null);
  const [sessionsMsg, setSessionsMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setPhoto(authApi.resolveAvatarUrl(user?.avatar_url));
    setDisplayName(user?.display_name ?? "");
    setPhone(user?.phone ?? "");
    setBio(user?.bio ?? "");
  }, [user?.avatar_url, user?.display_name, user?.phone, user?.bio]);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const list = await authApi.listSessions();
      setSessions(list);
    } catch {
      setSessionsMsg({ type: "err", text: "ไม่สามารถโหลดรายการอุปกรณ์ที่เข้าสู่ระบบได้" });
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 50 * 1024 * 1024) {
      setAvatarMsg({
        type: "err",
        text: "เลือกรูปภาพขนาดไม่เกิน 50 MB (ระบบจะบีบเป็น WebP ≤ 80 KB ให้เอง)",
      });
      return;
    }
    setAvatarBusy(true);
    setAvatarMsg(null);
    try {
      const prepared = await buildWebpAvatar(file);
      const uploaded = await authApi.uploadAvatar(prepared.blob, prepared.filename);
      setPhoto(authApi.resolveAvatarUrl(uploaded.avatar_url));
      useAuthStore.setState((state) => ({
        user: state.user ? { ...state.user, avatar_url: uploaded.avatar_url } : state.user,
      }));
      setAvatarMsg({ type: "ok", text: `อัปเดตรูปแล้ว (WebP ${formatKB(uploaded.size_bytes)})` });
    } catch (err) {
      setAvatarMsg({
        type: "err",
        text: err instanceof Error && err.message ? err.message : "อัปโหลดรูปไม่สำเร็จ",
      });
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleAvatarRemove() {
    setAvatarBusy(true);
    setAvatarMsg(null);
    try {
      await authApi.deleteAvatar();
      setPhoto("");
      useAuthStore.setState((state) => ({
        user: state.user ? { ...state.user, avatar_url: undefined } : state.user,
      }));
      setAvatarMsg({ type: "ok", text: "ลบรูปโปรไฟล์เรียบร้อยแล้ว" });
    } catch (err) {
      setAvatarMsg({
        type: "err",
        text: err instanceof Error && err.message ? err.message : "ลบรูปไม่สำเร็จ",
      });
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    setProfileBusy(true);
    setProfileMsg(null);
    try {
      const updated = await authApi.updateProfile({
        display_name: displayName.trim(),
        phone: phone.trim(),
        bio: bio.trim(),
      });
      useAuthStore.setState({ user: updated });
      setProfileMsg({ type: "ok", text: "บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว" });
    } catch (err) {
      setProfileMsg({
        type: "err",
        text: err instanceof Error && err.message ? err.message : "บันทึกข้อมูลไม่สำเร็จ",
      });
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleChangePassword(event: FormEvent) {
    event.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 8) {
      setPwMsg({ type: "err", text: "รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร" });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: "err", text: "รหัสผ่านใหม่และการยืนยันไม่ตรงกัน" });
      return;
    }
    setPwBusy(true);
    try {
      const res = await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      const revokedText =
        res.revoked_sessions > 0
          ? ` และออกจากอุปกรณ์อื่นแล้ว ${res.revoked_sessions} เครื่อง`
          : "";
      setPwMsg({ type: "ok", text: `เปลี่ยนรหัสผ่านเรียบร้อยแล้ว${revokedText}` });
      await loadSessions();
    } catch (err) {
      setPwMsg({
        type: "err",
        text: err instanceof Error && err.message ? err.message : "เปลี่ยนรหัสผ่านไม่สำเร็จ",
      });
    } finally {
      setPwBusy(false);
    }
  }

  async function handleRevokeOne(ref: string) {
    setSessionsBusy(ref);
    setSessionsMsg(null);
    try {
      await authApi.revokeSession(ref);
      setSessions((prev) => prev.filter((item) => item.ref !== ref));
      setSessionsMsg({ type: "ok", text: "ออกจากระบบอุปกรณ์ที่เลือกแล้ว" });
    } catch (err) {
      setSessionsMsg({
        type: "err",
        text: err instanceof Error && err.message ? err.message : "ยกเลิกอุปกรณ์ไม่สำเร็จ",
      });
    } finally {
      setSessionsBusy(null);
    }
  }

  async function handleRevokeOthers() {
    setSessionsBusy("all");
    setSessionsMsg(null);
    try {
      const res = await authApi.revokeOtherSessions();
      setSessions((prev) => prev.filter((item) => item.is_current));
      setSessionsMsg({
        type: "ok",
        text:
          res.revoked > 0
            ? `ออกจากอุปกรณ์อื่นทั้งหมดแล้ว ${res.revoked} เครื่อง`
            : "ไม่มีอุปกรณ์อื่นที่กำลังเข้าสู่ระบบ",
      });
    } catch (err) {
      setSessionsMsg({
        type: "err",
        text: err instanceof Error && err.message ? err.message : "ยกเลิกอุปกรณ์อื่นไม่สำเร็จ",
      });
    } finally {
      setSessionsBusy(null);
    }
  }

  if (!user) return null;

  const roleLabel = ROLE_LABELS[user.role] ?? user.role;
  const RoleIcon = user.role === "owner" ? RiVipCrownLine : RiShieldUserLine;
  const initial = Array.from((user.display_name || user.email).trim())[0]?.toUpperCase() || "R";
  const otherSessionCount = sessions.filter((s) => !s.is_current).length;

  return (
    <div id="account-page" data-testid="account-page" className="mx-auto w-full max-w-5xl space-y-5">
      <PageHeader
        title="บัญชีและข้อมูลส่วนตัว"
        description="จัดการรูปโปรไฟล์ ข้อมูลติดต่อ รหัสผ่าน และอุปกรณ์ที่กำลังเข้าสู่ระบบ"
      />

      {/* Profile Hero Card */}
      <Card id="account-hero-card" data-testid="account-hero-card" className="overflow-hidden">
        <CardContent id="account-hero-content" className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
          <div id="account-avatar-wrap" className="relative shrink-0 self-start sm:self-center">
            <div
              id="account-avatar-circle"
              className="grid size-24 place-items-center overflow-hidden rounded-full border-2 border-[#A67C3B]/70 bg-[#1F3123] text-3xl font-semibold text-[#F0E3C2] shadow-sm"
            >
              {photo ? (
                <Image
                  id="account-avatar-img"
                  src={photo}
                  alt={user.display_name || user.email}
                  width={96}
                  height={96}
                  unoptimized
                  className="size-full object-cover"
                  onError={() => setPhoto("")}
                />
              ) : (
                initial
              )}
            </div>
            <input
              id="account-avatar-input"
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
            <button
              id="account-avatar-upload-btn"
              type="button"
              disabled={avatarBusy}
              onClick={() => fileInputRef.current?.click()}
              aria-label="เปลี่ยนรูปโปรไฟล์"
              className="absolute bottom-0 right-0 flex size-8 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow transition hover:bg-primary/90 disabled:opacity-60"
            >
              <RiCameraLine id="account-avatar-camera-icon" className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div id="account-hero-meta" className="min-w-0 flex-1 space-y-2">
            <div id="account-hero-title-row" className="flex flex-wrap items-center gap-2">
              <h2 id="account-hero-name" className="truncate text-xl font-semibold tracking-tight">
                {user.display_name?.trim() || user.email}
              </h2>
              <Badge id="account-hero-role" variant="secondary" className="inline-flex items-center gap-1">
                <RoleIcon id="account-hero-role-icon" className="size-3.5 text-ring" aria-hidden="true" />
                {roleLabel}
              </Badge>
            </div>
            <p id="account-hero-email" className="break-all text-sm text-muted-foreground">
              {user.email}
            </p>
            <div id="account-hero-dates" className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
              {user.created_at && (
                <span id="account-hero-created">
                  สร้างบัญชีเมื่อ {formatDateTime(user.created_at)}
                </span>
              )}
              {user.last_login_at && (
                <span id="account-hero-last-login">
                  เข้าสู่ระบบล่าสุด {formatDateTime(user.last_login_at)}
                </span>
              )}
            </div>
            <div id="account-hero-actions" className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                id="account-btn-change-photo"
                type="button"
                variant="outline"
                size="sm"
                disabled={avatarBusy}
                onClick={() => fileInputRef.current?.click()}
              >
                <RiCameraLine id="account-btn-cam-icon" className="mr-1.5 size-4" aria-hidden="true" />
                {photo ? "เปลี่ยนรูปโปรไฟล์" : "อัปโหลดรูปโปรไฟล์"}
              </Button>
              {photo && (
                <Button
                  id="account-btn-remove-photo"
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={avatarBusy}
                  onClick={handleAvatarRemove}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <RiDeleteBinLine id="account-btn-del-icon" className="mr-1.5 size-4" aria-hidden="true" />
                  ลบรูป
                </Button>
              )}
              <span id="account-avatar-hint" className="text-xs text-muted-foreground">
                บันทึกลงระบบ · แปลงเป็น WebP อัตโนมัติ (≤ 80 KB)
              </span>
            </div>
            {avatarMsg && (
              <p
                id="account-avatar-msg"
                role="status"
                className={
                  avatarMsg.type === "ok"
                    ? "flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400"
                    : "text-xs text-destructive"
                }
              >
                {avatarMsg.type === "ok" && <RiCheckLine id="account-avatar-ok-icon" className="size-3.5" />}
                {avatarMsg.text}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Main 2-column grid */}
      <div id="account-grid" className="grid gap-5 lg:grid-cols-2">
        {/* Personal Info Form */}
        <Card id="account-profile-card" data-testid="account-profile-card">
          <CardHeader id="account-profile-header">
            <CardTitle id="account-profile-title" className="flex items-center gap-2 text-base">
              <RiUserLine id="account-profile-icon" className="size-4 text-muted-foreground" aria-hidden="true" />
              ข้อมูลส่วนตัว
            </CardTitle>
            <CardDescription id="account-profile-desc">
              ใช้แสดงบนแถบด้านบนและข้อมูลบัญชีของคุณ
            </CardDescription>
          </CardHeader>
          <CardContent id="account-profile-content">
            <form id="account-profile-form" onSubmit={handleSaveProfile} className="space-y-4">
              <div id="account-field-name" className="space-y-1.5">
                <Label htmlFor="account-input-name">ชื่อที่แสดง</Label>
                <Input
                  id="account-input-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={80}
                  placeholder="เช่น แก๊ป · Raka Gadget"
                  autoComplete="name"
                />
              </div>

              <div id="account-field-phone" className="space-y-1.5">
                <Label htmlFor="account-input-phone">เบอร์โทรศัพท์</Label>
                <Input
                  id="account-input-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={30}
                  placeholder="เช่น 081-234-5678"
                  autoComplete="tel"
                />
              </div>

              <div id="account-field-bio" className="space-y-1.5">
                <Label htmlFor="account-input-bio">ตำแหน่ง / หมายเหตุส่วนตัว</Label>
                <textarea
                  id="account-input-bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={240}
                  rows={3}
                  placeholder="เช่น เจ้าของร้าน · ดูแลการขายและการตลาด"
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                />
                <p id="account-bio-counter" className="text-right text-[11px] text-muted-foreground tabular-nums">
                  {bio.length}/240
                </p>
              </div>

              {profileMsg && (
                <p
                  id="account-profile-msg"
                  role="status"
                  className={
                    profileMsg.type === "ok"
                      ? "flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400"
                      : "rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  }
                >
                  {profileMsg.type === "ok" && <RiCheckLine id="account-profile-ok-icon" className="size-4 shrink-0" />}
                  {profileMsg.text}
                </p>
              )}

              <div id="account-profile-submit-row" className="flex justify-end">
                <Button id="account-profile-submit" type="submit" disabled={profileBusy}>
                  {profileBusy ? "กำลังบันทึก..." : "บันทึกข้อมูลส่วนตัว"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Change Password Form */}
        <Card id="account-password-card" data-testid="account-password-card">
          <CardHeader id="account-password-header">
            <CardTitle id="account-password-title" className="flex items-center gap-2 text-base">
              <RiKeyLine id="account-password-icon" className="size-4 text-muted-foreground" aria-hidden="true" />
              เปลี่ยนรหัสผ่าน
            </CardTitle>
            <CardDescription id="account-password-desc">
              เพื่อความปลอดภัย เมื่อเปลี่ยนแล้วระบบจะออกจากอุปกรณ์อื่นทั้งหมดอัตโนมัติ
            </CardDescription>
          </CardHeader>
          <CardContent id="account-password-content">
            <form id="account-password-form" onSubmit={handleChangePassword} className="space-y-4">
              <div id="account-field-current-pw" className="space-y-1.5">
                <Label htmlFor="account-input-current-pw">รหัสผ่านปัจจุบัน</Label>
                <div id="account-wrap-current-pw" className="relative">
                  <Input
                    id="account-input-current-pw"
                    type={showCurrent ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                    className="pr-10"
                    required
                  />
                  <button
                    id="account-toggle-current-pw"
                    type="button"
                    aria-label={showCurrent ? "ซ่อนรหัสผ่านปัจจุบัน" : "แสดงรหัสผ่านปัจจุบัน"}
                    onClick={() => setShowCurrent((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showCurrent ? (
                      <RiEyeOffLine id="account-eyeoff-cur" className="size-4" />
                    ) : (
                      <RiEyeLine id="account-eye-cur" className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              <div id="account-field-new-pw" className="space-y-1.5">
                <Label htmlFor="account-input-new-pw">รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)</Label>
                <div id="account-wrap-new-pw" className="relative">
                  <Input
                    id="account-input-new-pw"
                    type={showNew ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    className="pr-10"
                    required
                  />
                  <button
                    id="account-toggle-new-pw"
                    type="button"
                    aria-label={showNew ? "ซ่อนรหัสผ่านใหม่" : "แสดงรหัสผ่านใหม่"}
                    onClick={() => setShowNew((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showNew ? (
                      <RiEyeOffLine id="account-eyeoff-new" className="size-4" />
                    ) : (
                      <RiEyeLine id="account-eye-new" className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              <div id="account-field-confirm-pw" className="space-y-1.5">
                <Label htmlFor="account-input-confirm-pw">ยืนยันรหัสผ่านใหม่</Label>
                <Input
                  id="account-input-confirm-pw"
                  type={showNew ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                />
              </div>

              {pwMsg && (
                <p
                  id="account-password-msg"
                  role="status"
                  className={
                    pwMsg.type === "ok"
                      ? "flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400"
                      : "rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  }
                >
                  {pwMsg.type === "ok" && <RiCheckLine id="account-password-ok-icon" className="size-4 shrink-0" />}
                  {pwMsg.text}
                </p>
              )}

              <div id="account-password-submit-row" className="flex justify-end">
                <Button id="account-password-submit" type="submit" disabled={pwBusy}>
                  {pwBusy ? "กำลังเปลี่ยน..." : "เปลี่ยนรหัสผ่าน"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Active Sessions Card */}
      <Card id="account-sessions-card" data-testid="account-sessions-card">
        <CardHeader id="account-sessions-header" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div id="account-sessions-title-wrap" className="space-y-1">
            <CardTitle id="account-sessions-title" className="flex items-center gap-2 text-base">
              <RiComputerLine id="account-sessions-icon" className="size-4 text-muted-foreground" aria-hidden="true" />
              อุปกรณ์ที่กำลังเข้าสู่ระบบ
            </CardTitle>
            <CardDescription id="account-sessions-desc">
              ตรวจสอบและสั่งออกจากระบบอุปกรณ์ที่ไม่คุ้นเคยได้ทันที
            </CardDescription>
          </div>
          {otherSessionCount > 0 && (
            <Button
              id="account-sessions-revoke-all"
              type="button"
              variant="outline"
              size="sm"
              disabled={sessionsBusy !== null}
              onClick={handleRevokeOthers}
              className="shrink-0 font-normal text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <RiLogoutBoxRLine id="account-sessions-revoke-icon" className="mr-1.5 size-4" aria-hidden="true" />
              ออกจากอุปกรณ์อื่นทั้งหมด ({otherSessionCount})
            </Button>
          )}
        </CardHeader>
        <CardContent id="account-sessions-content" className="space-y-3">
          {sessionsMsg && (
            <p
              id="account-sessions-msg"
              role="status"
              className={
                sessionsMsg.type === "ok"
                  ? "flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400"
                  : "rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              }
            >
              {sessionsMsg.type === "ok" && <RiCheckLine id="account-sessions-ok-icon" className="size-4 shrink-0" />}
              {sessionsMsg.text}
            </p>
          )}

          {sessionsLoading ? (
            <p id="account-sessions-loading" className="py-4 text-center text-sm text-muted-foreground">
              กำลังโหลดรายการอุปกรณ์...
            </p>
          ) : sessions.length === 0 ? (
            <p id="account-sessions-empty" className="py-4 text-center text-sm text-muted-foreground">
              ไม่พบรายการอุปกรณ์ที่กำลังเข้าสู่ระบบ
            </p>
          ) : (
            <div id="account-sessions-list" className="divide-y rounded-lg border">
              {sessions.map((session) => {
                const info = summarizeUserAgent(session.user_agent);
                const DeviceIcon = info.mobile ? RiSmartphoneLine : RiComputerLine;
                return (
                  <div
                    id={`account-session-row-${session.ref}`}
                    key={session.ref}
                    className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div id={`account-session-left-${session.ref}`} className="flex min-w-0 items-start gap-3">
                      <span
                        id={`account-session-icon-wrap-${session.ref}`}
                        className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground"
                      >
                        <DeviceIcon id={`account-session-icon-${session.ref}`} className="size-4" aria-hidden="true" />
                      </span>
                      <div id={`account-session-meta-${session.ref}`} className="min-w-0 space-y-0.5">
                        <div id={`account-session-head-${session.ref}`} className="flex flex-wrap items-center gap-2">
                          <span id={`account-session-device-${session.ref}`} className="text-sm font-medium">
                            {info.label}
                          </span>
                          {session.is_current && (
                            <Badge id={`account-session-current-${session.ref}`} variant="secondary" className="text-[11px]">
                              อุปกรณ์นี้
                            </Badge>
                          )}
                        </div>
                        <p id={`account-session-dates-${session.ref}`} className="text-xs text-muted-foreground">
                          เข้าสู่ระบบ {formatDateTime(session.created_at)} · หมดอายุ{" "}
                          {formatDateTime(session.expires_at)}
                        </p>
                      </div>
                    </div>

                    {!session.is_current && (
                      <Button
                        id={`account-session-revoke-${session.ref}`}
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={sessionsBusy !== null}
                        onClick={() => handleRevokeOne(session.ref)}
                        className="self-start font-normal text-destructive hover:bg-destructive/10 hover:text-destructive sm:self-center"
                      >
                        {sessionsBusy === session.ref ? "กำลังออก..." : "ออกจากระบบ"}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
