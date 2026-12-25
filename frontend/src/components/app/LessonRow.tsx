import { MoreHorizontal } from "@keyline-icons/react";
import { useEffect, useId, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import DeleteDialog from "@/components/app/DeleteDialog";
import { ApiError, isMaking, lessonName, type Lesson } from "@/lib/api";
import { prefetchLesson } from "@/lib/lessonStore";
import { cn } from "@/lib/utils";

const TITLE_MAX = 200;
const MENU_GAP = 4;
// How far a swipe moves the row: the width of the Delete button behind it.
const SWIPE_PX = 76;
// A finger that moves less than this is a tap.
const TAP_PX = 8;
const MENU_ITEM =
  "flex h-8 pointer-coarse:h-11 w-full items-center rounded-tile px-2.5 text-left text-[13px] outline-none";

interface LessonRowProps {
  lesson: Lesson;
  // Another loaded lesson has the same name.
  repeated: boolean;
  onOpen: () => void;
  onRename: (title: string) => Promise<void>;
  onDelete: () => Promise<void>;
}

export default function LessonRow({ lesson, repeated, onOpen, onRename, onDelete }: LessonRowProps) {
  const active = useLocation().pathname === `/lesson/${lesson.id}`;
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const [asking, setAsking] = useState(false);
  // The server still writes to a lesson being made, so it can't be changed yet.
  const editable = !isMaking(lesson);
  const { row, handlers, close } = useSwipe(editable);
  const prefetch = lesson.status === "ready" ? () => prefetchLesson(lesson.id) : undefined;

  if (renaming) return <RenameBox name={lessonName(lesson)} onSave={onRename} onClose={() => setRenaming(false)} />;

  return (
    <div className="group/row rounded-tile relative overflow-hidden">
      <div {...handlers} ref={row} className="relative touch-pan-y transition-[translate] duration-200">
        <Link
          to={`/lesson/${lesson.id}`}
          onClick={onOpen}
          onDoubleClick={() => editable && setRenaming(true)}
          onPointerEnter={prefetch}
          onFocus={prefetch}
          draggable={false}
          title={lesson.status === "failed" ? "Couldn't make this lesson" : lesson.topic}
          className={cn(
            "rounded-tile flex h-8 items-center gap-2.5 px-2 text-sm whitespace-nowrap transition-colors duration-200 pointer-coarse:h-11",
            active ? "text-foreground pointer-coarse:bg-accent/12" : "text-secondary-foreground hover:text-foreground",
            editable && "group-hover/row:pr-9 group-has-focus-visible/row:pr-9 pointer-coarse:pr-11",
          )}
        >
          <span className="flex-1 truncate">{lessonName(lesson)}</span>
          <RowNote lesson={lesson} repeated={repeated} />
        </Link>
        {editable && (
          <>
            <RowMenu name={lessonName(lesson)} onRename={() => setRenaming(true)} onDelete={() => setAsking(true)} />
            {/* Only a swipe reaches it; the menu has the same action for everyone else. */}
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => {
                close();
                setAsking(true);
              }}
              style={{ width: SWIPE_PX }}
              className="bg-danger/15 text-danger absolute inset-y-0 left-full text-[13px] font-medium"
            >
              Delete
            </button>
          </>
        )}
      </div>
      {asking && (
        <DeleteDialog
          title={`Delete “${lessonName(lesson)}”?`}
          text="Its videos and your notes will be deleted too. You can't undo this."
          failure="Couldn't delete this lesson. Try again."
          onClose={() => setAsking(false)}
          onDelete={async () => {
            await onDelete();
            if (active) navigate("/new", { replace: true });
          }}
        />
      )}
    </div>
  );
}

// The time for a lesson made today, the date for an older one.
function madeAt(lesson: Lesson) {
  const made = new Date(lesson.created_at);
  return made.toDateString() === new Date().toDateString()
    ? made.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : made.toLocaleDateString([], { day: "numeric", month: "short" });
}

// A lesson that isn't ready says so; lessons with the same name show when each was made, to tell them apart.
function RowNote({ lesson, repeated }: { lesson: Lesson; repeated: boolean }) {
  const failed = lesson.status === "failed";
  const note = isMaking(lesson) ? "Making" : failed ? "Failed" : repeated && madeAt(lesson);
  return note && <span className={cn("text-[11px]", failed ? "text-danger" : "text-muted-foreground")}>{note}</span>;
}

// A native popover: the browser closes it on an outside click or Esc, and the sidebar's edges can't clip it.
function RowMenu({ name, onRename, onDelete }: { name: string; onRename: () => void; onDelete: () => void }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  // Placed before it shows: under the button, or above it near the bottom of the screen.
  const place = () => {
    const { top, bottom, right } = trigger.current!.getBoundingClientRect();
    const { style } = menu.current!;
    const below = bottom + menu.current!.offsetHeight + MENU_GAP * 2 < window.innerHeight;
    style.top = below ? `${bottom + MENU_GAP}px` : "auto";
    style.bottom = below ? "auto" : `${window.innerHeight - top + MENU_GAP}px`;
    style.right = `${window.innerWidth - right}px`;
    // It stays where it opened, so a scroll would leave it beside another lesson.
    trigger
      .current!.closest("[data-lenis-prevent]")
      ?.addEventListener("scroll", () => menu.current?.hidePopover(), { once: true });
  };

  const pick = (action: () => void) => () => {
    menu.current?.hidePopover();
    action();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        popoverTarget={id}
        aria-label={`Options for ${name}`}
        className={cn(
          "text-muted-foreground hover:text-foreground rounded-tight absolute inset-y-0.5 right-0.5 grid w-7 place-items-center opacity-0 transition-opacity duration-150 pointer-coarse:inset-y-0 pointer-coarse:w-11",
          "group-hover/row:opacity-100 group-has-focus-visible/row:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 pointer-coarse:opacity-100",
        )}
      >
        <MoreHorizontal size={16} />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        onBeforeToggle={(event) => event.newState === "open" && place()}
        // Esc and Space act on the menu only, not on the lesson page's own keys.
        onKeyDown={(event) => event.stopPropagation()}
        className="rounded-row text-secondary-foreground fixed inset-auto m-0 w-[132px] bg-[#12131b] p-1 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_16px_40px_rgba(0,0,0,0.55)]"
      >
        <button
          type="button"
          onClick={pick(onRename)}
          className={cn(
            MENU_ITEM,
            "hover:text-foreground focus-visible:text-foreground hover:bg-white/6 focus-visible:bg-white/6",
          )}
        >
          Rename
        </button>
        <button
          type="button"
          onClick={pick(onDelete)}
          className={cn(MENU_ITEM, "text-danger hover:bg-danger/10 focus-visible:bg-danger/10")}
        >
          Delete
        </button>
      </div>
    </>
  );
}

interface RenameBoxProps {
  name: string;
  onSave: (title: string) => Promise<void>;
  onClose: () => void;
}

// Enter or a click elsewhere saves; Esc, an empty name or the same name changes nothing.
function RenameBox({ name, onSave, onClose }: RenameBoxProps) {
  const [text, setText] = useState(name);
  const [error, setError] = useState("");
  // Closing the box also blurs it, so only the first way out counts.
  const leaving = useRef(false);

  const cancel = () => {
    leaving.current = true;
    onClose();
  };

  const save = async () => {
    if (leaving.current) return;
    const title = text.trim();
    if (!title || title === name) return cancel();
    leaving.current = true;
    setError("");
    try {
      await onSave(title);
      onClose();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Couldn't rename this lesson. Try again.");
      leaving.current = false;
    }
  };

  return (
    <div>
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={save}
        onKeyDown={(event) => {
          event.stopPropagation();
          // Enter also ends a word in some keyboards, such as Hindi ones.
          if (event.key === "Enter" && !event.nativeEvent.isComposing) void save();
          else if (event.key === "Escape") cancel();
        }}
        maxLength={TITLE_MAX}
        autoFocus
        aria-label="Lesson name"
        // iPhones zoom the page into a box with text under 16px.
        className="text-foreground caret-accent-soft rounded-tile h-8 w-full bg-[#05060a] px-2 text-sm shadow-[inset_0_0_0_1px_rgba(155,124,255,0.55)] outline-none pointer-coarse:h-11 pointer-coarse:text-base"
      />
      {error && (
        <p role="alert" className="text-danger px-2 py-1 text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

// A finger swiping left uncovers Delete. The row follows the finger, then settles open or closed.
function useSwipe(enabled: boolean) {
  const row = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; offset: number } | null>(null);
  const moved = useRef(false);
  const [open, setOpen] = useState(false);

  const move = (offset: number, dragging = false) => {
    row.current!.style.translate = `${offset}px`;
    row.current!.style.transitionDuration = dragging ? "0s" : "";
  };
  const settle = (next: boolean) => {
    from.current = null;
    move(next ? -SWIPE_PX : 0);
    setOpen(next);
  };

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (row.current?.contains(event.target as Node)) return;
      row.current!.style.translate = "";
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const handlers = {
    onPointerDown: (event: ReactPointerEvent) => {
      moved.current = false;
      if (enabled && event.pointerType === "touch") from.current = { x: event.clientX, offset: open ? -SWIPE_PX : 0 };
    },
    onPointerMove: (event: ReactPointerEvent) => {
      if (!from.current) return;
      const by = event.clientX - from.current.x;
      if (!moved.current && Math.abs(by) < TAP_PX) return;
      moved.current = true;
      move(Math.min(0, Math.max(-SWIPE_PX, from.current.offset + by)), true);
    },
    onPointerUp: (event: ReactPointerEvent) => {
      if (from.current && moved.current) settle(from.current.offset + event.clientX - from.current.x < -SWIPE_PX / 2);
      from.current = null;
    },
    // The browser took the finger for a scroll.
    onPointerCancel: () => from.current && settle(open),
    // A swipe is not a tap, and a tap on an open row closes it instead of opening the lesson.
    onClickCapture: (event: MouseEvent) => {
      const onLink = (event.target as Element).closest("a");
      if (!moved.current && !(open && onLink)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!moved.current) settle(false);
      moved.current = false;
    },
  };

  return { row, handlers, close: () => settle(false) };
}
