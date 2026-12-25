import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

const IDLE_MS = 2500;

// True once the pointer has rested for a while, only while `active`. Call `wake` on any sign of the user.
export default function useIdle(active: boolean, container: RefObject<HTMLElement | null>) {
  const [idle, setIdle] = useState(false);
  const timer = useRef(0);

  const rest = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      // A keyboard user on a control keeps the controls.
      if (!container.current?.querySelector(":focus-visible")) setIdle(true);
    }, IDLE_MS);
  }, [container]);

  useEffect(() => {
    if (!active) return;
    rest();
    return () => {
      clearTimeout(timer.current);
      setIdle(false);
    };
  }, [active, rest]);

  const wake = () => {
    setIdle(false);
    if (active) rest();
  };

  return { idle, wake };
}
