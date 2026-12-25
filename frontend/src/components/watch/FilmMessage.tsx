import type { ReactNode } from "react";

import { SOLID } from "@/components/watch/shared";
import { cn } from "@/lib/utils";

interface FilmMessageProps {
  children: ReactNode;
  action: string;
  onAction: () => void;
  className?: string;
}

// Stands in for the video when there is none to show.
export default function FilmMessage({ children, action, onAction, className }: FilmMessageProps) {
  return (
    <div className={cn("bg-well absolute inset-0 grid place-items-center p-6 text-center", className)}>
      <div>
        {children}
        <button type="button" onClick={onAction} className={cn(SOLID, "mt-4")}>
          {action}
        </button>
      </div>
    </div>
  );
}
