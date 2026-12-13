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

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <RiLockLine className="h-5 w-5" />
              เข้าสู่ระบบ
            </CardTitle>
            <CardDescription>
              ใช้บัญชีผู้ใช้หลังบ้านที่สร้างจาก Go API
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <Alert variant="destructive" className="mb-4">
                <AlertTitle>เข้าสู่ระบบไม่สำเร็จ</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <form id="login-form-1" data-testid="login-form-1" className="space-y-4" onSubmit={handleSubmit}>
              <div id="login-div-4" data-testid="login-div-4" className="space-y-2">
                <Label htmlFor="email">อีเมล</Label>
                <Input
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
                <Label htmlFor="password">รหัสผ่าน</Label>
                <Input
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

              <Button className="w-full" type="submit" disabled={submitting}>
                {submitting && <RiLoader4Line className="h-4 w-4 animate-spin" />}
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