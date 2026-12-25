import { useEffect } from "react";

/** Names the browser tab after the page, so tabs, history and screen readers can tell pages apart. */
export default function usePageTitle(page?: string) {
  useEffect(() => {
    document.title = page ? `${page} - Lerno` : "Lerno - Maths you can see";
  }, [page]);
}
