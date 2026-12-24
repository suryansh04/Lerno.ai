import { CircleCheck, Message, SquarePen } from "@keyline-icons/react";
import {
  CircleCheck as CircleCheckFill,
  Message as MessageFill,
  SquarePen as SquarePenFill,
} from "@keyline-icons/react/fill";

import { HINT } from "@/components/watch/shared";
import { cn } from "@/lib/utils";

export type CardName = "tutor" | "notes" | "quiz";

const ITEMS = [
  { name: "tutor", label: "Tutor", key: "T", Icon: Message, OpenIcon: MessageFill },
  { name: "notes", label: "Notes", key: "N", Icon: SquarePen, OpenIcon: SquarePenFill },
  { name: "quiz", label: "Quiz", key: "Q", Icon: CircleCheck, OpenIcon: CircleCheckFill },
] as const;

interface DockProps {
  card: CardName | null;
  onPick: (card: CardName) => void;
}

// The three tools, always in view, one tap each: a floating bar from a tablet up, a full-width bar along a phone's edge.
export default function Dock({ card, onPick }: DockProps) {
  return (
    <div
      data-dock
      className={cn(
        "fixed right-4 bottom-4 z-30 flex lg:bottom-[26px]",
        "sm:rounded-surface sm:gap-1 sm:bg-[rgba(14,13,24,0.86)] sm:p-1 sm:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09),0_12px_32px_rgba(0,0,0,0.5)]",
        "max-sm:bg-surface max-sm:right-0 max-sm:bottom-0 max-sm:left-0 max-sm:border-t max-sm:border-white/8",
        "ease-snappy transition-[right] duration-[450ms] lg:right-(--rail-edge)",
      )}
    >
      {ITEMS.map(({ name, label, key, Icon, OpenIcon }) => (
        <button
          key={name}
          type="button"
          onClick={() => onPick(name)}
          aria-label={label}
          aria-pressed={card === name}
          aria-keyshortcuts={key}
          className={cn(
            "group rounded-row relative flex h-9 items-center gap-2 px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-200",
            "max-sm:h-14 max-sm:flex-1 max-sm:flex-col max-sm:justify-center max-sm:gap-0.5 max-sm:rounded-none max-sm:px-0 max-sm:text-xs",
            card === name
              ? "sm:bg-accent/16 text-foreground max-sm:text-accent-soft sm:shadow-[inset_0_0_0_1px_rgba(155,124,255,0.35)]"
              : "text-secondary-foreground hover:text-foreground sm:hover:bg-white/6",
          )}
        >
          {card === name ? <OpenIcon size={16} /> : <Icon size={16} />}
          {label}
          <span className={HINT}>
            Press <kbd className="text-foreground font-sans">{key}</kbd>
          </span>
        </button>
      ))}
    </div>
  );
}
