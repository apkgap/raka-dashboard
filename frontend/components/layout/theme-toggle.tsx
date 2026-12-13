"use client";

import { RiMoonLine, RiSunLine } from "@remixicon/react";

import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/layout/theme-provider";

export function ThemeToggle() {
  const { resolved, toggle } = useTheme();
  const label = resolved === "dark" ? "สลับเป็นโหมดสว่าง" : "สลับเป็นโหมดมืด";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      title={label}
      aria-label={label}
    >
      {resolved === "dark" ? <RiSunLine className="h-4 w-4" /> : <RiMoonLine className="h-4 w-4" />}
    </Button>
  );
}
