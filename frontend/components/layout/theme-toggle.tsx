"use client";

import { RiMoonLine, RiSunLine } from "@remixicon/react";

import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/layout/theme-provider";

export function ThemeToggle() {
  const { resolved, toggle } = useTheme();
  const label = resolved === "dark" ? "สลับเป็นโหมดสว่าง" : "สลับเป็นโหมดมืด";

  return (
    <Button data-testid="layout-theme-toggle-Button-1" id="layout-theme-toggle-Button-1" className="layout-theme-toggle-Button-1 size-10 rounded-full text-muted-foreground focus-visible:outline focus-visible:outline-ring [&_svg]:size-[19px]"
      variant="ghost"
      size="icon"
      onClick={toggle}
      title={label}
      aria-label={label}
    >
      {resolved === "dark" ? <RiSunLine data-testid="layout-theme-toggle-RiSunLine-1" id="layout-theme-toggle-RiSunLine-1" className="h-4 w-4" /> : <RiMoonLine data-testid="layout-theme-toggle-RiMoonLine-1" id="layout-theme-toggle-RiMoonLine-1" className="h-4 w-4" />}
    </Button>
  );
}
