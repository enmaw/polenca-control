import { addDays, daysInMonth, monthOf, parseDate, toDateStr, weekStart, weekday } from "./dates";
import {
  inferFinanceCategory, parseFinanceList,
  type FinanceRule, type ParsedFinance,
} from "./finance-parser";
import { detectCasaCompras } from "./casa-compras";
import type { TaskList } from "./types";
export type { FinanceRule, ParsedFinance } from "./finance-parser";

export type CaptureRecurrence = "nenhuma" | "diaria" | "semanal" | "mensal";

export type CaptureResult =
  | { kind: "tarefa"; title: string; date: string | null; time: string | null; tags: string[]; recurrence: CaptureRecurrence; projectName: string | null; list: TaskList; summary: string }
  | { kind: "evento"; title: string; date: string; time: string | null; recurrence: "nenhuma" | "semanal" | "mensal"; summary: string }
  | { kind: "conta-fixa"; name: string; amountCents: number; dueDay: number; category: string; summary: string }
  | {
      kind: "gasto" | "entrada";
      description: string;
      category: string;
      amountCents: number;
      date: string;
      summary: string;
      finance?: ParsedFinance;
    }
  | { kind: "lancamentos"; items: ParsedFinance[]; summary: string }
  | { kind: "agua"; cups: number; summary: string }
  | { kind: "nota"; title: string; body: string; tags: string[]; summary: string }
  | { kind: "projeto"; name: string; summary: string }
  | { kind: "pagar-conta"; query: string; summary: string }
  | { kind: "humor"; mood: number; note: string; summary: string }
  | { kind: "sono"; hours: number; summary: string };

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
};

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function nextWeekday(today: string, target: number): string {
  const current = weekday(today);
  let diff = (target - current + 7) % 7;
  if (diff === 0) diff = 7; // "sexta" dito numa sexta = próxima sexta
  return addDays(today, diff);
}

interface DateTimeHit {
  date: string | null;
  time: string | null;
  rest: string;
}

function extractDateTime(original: string, today: string): DateTimeHit {
  let rest = ` ${original} `;
  let date: string | null = null;
  let time: string | null = null;

  const norm = () => normalize(rest);

  const periodMatch = normalize(rest).match(/\b(\d{1,2})(?:h(\d{2}))?\s+da\s+(tarde|manha|noite)\b/);
  if (periodMatch) {
    let h = Number(periodMatch[1]);
    const m = Number(periodMatch[2] ?? 0);
    if (periodMatch[3] !== "manha" && h < 12) h += 12;
    if (h <= 23 && m <= 59) {
      time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      rest = rest.replace(new RegExp(`\\b${periodMatch[1]}(?:h\\d{2})?\\s+da\\s+(?:tarde|manh[ãa]|noite)\\b`, "i"), " ");
    }
  }

  const timeMatch = rest.match(/\b(?:as|às)?\s*(\d{1,2})(?:h(\d{2})?|:(\d{2}))\b/i);
  if (timeMatch) {
    const h = Number(timeMatch[1]);
    const m = Number(timeMatch[2] ?? timeMatch[3] ?? 0);
    if (h <= 23 && m <= 59) {
      time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      rest = rest.replace(timeMatch[0], " ");
    }
  }

  const n = norm();
  const daquiMatch = n.match(/\b(?:daqui a|daqui|em)\s+(\d+)\s+(dias?|semanas?)\b(?!\s+uteis?\b)/);
  if (daquiMatch) {
    const qty = Number(daquiMatch[1]);
    date = addDays(today, daquiMatch[2].startsWith("semana") ? qty * 7 : qty);
    rest = rest.replace(/(?:daqui a|daqui|em)\s+\d+\s+(?:dias?|semanas?)\b/i, " ");
  } else if (/\bsemana que vem\b/.test(n)) {
    const wdInNextWeek = n.match(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/);
    if (wdInNextWeek) {
      const offset = (WEEKDAYS[wdInNextWeek[1]] + 6) % 7;
      date = addDays(weekStart(today), 7 + offset);
      rest = rest.replace(
        new RegExp(`${wdInNextWeek[1].replace("c", "[cç]")}(?:-feira)?`, "i"),
        " ",
      );
    } else {
      date = addDays(today, 7);
    }
    rest = rest.replace(/\b(?:da|na|no)?\s*semana que vem\b/i, " ");
  } else if (/\bmes que vem\b/.test(n)) {
    const base = parseDate(today);
    const nextMonth = new Date(base.getFullYear(), base.getMonth() + 1, 1, 12);
    const diaInNextMonth = n.match(/\bdia\s+(\d{1,2})\b/);
    const wantedDay = diaInNextMonth ? Number(diaInNextMonth[1]) : base.getDate();
    const clamped = Math.min(wantedDay, daysInMonth(monthOf(toDateStr(nextMonth))));
    date = toDateStr(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), clamped, 12));
    rest = rest
      .replace(/\bdia\s+\d{1,2}\b/i, " ")
      .replace(/\b(?:do|no|de)?\s*m[eê]s que vem\b/i, " ");
  } else if (/\bdias? uteis?\b|\bdia util\b/.test(n)) {
    const qtyMatch = n.match(/\b(\d+)\s+dias uteis\b/);
    let remaining = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 1;
    let cursor = today;
    while (remaining > 0) {
      cursor = addDays(cursor, 1);
      const wd = weekday(cursor);
      if (wd >= 1 && wd <= 5) remaining -= 1;
    }
    date = cursor;
    rest = rest.replace(/\b(?:daqui a\s+)?(?:\d+\s+)?dias?\s+[uú]teis?\b/i, " ")
      .replace(/\bpr[oó]ximo\b/i, " ");
  } else if (/\bontem\b/.test(n)) {
    date = addDays(today, -1);
    rest = rest.replace(/\bontem\b/i, " ");
  } else if (/\bdepois de amanha\b/.test(n)) {
    date = addDays(today, 2);
    rest = rest.replace(/depois de amanh[ãa]/i, " ");
  } else if (/\bamanha\b/.test(n)) {
    date = addDays(today, 1);
    rest = rest.replace(/amanh[ãa]/i, " ");
  } else if (/\bhoje\b/.test(n)) {
    date = today;
    rest = rest.replace(/\bhoje\b/i, " ");
  } else {
    const wdMatch = n.match(
      /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/,
    );
    const dmMatch = rest.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    const diaMatch = n.match(/\bdia\s+(\d{1,2})\b/);
    if (wdMatch) {
      date = nextWeekday(today, WEEKDAYS[wdMatch[1]]);
      rest = rest.replace(
        new RegExp(`${wdMatch[1].replace("c", "[cç]")}(?:-feira)?`, "i"),
        " ",
      );
    } else if (dmMatch) {
      const d = Number(dmMatch[1]);
      const m = Number(dmMatch[2]);
      let y = dmMatch[3] ? Number(dmMatch[3]) : parseDate(today).getFullYear();
      if (y < 100) y += 2000;
      let candidate = toDateStr(new Date(y, m - 1, d, 12));
      if (!dmMatch[3] && candidate < today) {
        candidate = toDateStr(new Date(y + 1, m - 1, d, 12));
      }
      date = candidate;
      rest = rest.replace(dmMatch[0], " ");
    } else if (diaMatch) {
      const day = Number(diaMatch[1]);
      const base = parseDate(today);
      let candidate = toDateStr(new Date(base.getFullYear(), base.getMonth(), day, 12));
      if (candidate < today) {
        candidate = toDateStr(new Date(base.getFullYear(), base.getMonth() + 1, day, 12));
      }
      date = candidate;
      rest = rest.replace(/dia\s+\d{1,2}/i, " ");
    }
  }

  rest = rest
    .replace(/\s+/g, " ")
    .replace(/\s+(as|às|na|no|em|de|para|pra)\s*$/i, "")
    .trim();
  return { date, time, rest };
}

export function inferCategory(text: string, rules: FinanceRule[] = []): string {
  return inferFinanceCategory(text, rules).category;
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// interpreta a frase e decide o que registrar; nunca lança erro
export function extractTags(input: string): { text: string; tags: string[] } {
  const tags: string[] = [];
  const text = input.replace(/#([\p{L}\p{N}_-]+)/gu, (_m, raw: string) => {
    const tag = raw.toLowerCase();
    if (!tags.includes(tag)) tags.push(tag);
    return " ";
  }).replace(/\s+/g, " ").trim();
  return { text, tags };
}

function brlSummary(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function extractRecurrence(text: string): { text: string; recurrence: CaptureRecurrence } {
  const n = normalize(text);
  const patterns: [RegExp, CaptureRecurrence][] = [
    [/\b(todo dia|todos os dias|diariamente|toda manha|toda noite)\b/, "diaria"],
    [/\b(toda semana|todas as semanas|semanalmente)\b/, "semanal"],
    [/\b(todo mes|todos os meses|mensalmente)\b/, "mensal"],
  ];
  for (const [re, recurrence] of patterns) {
    if (re.test(n)) {
      const cleaned = text
        .replace(/\b(todo dia|todos os dias|diariamente|toda manh[ãa]|toda noite|toda semana|todas as semanas|semanalmente|todo m[eê]s|todos os meses|mensalmente)\b/i, " ")
        .replace(/\s+/g, " ").trim();
      return { text: cleaned, recurrence };
    }
  }
  const wd = n.match(/\btod[ao]s?\s+(?:as\s+)?(domingos?|segundas?|tercas?|quartas?|quintas?|sextas?|sabados?)\b/);
  if (wd) {
    const cleaned = text
      .replace(/\btod[ao]s?\s+(?:as\s+)?(?=(?:domingo|segunda|ter[cç]a|quarta|quinta|sexta|s[áa]bado))/i, " ")
      .replace(/\s+/g, " ").trim();
    return { text: cleaned, recurrence: "semanal" };
  }
  return { text, recurrence: "nenhuma" };
}

export interface ParseCaptureOptions {
  rules?: FinanceRule[];
  cardNames?: string[];
}

export function parseCapture(input: string, today: string, opts: ParseCaptureOptions = {}): CaptureResult {
  // teto de entrada: colar um texto gigante na busca/captura nao
  // pode travar o parser a cada tecla (a tela ja corta em 500)
  const extracted = extractTags(input.slice(0, 2000).trim());
  const text = extracted.text;
  const tags = extracted.tags;
  const n = normalize(text);

  const projectMatch = text.match(/^projeto\s*:\s*(.+)$/i);
  if (projectMatch) {
    const name = capitalize(projectMatch[1].trim());
    return { kind: "projeto", name, summary: `Projeto: ${name}` };
  }
  const noteMatch = text.match(/^nota\s*:\s*(.+)$/i);
  if (noteMatch) {
    const body = noteMatch[1].trim();
    const title = capitalize(body.split(/[.!?\n]/)[0].slice(0, 80));
    return { kind: "nota", title, body, tags, summary: `Nota: ${title}${tags.length ? ` · ${tags.map((t) => `#${t}`).join(" ")}` : ""}` };
  }

  const waterMatch =
    n.match(/(?:bebi|tomei)?\s*(\d+)\s*copos?\s*(?:de\s*)?agua/) ??
    n.match(/\+\s*(\d+)\s*(?:copos?\s*(?:de\s*)?)?agua/) ??
    n.match(/agua\s*\+\s*(\d+)/) ??
    n.match(/agua\s+(\d+)/);
  if (waterMatch && /agua|copo/.test(n)) {
    const cups = Math.max(1, Math.min(20, Number(waterMatch[1])));
    return { kind: "agua", cups, summary: `Água: +${cups} copo${cups > 1 ? "s" : ""}` };
  }

  const moodMatch = n.match(/humor\s*:?\s*([1-5])\b/);
  if (moodMatch) {
    const mood = Number(moodMatch[1]);
    const note = text
      .replace(/humor\s*:?\s*[1-5]\s*[,.\-–—]?\s*/i, "")
      .trim();
    return {
      kind: "humor",
      mood,
      note,
      summary: `Humor ${mood}/5${note ? ` — ${note}` : ""}`,
    };
  }

  const sleepMatch = n.match(/dormi\s+(\d+(?:[.,]\d+)?)\s*h/);
  if (sleepMatch) {
    const hours = Number(sleepMatch[1].replace(",", "."));
    if (hours > 0 && hours <= 24) {
      return { kind: "sono", hours, summary: `Sono: ${hours}h` };
    }
  }

  const ideaMatch = text.match(/^(?:anota\s+)?ideia\s*:\s*(.+)$/i) ??
    text.match(/^anota\s+ideia\s+(.+)$/i);
  if (ideaMatch) {
    const title = capitalize(ideaMatch[1].trim());
    return { kind: "nota", title, body: ideaMatch[1].trim(), tags, summary: `Nota (ideia): ${title}${tags.length ? ` · ${tags.map((t) => `#${t}`).join(" ")}` : ""}` };
  }

  const financeItems = parseFinanceList(text, {
    today, rules: opts.rules ?? [], cardNames: opts.cardNames ?? [],
  });
  if (financeItems.length > 1) {
    return {
      kind: "lancamentos",
      items: financeItems,
      summary: `${financeItems.length} lançamentos: ${financeItems.map((i) => i.summary).join(" · ")}`,
    };
  }
  if (financeItems.length === 1) {
    const f = financeItems[0];
    if (f.recurring === "mensal" && f.kind === "gasto" && !f.installments) {
      return {
        kind: "conta-fixa", name: f.description, amountCents: f.amountCents,
        dueDay: f.dueDay ?? parseDate(f.date).getDate(), category: f.category,
        summary: `Conta fixa: ${f.description} · ${brlSummary(f.amountCents)} todo mês, dia ${f.dueDay ?? parseDate(f.date).getDate()}`,
      };
    }
    return {
      kind: f.kind, description: f.description, category: f.category,
      amountCents: f.amountCents, date: f.date, summary: f.summary, finance: f,
    };
  }

  // Conta paga sem valor: "paguei a luz", "paguei o aluguel"
  const paidMatch = text.match(/^paguei\s+(?:a|o|as|os)?\s*(.+)$/i);
  if (paidMatch && !/\d/.test(paidMatch[1])) {
    const query = paidMatch[1].trim();
    return {
      kind: "pagar-conta",
      query,
      summary: `Marcar conta como paga: ${capitalize(query)} (se não existir, vira tarefa)`,
    };
  }

  const rec = extractRecurrence(text);
  let workingText = rec.text;
  let projectName: string | null = null;
  const projectCombo = workingText.match(/\s+(?:no|do|para o|pro)\s+projeto\s+(.+)$/i);
  if (projectCombo) {
    projectName = capitalize(projectCombo[1].trim());
    workingText = workingText.slice(0, projectCombo.index).trim();
  }
  const { date, time, rest } = extractDateTime(workingText, today);
  const finalDate = date ?? (rec.recurrence !== "nenhuma" ? today : null);
  const title = capitalize(rest || text);
  const isEvent =
    /\b(reuniao|consulta|compromisso|encontro|aniversario|aula|entrevista|dentista|medico)\b/.test(
      normalize(rest),
    );

  if (isEvent) {
    const eventDate = finalDate ?? today;
    const eventRecurrence = rec.recurrence === "semanal" || rec.recurrence === "mensal" ? rec.recurrence : "nenhuma";
    return {
      kind: "evento",
      title,
      date: eventDate,
      time,
      recurrence: eventRecurrence,
      summary: `Compromisso: ${title} em ${eventDate.split("-").reverse().join("/")}${time ? ` às ${time}` : ""}${eventRecurrence !== "nenhuma" ? ` · repete ${eventRecurrence === "semanal" ? "toda semana" : "todo mês"}` : ""}`,
    };
  }

  const casaHit = projectName ? null : detectCasaCompras(rest || text);
  const list: TaskList = tags.includes("compras")
    ? "compras"
    : tags.includes("casa")
      ? "casa"
      : (casaHit?.list ?? "geral");
  const finalTitle = casaHit && list !== "geral" ? casaHit.title : title;
  const finalTags = list === "geral" ? tags : [...new Set([list, ...tags.filter((t) => t !== "casa" && t !== "compras")])];
  const recLabel = rec.recurrence === "diaria" ? " · todo dia" : rec.recurrence === "semanal" ? " · toda semana" : rec.recurrence === "mensal" ? " · todo mês" : "";
  const destino = list === "compras"
    ? "Casa & compras · Compras"
    : list === "casa"
      ? "Casa & compras · Casa"
      : "Tarefa";
  return {
    kind: "tarefa",
    title: finalTitle,
    date: finalDate,
    time,
    tags: finalTags,
    recurrence: rec.recurrence,
    projectName,
    list,
    summary: `${destino}: ${finalTitle}${finalDate ? ` · ${finalDate.split("-").reverse().join("/")}` : ""}${time ? ` às ${time}` : ""}${recLabel}${projectName ? ` · projeto ${projectName}` : ""}${finalTags.length ? ` · ${finalTags.map((t) => `#${t}`).join(" ")}` : ""}`,
  };
}
