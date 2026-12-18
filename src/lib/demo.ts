// demo vive na memória da aba, nunca encosta na conta/banco
import { addDays, addMonths, daysInMonth, monthOf, todayStr, weekday } from "./dates";
import { emptyData, type AppData, type Task } from "./types";

export function isDemoUrl(search: string, hash: string): boolean {
  if (new URLSearchParams(search).get("demo") === "1") return true;
  return /^#\/?demo(\/|$)/.test(hash);
}

function rand(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}
const pick = <T,>(seed: string, list: T[]): T => list[Math.floor(rand(seed) * list.length)];

const iso = (date: string, time = "12:00") => `${date}T${time}:00.000Z`;

export function demoData(today = todayStr()): AppData {
  const data = emptyData();
  const mesAtual = monthOf(today);
  const mesPassado = addMonths(mesAtual, -1);
  const inicio = `${mesPassado}-01`;
  const dias: string[] = [];
  for (let d = inicio; d <= today; d = addDays(d, 1)) dias.push(d);

  data.settings = {
    ...data.settings,
    name: "Pen",
    waterGoal: 8,
    waterEnabled: true,
    monthlyBudgetCents: 350000,
    onboardingDone: true,
    dayRoutine: { wakeTime: "07:00", sleepTime: "23:00", morningReminder: true },
  };

  const habitos = [
    { id: "demo-h-treinar", name: "Treinar", icon: "haltere", color: "#f27d93", chance: 0.55, diasSemana: [1, 3, 5] },
    { id: "demo-h-ler", name: "Ler 10 páginas", icon: "livro", color: "#f6c453", chance: 0.8, diasSemana: [0, 1, 2, 3, 4, 5, 6] },
    { id: "demo-h-caminhar", name: "Caminhar", icon: "caminhada", color: "#5ec8a5", chance: 0.7, diasSemana: [0, 1, 2, 3, 4, 5, 6] },
    { id: "demo-h-dormir", name: "Dormir cedo", icon: "dormir", color: "#a78bfa", chance: 0.65, diasSemana: [0, 1, 2, 3, 4, 5, 6] },
    { id: "demo-h-celular", name: "Sem celular de manhã", icon: "sol", color: "#f6c453", chance: 0.75, diasSemana: [1, 2, 3, 4, 5] },
  ];
  data.habits = habitos.map((h) => ({
    id: h.id, name: h.name, icon: h.icon, color: h.color,
    createdAt: iso(inicio), kind: "positivo" as const,
    targetPerWeek: h.diasSemana.length,
  }));
  for (const dia of dias) {
    for (const h of habitos) {
      if (!h.diasSemana.includes(weekday(dia))) continue;
      const feito = dia === today
        ? h.id === "demo-h-ler" || h.id === "demo-h-celular"
        : rand(`${h.id}-${dia}`) < h.chance;
      if (feito) data.habitLogs.push({ id: `demo-hl-${h.id}-${dia}`, habitId: h.id, date: dia });
    }
    data.water.push({
      id: `demo-agua-${dia}`, date: dia,
      cups: dia === today ? 5 : 5 + Math.floor(rand(`agua-${dia}`) * 5),
    });
    const humor = 3 + Math.round(rand(`humor-${dia}`) * 2);
    data.checkins.push({
      id: `demo-checkin-${dia}`, date: dia,
      mood: dia === today ? 4 : humor,
      sleepHours: 6.5 + Math.round(rand(`sono-${dia}`) * 4) / 2,
      sleepQuality: 3 + Math.round(rand(`sonoq-${dia}`) * 2),
      energy: 3 + Math.round(rand(`energia-${dia}`) * 2),
      diary: rand(`diario-${dia}`) < 0.3
        ? pick(`diario-txt-${dia}`, [
            "Dia corrido, mas deu pra treinar.",
            "Gato dormiu no teclado de novo.",
            "Foco rendeu bem hoje.",
            "Mercado caro, segurar a mão.",
          ])
        : "",
    });
  }

  const projetoId = "demo-projeto-polenca";
  const projeto2Id = "demo-projeto-casa";
  data.projects = [
    { id: projetoId, name: "Polenca Control", description: "Meu Personal OS", status: "em-andamento", progress: 70, deadline: addDays(today, 20), color: "#f27d93", icon: "estrela", createdAt: iso(inicio), updatedAt: iso(today) },
    { id: projeto2Id, name: "Arrumar o quarto", description: "Doação, prateleira e cabos", status: "em-andamento", progress: 40, deadline: addDays(today, 12), color: "#5ec8a5", icon: "casa", createdAt: iso(inicio), updatedAt: iso(today) },
  ];

  let ordem = 0;
  const tarefa = (t: Partial<Task> & { id: string; title: string }): Task => ({
    done: false, priority: "media", dueDate: null, dueTime: null, pinned: false,
    list: "geral", recurrence: "nenhuma", completedAt: null,
    createdAt: iso(inicio), subtasks: [], notes: "", sortOrder: ordem++,
    snoozed: false, projectId: null, tags: [], ...t,
  });
  const feitas = ["Revisar orçamento", "Ligar pra mãe", "Trocar areia do gato", "Estudar 1h", "Organizar downloads", "Pagar fatura", "Agendar dentista", "Limpar geladeira"];
  dias.filter((d) => weekday(d) !== 0 && rand(`tarefa-${d}`) < 0.55).forEach((dia, i) => {
    data.tasks.push(tarefa({
      id: `demo-t-feita-${dia}`, title: feitas[i % feitas.length],
      done: true, dueDate: dia, completedAt: iso(dia, "18:30"),
      projectId: i % 3 === 0 ? projetoId : null,
    }));
  });
  data.tasks.push(
    tarefa({ id: "demo-t-hoje-1", title: "Revisar a demo do Polenca", dueDate: today, dueTime: "10:00", pinned: true, priority: "alta", projectId: projetoId }),
    tarefa({ id: "demo-t-hoje-2", title: "Treinar perna", dueDate: today, pinned: true }),
    tarefa({ id: "demo-t-hoje-3", title: "Ler 10 páginas do Pachinko", dueDate: today, pinned: true }),
    tarefa({ id: "demo-t-atrasada", title: "Responder e-mail do banco", dueDate: addDays(today, -1), priority: "alta" }),
    tarefa({ id: "demo-t-amanha", title: "Comprar presente pra Ana", dueDate: addDays(today, 1) }),
    tarefa({ id: "demo-t-semana", title: "Montar prateleira", dueDate: addDays(today, 4), projectId: projeto2Id }),
    tarefa({ id: "demo-t-compras-1", title: "comprar detergente", list: "compras", tags: ["compras"] }),
    tarefa({ id: "demo-t-compras-2", title: "comprar pipicat", list: "compras", tags: ["compras"] }),
    tarefa({ id: "demo-t-casa-1", title: "aspirar a sala", list: "casa", tags: ["casa"] }),
  );

  data.events = [
    { id: "demo-e-tenis", title: "Tenis", date: addDays(today, -7), time: "19:00", createdAt: iso(inicio), recurrence: "semanal" },
    { id: "demo-e-dentista", title: "Dentista", date: addDays(today, 2), time: "14:00", createdAt: iso(inicio), recurrence: "nenhuma" },
    { id: "demo-e-aniversario", title: "Aniversário da mãe", date: addDays(today, 9), time: null, createdAt: iso(inicio), recurrence: "nenhuma" },
    { id: "demo-e-reuniao", title: "Reunião do projeto", date: today, time: "15:00", createdAt: iso(inicio), recurrence: "nenhuma" },
  ];

  const gastos: [string, string, number][] = [
    ["Mercado da semana", "Mercado", 28490], ["Padaria", "Alimentação", 3290],
    ["iFood", "Alimentação", 5490], ["Uber", "Transporte", 2380],
    ["Churu pro gato", "Pet", 1290], ["Pipicat", "Pet", 3290],
    ["Farmácia", "Saúde", 6790], ["Cinema", "Lazer", 4200],
    ["Camiseta", "Compras", 8990], ["Curso online", "Educação", 4990],
  ];
  // conta paga vira lançamento rec-<conta>:<mês>, igual ao de verdade:
  // é por esse id que Finanças não soma o aluguel duas vezes
  const contasFixas: AppData["bills"] = [
    { id: "demo-conta-aluguel", name: "Aluguel", category: "Moradia", amountCents: 160000, dueDay: 10, active: true, createdAt: iso(inicio), kind: "fixa", direction: "gasto", startMonth: mesPassado, installmentsTotal: null, cardId: null },
    { id: "demo-conta-internet", name: "Internet", category: "Moradia", amountCents: 11990, dueDay: 12, active: true, createdAt: iso(inicio), kind: "fixa", direction: "gasto", startMonth: mesPassado, installmentsTotal: null, cardId: null },
    { id: "demo-conta-netflix", name: "Netflix", category: "Assinaturas", amountCents: 3990, dueDay: 15, active: true, createdAt: iso(inicio), kind: "assinatura", direction: "gasto", startMonth: mesPassado, installmentsTotal: null, cardId: null },
    { id: "demo-conta-academia", name: "Academia", category: "Saúde", amountCents: 9900, dueDay: 8, active: true, createdAt: iso(inicio), kind: "fixa", direction: "gasto", startMonth: mesPassado, installmentsTotal: null, cardId: null },
  ];
  for (const mes of [mesPassado, mesAtual]) {
    const ultimoDia = mes === mesAtual ? Number(today.slice(8)) : daysInMonth(mes);
    const dia = (d: number) => `${mes}-${String(Math.min(d, ultimoDia)).padStart(2, "0")}`;
    data.transactions.push(
      { id: `demo-tx-salario-${mes}`, kind: "entrada", description: "Salário", category: "Salário", amountCents: 520000, date: dia(5), createdAt: iso(dia(5)) },
      { id: `demo-tx-freela-${mes}`, kind: "entrada", description: "Freela site", category: "Renda extra", amountCents: 80000, date: dia(18), createdAt: iso(dia(18)) },
    );
    for (const conta of contasFixas) {
      if (mes === mesAtual && Number(today.slice(8)) < conta.dueDay) continue;
      data.transactions.push({
        id: `rec-${conta.id}:${mes}`, kind: "gasto", description: conta.name,
        category: conta.category, amountCents: conta.amountCents,
        date: dia(conta.dueDay), createdAt: iso(dia(conta.dueDay)),
      });
    }
    for (let d = 2; d <= ultimoDia; d += 2) {
      if (rand(`gasto-${mes}-${d}`) < 0.25) continue;
      const [desc, cat, cents] = pick(`gasto-item-${mes}-${d}`, gastos);
      const valor = Math.round(cents * (0.8 + rand(`gasto-valor-${mes}-${d}`) * 0.5));
      data.transactions.push({
        id: `demo-tx-${mes}-${d}`, kind: "gasto", description: desc, category: cat,
        amountCents: valor, date: dia(d), createdAt: iso(dia(d)),
      });
    }
  }
  data.bills = contasFixas;
  data.billPayments = data.bills.flatMap((b) => [
    { id: `demo-pag-${b.id}-${mesPassado}`, billId: b.id, month: mesPassado, paidAt: iso(`${mesPassado}-${String(b.dueDay).padStart(2, "0")}`) },
    ...(Number(today.slice(8)) >= b.dueDay
      ? [{ id: `demo-pag-${b.id}-${mesAtual}`, billId: b.id, month: mesAtual, paidAt: iso(`${mesAtual}-${String(b.dueDay).padStart(2, "0")}`) }]
      : []),
  ]);
  data.cards = [{ id: "demo-cartao", name: "Nubank", closingDay: 3, dueDay: 10, createdAt: iso(inicio) }];
  data.categoryBudgets = [
    { id: "demo-limite-mercado", category: "Mercado", limitCents: 90000, createdAt: iso(inicio) },
    { id: "demo-limite-alimentacao", category: "Alimentação", limitCents: 60000, createdAt: iso(inicio) },
    { id: "demo-limite-lazer", category: "Lazer", limitCents: 30000, createdAt: iso(inicio) },
  ];

  data.goals = [
    { id: "demo-meta-treinar-passado", title: "Treinar 12x no mês", source: "habito", habitId: "demo-h-treinar", target: 12, current: 0, month: mesPassado, createdAt: iso(inicio), deadline: null, archivedAt: null, pillar: "saude", projectId: null },
    { id: "demo-meta-ler-passado", title: "Ler 20 dias", source: "habito", habitId: "demo-h-ler", target: 20, current: 0, month: mesPassado, createdAt: iso(inicio), deadline: null, archivedAt: null, pillar: "pessoal", projectId: null },
    { id: "demo-meta-guardar-passado", title: "Guardar R$ 800", source: "manual", habitId: null, target: 800, current: 650, month: mesPassado, createdAt: iso(inicio), deadline: null, archivedAt: null, pillar: "financas", projectId: null },
    { id: "demo-meta-treinar", title: "Treinar 12x no mês", source: "habito", habitId: "demo-h-treinar", target: 12, current: 0, month: mesAtual, createdAt: iso(inicio), deadline: null, archivedAt: null, pillar: "saude", projectId: null },
    { id: "demo-meta-tarefas", title: "Fechar 20 tarefas", source: "tarefas", habitId: null, target: 20, current: 0, month: mesAtual, createdAt: iso(inicio), deadline: null, archivedAt: null, pillar: "carreira", projectId: projetoId },
    { id: "demo-meta-agua", title: "Beber 200 copos de água", source: "agua", habitId: null, target: 200, current: 0, month: mesAtual, createdAt: iso(inicio), deadline: null, archivedAt: null, pillar: "saude", projectId: null },
  ];

  const materiaId = "demo-materia-ingles";
  data.subjects = [{ id: materiaId, name: "Inglês", color: "#6cb8e8", status: "em-andamento", description: "", createdAt: iso(inicio) }];
  data.studyItems = [
    { id: "demo-estudo-amanha", subjectId: materiaId, title: "Inglês — conversação", kind: "aula", date: addDays(today, 1), time: "18:00", done: false, notes: "", createdAt: iso(inicio), plannedMinutes: 25 },
    { id: "demo-estudo-hoje", subjectId: materiaId, title: "Revisar vocabulário", kind: "atividade", date: today, time: "20:00", done: false, notes: "", createdAt: iso(inicio), plannedMinutes: 15 },
  ];
  for (const dia of dias) {
    if (![1, 2, 4, 6].includes(weekday(dia))) continue;
    if (dia !== today && rand(`foco-${dia}`) < 0.2) continue;
    data.focusLogs.push({
      id: `demo-foco-${dia}`, date: dia,
      minutes: pick(`foco-min-${dia}`, [15, 25, 25, 50]),
      taskId: null, subjectId: materiaId,
      goal: pick(`foco-meta-${dia}`, ["Inglês", "Polenca Control", "Leitura", "Organizar a semana"]),
      studyItemId: null, createdAt: iso(dia, "19:00"),
    });
  }

  data.notes = [
    { id: "demo-nota-ideias", title: "Ideias pro Polenca", body: "Wrapped mensal\nContador de páginas\nCasa & compras fora de Tarefas", pinned: true, tags: ["projeto"], createdAt: iso(inicio), updatedAt: iso(today), archivedAt: null, projectId: projetoId, subjectId: null },
    { id: "demo-nota-livro", title: "Pachinko", body: "Progresso: página 214 de 528", pinned: false, tags: ["leitura"], createdAt: iso(inicio), updatedAt: iso(addDays(today, -2)), archivedAt: null, projectId: null, subjectId: null },
    { id: "demo-nota-receita", title: "Receita da mãe", body: "Bolo de cenoura: 3 cenouras, 4 ovos…", pinned: false, tags: ["casa"], createdAt: iso(inicio), updatedAt: iso(addDays(today, -5)), archivedAt: null, projectId: null, subjectId: null },
  ];
  data.reading = { title: "Pachinko", author: "Min Jin Lee", totalPages: 528, currentPage: 214 };
  return data;
}
