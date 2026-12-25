import { cn } from "@/lib/utils";

interface ChoicesProps {
  choices: string[];
  correct: number;
  picked: number | undefined;
  onPick: (choice: number) => void;
  small?: boolean;
  // Two columns when the parent is a wide enough @container, so all the answers fit in the video box.
  wide?: boolean;
}

// Once a choice is picked, all lock: the right one turns green, a wrong pick turns red.
export default function Choices({ choices, correct, picked, onPick, small, wide }: ChoicesProps) {
  const answered = picked !== undefined;
  return (
    <div className={cn("grid gap-2", wide && "@xl:grid-cols-2")}>
      {choices.map((choice, k) => (
        <button
          key={k}
          type="button"
          disabled={answered}
          onClick={() => onPick(k)}
          className={cn(
            "text-foreground rounded-tight flex items-center gap-3 bg-white/4 text-left inset-ring inset-ring-white/10 transition-[background-color,box-shadow] duration-250",
            small ? "text-2sm px-2.5 py-2 pointer-coarse:py-3" : "text-2sm px-3.5 py-3 sm:text-base",
            !answered && "hover:bg-accent/8 hover:inset-ring-accent/45",
            answered && k === correct && "bg-success/10 inset-ring-success/55 inset-ring",
            answered && k === picked && k !== correct && "bg-danger/8 inset-ring-danger/50 inset-ring",
          )}
        >
          <span
            className={cn(
              "text-secondary-foreground rounded-tight grid flex-none place-items-center text-xs inset-ring inset-ring-white/15",
              small ? "text-2xs size-5" : "size-6",
            )}
          >
            {"ABCD"[k]}
          </span>
          {choice}
        </button>
      ))}
    </div>
  );
}
