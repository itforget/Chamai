"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export function Dialog({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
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
      className={`m-auto max-h-[min(860px,calc(100dvh-32px))] w-[min(520px,calc(100%-30px))] overflow-auto overscroll-contain rounded-[18px] border-0 bg-paper p-0 text-ink shadow-[0_35px_90px_rgba(11,38,30,.30)] backdrop:bg-[rgba(15,39,32,.60)] backdrop:backdrop-blur-[3px] ${wide ? "w-[min(650px,calc(100%-30px))]" : ""}`}
      aria-labelledby="dialog-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) {
          const rect = ref.current.getBoundingClientRect();
          if (
            e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom
          )
            onClose();
        }
      }}
    >
      <div className="sticky top-0 z-5 flex items-center justify-between gap-4 border-b border-[#ecebe5] bg-paper/95 px-4.5 py-5 md:px-6">
        <h2 className="m-0 font-display text-xl" id="dialog-title">
          {title}
        </h2>
        <button
          className="grid size-9 place-items-center rounded-full border-0 bg-transparent transition hover:bg-forest/8"
          onClick={onClose}
          aria-label="Fechar janela"
        >
          <X size={21} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
