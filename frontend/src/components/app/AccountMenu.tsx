import { ChevronsUpDown, Keyboard, Lifebuoy, LogOut } from "@keyline-icons/react";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";

import Avatar from "@/components/app/Avatar";
import DeleteDialog from "@/components/app/DeleteDialog";
import ShortcutsDialog from "@/components/app/ShortcutsDialog";
import { FADE } from "@/components/app/Sidebar";
import { CONTACT, LEGAL_LINKS } from "@/content/site-links";
import useAuth from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { userName } from "@/lib/auth";
import { forgetSaved } from "@/lib/saved";
import signOut from "@/lib/signOut";
import { cn } from "@/lib/utils";

const GAP = 8;
const WIDE = 1024;
const ITEMS = "[role=menuitem]";
const ITEM =
  "text-secondary-foreground hover:text-foreground focus-visible:text-foreground flex h-8 pointer-coarse:h-11 w-full items-center gap-2.5 rounded-tile px-2.5 text-left text-[13px] outline-none transition-colors duration-150 hover:bg-white/6 focus-visible:bg-white/6";

// The account row and its menu. The menu is drawn over the page, since the sidebar clips what leaves its edges.
export default function AccountMenu() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();
  const [help, setHelp] = useState(CONTACT);
  const [place, setPlace] = useState<{ style: CSSProperties; side: "right" | "top" }>({ style: {}, side: "top" });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  // On a wide screen it opens beside the sidebar, bottom edges aligned; in the phone drawer, above the row.
  const show = () => {
    const row = trigger.current!.getBoundingClientRect();
    const sidebar = trigger.current!.closest("aside")!.getBoundingClientRect();
    setPlace(
      window.innerWidth >= WIDE
        ? { side: "right", style: { left: sidebar.right + GAP, bottom: window.innerHeight - row.bottom } }
        : { side: "top", style: { left: row.left, bottom: window.innerHeight - row.top + 6, width: row.width } },
    );
    setHelp(CONTACT);
    setOpen(true);
  };

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>(ITEMS)?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    const resize = () => setOpen(false);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", resize);
    };
  }, [open]);

  // The menu pattern: arrows move between items, Esc closes and returns to the row, Tab leaves.
  const onKey = (event: KeyboardEvent) => {
    const items = [...menu.current!.querySelectorAll<HTMLElement>(ITEMS)];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      items[(at + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
    } else if (event.key === "Escape") {
      event.stopPropagation();
      close(true);
    } else if (event.key === "Tab") close(false);
  };

  const deleteAccount = async () => {
    await api("/account", { method: "DELETE" });
    setDeleting(false);
    // Read by the sign-in page, which the app moves to once nobody is signed in.
    navigate("/new", { replace: true, state: { deleted: true } });
    await signOut();
    forgetSaved();
  };

  if (!user) return null;
  const name = userName(user);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => (open ? close(false) : show())}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          "rounded-tile flex w-full items-center gap-2.5 px-1 py-1.5 text-left whitespace-nowrap transition-colors duration-150 hover:bg-white/4",
          open && "bg-white/4",
          "lg:group-data-rail/sidebar:px-[5px]",
        )}
      >
        <Avatar name={name} />
        <span className={cn("min-w-0 flex-1", FADE)}>
          <span className="sr-only">Account: </span>
          <b className="block text-[13px] font-medium">{name}</b>
          <small className="text-muted-foreground block truncate text-[11px]">{user.email}</small>
        </span>
        <ChevronsUpDown size={16} className={cn("text-muted-foreground mr-1 flex-none", FADE)} />
      </button>

      {createPortal(
        <div
          ref={menu}
          role="menu"
          aria-label="Account"
          inert={!open}
          onKeyDown={onKey}
          style={place.style}
          className={cn(
            "rounded-row fixed z-50 bg-[#12131b] p-1 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_16px_40px_rgba(0,0,0,0.55)]",
            place.side === "right" && "w-[248px]",
            "transition-opacity duration-[140ms] ease-out",
            !open && "pointer-events-none opacity-0",
          )}
        >
          <div className="flex items-center gap-2.5 px-2 pt-1.5 pb-2.5">
            <Avatar name={name} />
            <span className="min-w-0">
              <b className="block truncate text-[13px] font-medium">{name}</b>
              <small className="text-muted-foreground block truncate text-[11px]" title={user.email}>
                {user.email}
              </small>
            </span>
          </div>
          <div className="mx-1 mb-1 h-px bg-white/7" />
          <button
            type="button"
            role="menuitem"
            onClick={() =>
              navigator.clipboard.writeText(CONTACT).then(
                () => setHelp("Address copied"),
                () => setHelp(`Copy failed: ${CONTACT}`),
              )
            }
            className={cn(ITEM, "h-11")}
          >
            <Lifebuoy size={16} className="flex-none" />
            <span>
              Get help
              <small aria-live="polite" className="text-muted-foreground block text-[11px]">
                {help}
              </small>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close(false);
              setShortcuts(true);
            }}
            className={ITEM}
          >
            <Keyboard size={16} />
            Keyboard shortcuts
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              // The menu is drawn outside the app, so it closes here; otherwise it stays while the app fades out.
              close(false);
              void signOut();
            }}
            className={ITEM}
          >
            <LogOut size={16} />
            Sign out
          </button>
          <div className="mx-1 my-1 h-px bg-white/7" />
          <div className="flex">
            {LEGAL_LINKS.map(({ label, href }) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noreferrer"
                role="menuitem"
                onClick={() => close(false)}
                className={cn(ITEM, "text-muted-foreground w-auto text-xs")}
              >
                {label}
              </a>
            ))}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close(false);
              setDeleting(true);
            }}
            className={cn(ITEM, "text-muted-foreground hover:text-danger focus-visible:text-danger text-xs")}
          >
            Delete account
          </button>
        </div>,
        document.body,
      )}

      {deleting && (
        <DeleteDialog
          title="Delete your account?"
          text="Your lessons, videos and notes will be deleted. You can't undo this."
          failure="Couldn't delete your account. Try again."
          word="DELETE"
          onClose={() => setDeleting(false)}
          onDelete={deleteAccount}
        />
      )}
      <ShortcutsDialog open={shortcuts} onClose={() => setShortcuts(false)} />
    </>
  );
}
