"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { RiLoader4Line, RiLockLine } from "@remixicon/react";

import { useAuthStore } from "@/stores/auth";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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

export default function LoginPage() {
  const router = useRouter();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const error = useAuthStore((state) => state.error);
  const bootstrap = useAuthStore((state) => state.bootstrap);
  const login = useAuthStore((state) => state.login);
  const clearError = useAuthStore((state) => state.clearError);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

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
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      router.replace("/");
    } catch {
      // error is stored in the auth store
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main id="login-main-1" data-testid="login-main-1" className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-10">
      <div id="login-div-1" data-testid="login-div-1" className="w-full max-w-sm">
        <div id="login-div-2" data-testid="login-div-2" className="mb-6 flex items-center gap-3">
          <span id="login-span-1" data-testid="login-span-1" className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
            R
          </span>
          <div id="login-div-3" className="login-div-3" data-testid="login-div-3">
            <p id="login-p-1" data-testid="login-p-1" className="text-sm font-semibold leading-tight">RAKA GADGET</p>
            <p id="login-p-2" data-testid="login-p-2" className="text-xs text-muted-foreground">Back-office dashboard</p>
          </div>
        </div>

        <Card data-testid="login-Card-1" id="login-Card-1" className="login-Card-1">
          <CardHeader data-testid="login-CardHeader-1" id="login-CardHeader-1" className="login-CardHeader-1">
            <CardTitle data-testid="login-CardTitle-1" id="login-CardTitle-1" className="flex items-center gap-2 text-xl">
              <RiLockLine data-testid="login-RiLockLine-1" id="login-RiLockLine-1" className="h-5 w-5" />
              เข้าสู่ระบบ
            </CardTitle>
            <CardDescription data-testid="login-CardDescription-1" id="login-CardDescription-1" className="login-CardDescription-1">
              ใช้บัญชีผู้ใช้หลังบ้านที่สร้างจาก Go API
            </CardDescription>
          </CardHeader>
          <CardContent data-testid="login-CardContent-1" id="login-CardContent-1" className="login-CardContent-1">
            {error && (
              <Alert data-testid="login-Alert-1" id="login-Alert-1" variant="destructive" className="mb-4">
                <AlertTitle data-testid="login-AlertTitle-1" id="login-AlertTitle-1" className="login-AlertTitle-1">เข้าสู่ระบบไม่สำเร็จ</AlertTitle>
                <AlertDescription data-testid="login-AlertDescription-1" id="login-AlertDescription-1" className="login-AlertDescription-1">{error}</AlertDescription>
              </Alert>
            )}

            <form id="login-form-1" data-testid="login-form-1" className="space-y-4" onSubmit={handleSubmit}>
              <div id="login-div-4" data-testid="login-div-4" className="space-y-2">
                <Label data-testid="login-Label-1" id="login-Label-1" className="login-Label-1" htmlFor="email">อีเมล</Label>
                <Input data-testid="login-Input-1" className="login-Input-1"
                  id="email"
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

              <div id="login-div-5" data-testid="login-div-5" className="space-y-2">
                <Label data-testid="login-Label-2" id="login-Label-2" className="login-Label-2" htmlFor="password">รหัสผ่าน</Label>
                <Input data-testid="login-Input-2" className="login-Input-2"
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (error) clearError();
                  }}
                  required
                />
              </div>

              <Button data-testid="login-Button-1" id="login-Button-1" className="w-full" type="submit" disabled={submitting}>
                {submitting && <RiLoader4Line data-testid="login-RiLoader4Line-1" id="login-RiLoader4Line-1" className="h-4 w-4 animate-spin" />}
                เข้าสู่ระบบ
              </Button>
            </form>

            <p id="login-p-3" data-testid="login-p-3" className="mt-4 text-center text-xs text-muted-foreground">
              Session และสิทธิ์ถูกจัดการโดย Go API
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}