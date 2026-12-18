"use client";

import { useEffect, useMemo } from "react";
import { hourNow, todayStr } from "@/lib/dates";
import { computeReminders, fireReminderNotifications } from "@/lib/reminders";
import {
  Bell,
  CheckSquare,
  Fire,
  GraduationCap,
  Receipt,
  Warning,
} from "./icons";
import { useData } from "./DataContext";
import type { Accent, AppIcon } from "./icons";
import { Empty, SectionTitle, type Navigate } from "./ui";

const KIND_META: Record<string, { icon: AppIcon; accent: Accent }> = {
  conta: { icon: Receipt, accent: "butter" },
  tarefa: { icon: CheckSquare, accent: "lavender" },
  atrasada: { icon: Warning, accent: "rose" },
  sequencia: { icon: Fire, accent: "peach" },
  estudo: { icon: GraduationCap, accent: "sky" },
};

const KIND_LABEL: Record<string, string> = {
  conta: "conta",
  tarefa: "hoje",
  atrasada: "atrasada",
  sequencia: "sequência",
  estudo: "estudos",
};

export function Lembretes({ onNavigate }: { onNavigate?: Navigate } = {}) {
  const { data, demo } = useData();
  const today = todayStr();
  const reminders = useMemo(
    () => computeReminders(data, today, hourNow()),
    [data, today],
  );

  useEffect(() => {
    if (demo) return;
    fireReminderNotifications(reminders, today);
    const id = setInterval(
      () => fireReminderNotifications(computeReminders(data, todayStr(), hourNow()), todayStr()),
      15 * 60 * 1000,
    );
    return () => clearInterval(id);
  }, [reminders, data, today, demo]);

  return (
    <section className="card widget-card h-full min-w-0" aria-label="Lembretes">
      <SectionTitle icon={Bell} accent="butter"
        action={reminders.length > 0 ? (
          <span className="chip shrink-0 bg-[var(--butter-soft)] font-bold text-[var(--butter)]">
            {reminders.length} agora
          </span>
        ) : undefined}>
        Lembretes
      </SectionTitle>
      {reminders.length === 0 ? (
        <Empty text="Nada por agora." hint="Contas, tarefas e hábitos em risco aparecem aqui." icon={Bell} accent="butter" />
      ) : (
      <>
      <ul className="divide-y divide-dashed divide-[var(--line)]">
        {reminders.slice(0, 5).map((r) => {
          const meta = KIND_META[r.kind] ?? { icon: Bell, accent: "butter" as Accent };
          const KindIcon = meta.icon;
          return (
            <li
              key={r.id}
              className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 px-1 py-2 text-sm"
            >
              <KindIcon size={19} className="shrink-0 text-[var(--ink)] opacity-75" aria-hidden />
              {r.tab && onNavigate ? (
                <button type="button" className="min-h-11 min-w-0 flex-1 basis-24 break-words text-left font-semibold leading-snug underline decoration-dotted decoration-[var(--pencil)] underline-offset-4"
                  aria-label={`${r.title}. Abrir.`}
                  onClick={() => onNavigate(r.tab!, r.itemId)}>
                  {r.title}
                </button>
              ) : (
                <span className="min-w-0 flex-1 basis-24 break-words font-semibold leading-snug">{r.title}</span>
              )}
              <span className="basis-full break-words pl-[1.85rem] text-xs font-semibold leading-snug text-[var(--muted)] sm:basis-auto sm:pl-0">
                <span className="chip mr-1 px-2 py-0.5 font-bold text-[var(--ink)]"
                  style={{ background: `var(--${meta.accent}-soft)` }}>{KIND_LABEL[r.kind]}</span>
                {r.detail}
              </span>
            </li>
          );
        })}
      </ul>
      {reminders.length > 5 && (
        <p className="mt-1 text-xs font-semibold leading-snug text-[var(--muted)]">
          E mais {reminders.length - 5} nas outras abas.
        </p>
      )}
      </>
      )}
    </section>
  );
}
