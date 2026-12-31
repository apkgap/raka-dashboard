"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  RiArrowRightLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLoader4Line,
  RiLockLine,
  RiMailLine,
  RiMoonLine,
  RiSunLine,
} from "@remixicon/react";

import { useAuthStore } from "@/stores/auth";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { RakaMark } from "@/components/layout/raka-logo";
import { useTheme } from "@/components/layout/theme-provider";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const REMEMBER_EMAIL_KEY = "raka_remember_email";

export default function LoginPage() {
  const { resolved, setMode } = useTheme();
  const [visible, setVisible] = useState(false);
  const router = useRouter();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const error = useAuthStore((state) => state.error);
  const bootstrap = useAuthStore((state) => state.bootstrap);
  const login = useAuthStore((state) => state.login);
  const clearError = useAuthStore((state) => state.clearError);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBER_EMAIL_KEY);
      if (saved) {
        setEmail(saved);
        setRemember(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (status === "idle") {
      void bootstrap();
    }
  }, [bootstrap, status]);

  useEffect(() => {
    if (user) {
      router.replace("/");
    }
  }, [router, user]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      try {
        if (remember) {
          window.localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
        } else {
          window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // ignore storage errors
      }
      router.replace("/");
    } catch {
      // error is stored in the auth store
    } finally {
      setSubmitting(false);
    }
  }

  const Eye = visible ? RiEyeOffLine : RiEyeLine;

  return (
    <main
      id="login-main-1"
      data-testid="login-main-1"
      className="flex min-h-svh flex-col bg-card min-[801px]:grid min-[801px]:grid-cols-[49fr_minmax(480px,51fr)]"
    >
      <div
        id="login-art"
        data-testid="login-art"
        className="relative h-[clamp(105px,20svh,210px)] bg-primary max-[800px]:[@media(max-height:760px)]:h-20 min-[801px]:h-auto"
      >
        <Image
          id="login-engraving"
          data-testid="login-engraving"
          src="/raka-engraving.webp"
          alt=""
          fill
          priority
          sizes="(max-width: 800px) 100vw, 49vw"
          className="object-cover object-[76%_19%]"
        />
      </div>
      <section
        id="login-div-1"
        data-testid="login-div-1"
        className="flex min-w-0 flex-1 flex-col p-4 min-[361px]:p-5 min-[801px]:p-[clamp(24px,3.3vw,64px)]"
        aria-labelledby="login-CardTitle-1"
      >
        <header id="login-header" data-testid="login-header" className="flex items-center justify-between gap-2">
          <div
            id="login-div-2"
            data-testid="login-div-2"
            className="flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold tracking-[.1em] min-[801px]:gap-3 min-[801px]:text-[15px] min-[801px]:tracking-[.14em]"
          >
            <RakaMark className="size-9 max-[360px]:hidden min-[801px]:size-10" />
            RAKA GADGET
          </div>
          <div
            id="login-modes"
            data-testid="login-modes"
            className="flex rounded-full bg-muted p-1"
            role="group"
            aria-label="โหมดการแสดงผล"
          >
            {(["light", "dark"] as const).map((mode) => {
              const Icon = mode === "light" ? RiSunLine : RiMoonLine;
              return (
                <button
                  key={mode}
                  id={`login-mode-${mode}`}
                  data-testid={`login-mode-${mode}`}
                  type="button"
                  aria-pressed={resolved === mode}
                  className="flex h-9 items-center justify-center gap-1 rounded-full px-2 text-[13px] capitalize text-muted-foreground transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-ring aria-pressed:bg-card aria-pressed:text-foreground sm:gap-2 sm:px-4 sm:text-xs"
                  onClick={() => setMode(mode)}
                >
                  <Icon
                    id={`login-icon-${mode}`}
                    data-testid={`login-icon-${mode}`}
                    className="size-4"
                    aria-hidden="true"
                  />
                  {mode}
                </button>
              );
            })}
          </div>
        </header>
        <div
          id="login-Card-1"
          data-testid="login-Card-1"
          className="mx-auto flex w-full max-w-[408px] flex-1 flex-col justify-center py-6 min-[801px]:pb-16 min-[801px]:pt-12"
        >
          <div id="login-CardHeader-1" data-testid="login-CardHeader-1" className="mb-6 min-[801px]:mb-8">
            <p
              id="login-eyebrow"
              data-testid="login-eyebrow"
              className="mb-3 flex items-center gap-3 text-[12px] font-medium tracking-[.22em] text-muted-foreground before:h-0.5 before:w-8 before:bg-ring [@media(max-height:760px)]:hidden"
            >
              BACK OFFICE
            </p>
            <h1
              id="login-CardTitle-1"
              data-testid="login-CardTitle-1"
              className="text-[clamp(36px,3.2vw,48px)] font-semibold leading-tight tracking-tight"
            >
              เข้าสู่ระบบ
            </h1>
            <p
              id="login-CardDescription-1"
              data-testid="login-CardDescription-1"
              className="mt-1.5 text-muted-foreground"
            >
              เข้าใช้งานแดชบอร์ด RAKA GADGET
            </p>
          </div>
          <div id="login-CardContent-1" data-testid="login-CardContent-1" className="login-CardContent-1">
            {error && (
              <Alert id="login-Alert-1" data-testid="login-Alert-1" variant="destructive" className="mb-4">
                <AlertTitle
                  id="login-AlertTitle-1"
                  data-testid="login-AlertTitle-1"
                  className="login-AlertTitle-1"
                >
                  เข้าสู่ระบบไม่สำเร็จ
                </AlertTitle>
                <AlertDescription
                  id="login-AlertDescription-1"
                  data-testid="login-AlertDescription-1"
                  className="login-AlertDescription-1"
                >
                  {error}
                </AlertDescription>
              </Alert>
            )}
            <form
              id="login-form-1"
              data-testid="login-form-1"
              className="space-y-4 sm:space-y-5"
              onSubmit={handleSubmit}
            >
              <div id="login-div-4" data-testid="login-div-4" className="space-y-2">
                <Label id="login-Label-1" data-testid="login-Label-1" className="text-base" htmlFor="email">
                  อีเมล
                </Label>
                <div id="login-email-field" data-testid="login-email-field" className="relative">
                  <RiMailLine
                    id="login-mail"
                    data-testid="login-mail"
                    aria-hidden="true"
                    className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    id="email"
                    data-testid="login-Input-1"
                    className="login-Input-1 h-12 rounded-xl bg-background pl-12 text-base focus-visible:outline focus-visible:outline-ring sm:h-[52px]"
                    name="email"
                    type="email"
                    autoComplete="username"
                    placeholder="owner@example.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (error) clearError();
                    }}
                    required
                  />
                </div>
              </div>
              <div id="login-div-5" data-testid="login-div-5" className="space-y-2">
                <Label id="login-Label-2" data-testid="login-Label-2" className="text-base" htmlFor="password">
                  รหัสผ่าน
                </Label>
                <div id="login-password-field" data-testid="login-password-field" className="relative">
                  <RiLockLine
                    id="login-RiLockLine-1"
                    data-testid="login-RiLockLine-1"
                    aria-hidden="true"
                    className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    id="password"
                    data-testid="login-Input-2"
                    className="login-Input-2 h-12 rounded-xl bg-background px-12 text-base focus-visible:outline focus-visible:outline-ring sm:h-[52px]"
                    name="password"
                    type={visible ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (error) clearError();
                    }}
                    required
                  />
                  <button
                    id="login-reveal"
                    data-testid="login-reveal"
                    type="button"
                    className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-ring"
                    aria-label={visible ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    aria-controls="password"
                    onClick={() => setVisible(!visible)}
                  >
                    <Eye id="login-eye" data-testid="login-eye" className="size-5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <label
                id="login-remember"
                data-testid="login-remember"
                htmlFor="remember"
                className="flex w-fit cursor-pointer items-center gap-2 text-sm"
              >
                <input
                  id="remember"
                  data-testid="remember"
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  className="size-4 accent-primary"
                />
                จดจำอีเมลไว้บนเครื่องนี้
              </label>
              <Button
                id="login-Button-1"
                data-testid="login-Button-1"
                className="h-[52px] w-full gap-3 rounded-xl text-[17px] text-[#FFFCF2] focus-visible:outline focus-visible:outline-ring dark:border dark:border-[#D6AC6A]/60 dark:bg-[#09251B] dark:text-[#F4CC83] dark:hover:bg-[#182D1F]"
                type="submit"
                disabled={submitting}
              >
                {submitting ? (
                  <RiLoader4Line
                    id="login-RiLoader4Line-1"
                    data-testid="login-RiLoader4Line-1"
                    className="size-5 animate-spin"
                    aria-hidden="true"
                  />
                ) : null}
                {submitting ? "กำลังเข้าสู่ระบบ" : "เข้าสู่ระบบ"}
                {!submitting && (
                  <RiArrowRightLine
                    id="login-arrow"
                    data-testid="login-arrow"
                    className="size-5"
                    aria-hidden="true"
                  />
                )}
              </Button>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}
