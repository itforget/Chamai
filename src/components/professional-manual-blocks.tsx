"use client";

import { useState, useTransition } from "react";
import { CalendarOff, Trash2 } from "lucide-react";
import {
  addDays,
  formatDay,
  formatTime,
  localDate,
} from "@/modules/availability/engine";
import {
  addManualBusyInterval,
  deleteManualBusyInterval,
} from "@/modules/bookings/actions";
import type { BusyInterval } from "@/modules/marketplace/types";
import { StatusMessage, type StatusTone } from "./status-message";

export function ProfessionalManualBlocks({
  busy,
  professionalId,
  onRefresh,
}: {
  busy: BusyInterval[];
  professionalId: string;
  onRefresh: () => void;
}) {
  const [date, setDate] = useState(addDays(localDate(), 1));
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("18:00");
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<StatusTone>("success");
  const [pending, startTransition] = useTransition();
  const blocks = busy
    .filter(
      (item) =>
        item.professionalId === professionalId && item.kind === "manual",
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  function save() {
    const startsAt = new Date(`${date}T${start}:00-03:00`).toISOString();
    const endsAt = new Date(`${date}T${end}:00-03:00`).toISOString();
    startTransition(async () => {
      const result = await addManualBusyInterval(startsAt, endsAt);
      setMessage(result.message);
      setTone(result.ok ? "success" : "error");
      if (result.ok) onRefresh();
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const result = await deleteManualBusyInterval(id);
      setMessage(result.ok ? "Bloqueio removido." : result.message);
      setTone(result.ok ? "success" : "error");
      if (result.ok) onRefresh();
    });
  }

  return (
    <section
      className="grid gap-4 rounded-2xl border border-line bg-paper p-5"
      aria-labelledby="blocks-title"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-cream text-coral-dark">
          <CalendarOff size={19} aria-hidden="true" />
        </span>
        <div>
          <h3
            id="blocks-title"
            className="font-display text-lg font-extrabold text-forest"
          >
            Folgas e bloqueios pontuais
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-copy">
            Bloqueie férias, compromissos ou um período específico sem alterar
            sua agenda semanal.
          </p>
        </div>
      </div>
      <div className="grid gap-3 rounded-xl bg-cream p-4 sm:grid-cols-[1fr_0.8fr_0.8fr_auto] sm:items-end">
        <label className="ui-label">
          Data
          <input
            className="ui-field"
            type="date"
            min={addDays(localDate(), 1)}
            max={addDays(localDate(), 59)}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <label className="ui-label">
          Início
          <input
            className="ui-field"
            type="time"
            step="1800"
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        </label>
        <label className="ui-label">
          Fim
          <input
            className="ui-field"
            type="time"
            step="1800"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="ui-button ui-button-primary min-h-11"
          disabled={pending}
          onClick={save}
        >
          {pending ? "Salvando…" : "Bloquear"}
        </button>
      </div>
      {message && <StatusMessage message={message} tone={tone} />}
      {blocks.length > 0 && (
        <div className="grid gap-2">
          <p className="text-sm font-bold text-forest">Bloqueios futuros</p>
          {blocks.map((block) => (
            <div
              key={block.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3 text-sm"
            >
              <span>
                <strong>{formatDay(block.start)}</strong> ·{" "}
                {formatTime(block.start)}–{formatTime(block.end)}
              </span>
              <button
                type="button"
                className="ui-text-button text-action"
                disabled={pending}
                onClick={() => remove(block.id)}
              >
                <Trash2 size={15} /> Remover
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
