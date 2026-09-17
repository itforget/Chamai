"use client";
import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

export function Dialog({
  title,
  children,
  onClose,
  wide = false,
  closeDisabled = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
  closeDisabled?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const focused = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previous;
      focused?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`m-auto max-h-[min(860px,calc(100dvh-24px))] ${wide ? "w-[min(680px,calc(100%-24px))]" : "w-[min(520px,calc(100%-24px))]"} overflow-auto overscroll-contain rounded-[24px] border border-line bg-paper p-0 text-ink shadow-[0_35px_90px_rgba(11,38,30,.30)] backdrop:bg-[rgba(15,39,32,.60)] backdrop:backdrop-blur-[3px]`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!closeDisabled) onClose();
      }}
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-line bg-paper px-5 py-5 sm:px-6 sm:py-6">
        <h2
          className="m-0 pt-1.5 font-display text-xl font-extrabold leading-snug sm:text-2xl"
          id={titleId}
        >
          {title}
        </h2>
        <button
          type="button"
          className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-cream text-forest transition-colors hover:bg-mint disabled:cursor-not-allowed disabled:opacity-60"
          disabled={closeDisabled}
          onClick={onClose}
          aria-label="Fechar janela"
        >
          <X size={21} aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
