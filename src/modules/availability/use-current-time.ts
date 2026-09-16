"use client";

import { useEffect, useState } from "react";

export function useCurrentTime() {
  const [now, setNow] = useState<Date>();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    const update = () => {
      clearTimeout(timer);
      const current = new Date();
      setNow(current);
      // Os inícios são em minutos inteiros: recalcula na próxima virada.
      timer = setTimeout(update, 60_000 - (current.getTime() % 60_000));
    };

    update();
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return now;
}
