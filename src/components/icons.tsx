"use client";

/* Oreo Doodle (MIT) é a identidade; Streamline Freehand (CC BY 4.0)
   só onde o Oreo não tem glifo. Boil só onde passamos `boil`. */
import type { CSSProperties } from "react";
import { BoilFilter, DoodleIcon } from "./doodle-icons";
import type { AppTab } from "./ui";
import { iconKeyForCategory } from "@/lib/finance-categories";
import {
  StreamlineChartBar, StreamlineChartLine, StreamlineChartPie, StreamlineClock,
  StreamlineCoins, StreamlineCreditCard, StreamlineHourglass, StreamlineKeyboard,
  StreamlineMoneyBag, StreamlineMusicNote, StreamlinePiggyBank,
  StreamlineTimer, StreamlineWallet,
} from "./streamline-icons";
import {
  HabitBall, HabitBicycle, HabitBoxing, HabitCleaning, HabitCoffee,
  HabitDumbbell, HabitExercise, HabitFood, HabitFruit, HabitGraduation,
  HabitJumpRope, HabitMeditation, HabitPaw, HabitPool, HabitRunning,
  HabitSkate, HabitSleep, HabitSteps, HabitSwimming, HabitTooth,
  HabitWalking, HabitWashingHands, HabitWater, HabitYoga,
} from "./habit-icons";

export type IconProps = {
  size?: number;
  className?: string;
  style?: CSSProperties;
  strokeWidth?: number;
  boil?: boolean;
  "aria-hidden"?: boolean | "true" | "false";
};

export type AppIcon = (props: IconProps) => React.JSX.Element;

export function DoodleBoil() {
  return <BoilFilter id="doodle-boil" amplitude={2.2} duration="0.9s" />;
}

function makeIcon(name: string): AppIcon {
  function DoodleAppIcon({ size = 24, className, style, strokeWidth, boil, ...rest }: IconProps) {
    return (
      <DoodleIcon
        name={name}
        size={size}
        strokeWidth={strokeWidth}
        boilId={boil ? "doodle-boil" : undefined}
        className={className}
        style={style}
        aria-hidden={rest["aria-hidden"] ?? true}
      />
    );
  }
  DoodleAppIcon.displayName = `Doodle(${name})`;
  return DoodleAppIcon;
}

/* Streamline Ultimate/Plump, CC BY 4.0; crédito em Ajustes. Carinhas: mesmo rosto, boca muda. */
function makeStreamlineIcon(viewBox: number, body: React.ReactNode): AppIcon {
  function StreamlineAppIcon({ size = 24, className, style, boil, ...rest }: IconProps) {
    return (
      <svg width={size} height={size} viewBox={`0 0 ${viewBox} ${viewBox}`} fill="none" focusable="false"
        className={`shrink-0 ${className ?? ""}`}
        style={boil ? { ...style, filter: 'url("#doodle-boil")' } : style}
        aria-hidden={rest["aria-hidden"] ?? true}>
        {body}
      </svg>
    );
  }
  return StreamlineAppIcon;
}

export const MoodFacePessimo = makeStreamlineIcon(24, <><g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"><path d="M.75 12a11.25 11.25 0 1 0 22.5 0a11.25 11.25 0 0 0-22.5 0"/><path d="M6 11.2a1.8 1.8 0 0 0 3 0m6 0a1.8 1.8 0 0 0 3 0m-2.244 7.7a.76.76 0 0 0 .744-.9a4.5 4.5 0 0 0-8.819 0a.76.76 0 0 0 .745.9a9.33 9.33 0 0 1 7.33 0M5.25 8.166c.788.172 1.612.07 2.334-.291a3.54 3.54 0 0 0 1.684-1.643m9.566 1.934a3.69 3.69 0 0 1-4.018-1.934"/></g></>);

export const MoodFaceRuim = makeStreamlineIcon(24, <><g fill="none" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 23.25c6.213 0 11.25-5.037 11.25-11.25S18.213.75 12 .75S.75 5.787.75 12S5.787 23.25 12 23.25"/><path strokeLinecap="round" strokeLinejoin="round" d="M18.048 18a6.753 6.753 0 0 0-12.1 0"/><path d="M8.25 9.375a.375.375 0 1 1 0-.75m0 .75a.375.375 0 1 0 0-.75m7.5.75a.375.375 0 0 1 0-.75m0 .75a.375.375 0 0 0 0-.75"/></g></>);

export const MoodFaceOk = makeStreamlineIcon(24, <><g fill="none" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 23.25c6.213 0 11.25-5.037 11.25-11.25S18.213.75 12 .75S.75 5.787.75 12S5.787 23.25 12 23.25"/><path strokeLinecap="round" strokeLinejoin="round" d="M12 18a6.75 6.75 0 0 1 6.048-3.75"/><path d="M8.25 9.375a.375.375 0 1 1 0-.75m0 .75a.375.375 0 1 0 0-.75m7.5.75a.375.375 0 0 1 0-.75m0 .75a.375.375 0 0 0 0-.75"/></g></>);

export const MoodFaceBom = makeStreamlineIcon(24, <><g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"><path d="M.75 12a11.25 11.25 0 1 0 22.5 0a11.25 11.25 0 0 0-22.5 0"/><path d="M18.75 13.5a6.75 6.75 0 0 1-13.5 0m13.243-5.25a2.25 2.25 0 0 1-4.243 0m-4.5 0a2.25 2.25 0 0 1-4.243 0"/></g></>);

export const MoodFaceOtimo = makeStreamlineIcon(24, <><g fill="none" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 23.25c6.213 0 11.25-5.037 11.25-11.25S18.213.75 12 .75S.75 5.787.75 12S5.787 23.25 12 23.25"/><path strokeLinecap="round" strokeLinejoin="round" d="M5.634 14.25a.75.75 0 0 0-.707 1a7.5 7.5 0 0 0 14.146 0a.75.75 0 0 0-.707-1z"/><path d="M7.5 8.625a.375.375 0 1 1 0-.75m0 .75a.375.375 0 1 0 0-.75m9 .75a.375.375 0 0 1 0-.75m0 .75a.375.375 0 0 0 0-.75"/></g></>);

export const StreamlinePause = makeStreamlineIcon(24, <><path fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M5.14 1.22H7.1s1.96 0 1.96 1.96v17.64s0 1.96-1.96 1.96H5.14s-1.96 0-1.96-1.96V3.18s0-1.96 1.96-1.96m11.76 0h1.96s1.96 0 1.96 1.96v17.64s0 1.96-1.96 1.96H16.9s-1.96 0-1.96-1.96V3.18s0-1.96 1.96-1.96"/></>);

export const StreamlineTarget = makeStreamlineIcon(48, <><path fill="currentColor" fillRule="evenodd" d="M.5 24C.5 36.979 11.021 47.5 24 47.5S47.5 36.979 47.5 24S36.979.5 24 .5S.5 11.021.5 24m39.377-1.996c-.901-7.24-6.64-12.98-13.881-13.88q.004.062.004.126v5a2 2 0 1 1-4 0v-5q0-.064.004-.127c-7.24.901-12.98 6.64-13.88 13.881L8.25 22h5a2 2 0 1 1 0 4h-5a2 2 0 0 1-.127-.004c.901 7.24 6.64 12.98 13.88 13.88L22 39.75v-5a2 2 0 1 1 4 0v5q0 .064-.004.127c7.24-.901 12.98-6.64 13.88-13.881L39.75 26h-5a2 2 0 1 1 0-4h5q.064 0 .127.004M18 24a2 2 0 0 0 2 2h2v2a2 2 0 1 0 4 0v-2h2a2 2 0 1 0 0-4h-2v-2a2 2 0 1 0-4 0v2h-2a2 2 0 0 0-2 2" clipRule="evenodd"/></>);

export const StreamlineBed = makeStreamlineIcon(48, <><path fill="currentColor" fillRule="evenodd" d="M3.08 7.668q.43-.03.98-.03c.55 0 .692.011.98.03c1.509.096 2.356 1.331 2.417 2.697c.085 1.94.183 5.765.183 13.124c0 .986-.002 2.644-.005 3.732c.713-.017 1.568-.035 2.555-.051a7.158 7.158 0 0 1 9.486-10.011c.445-2.185 2.338-3.753 4.561-3.84c4.408-.173 8.49.075 11.867.451c6.596.735 10.905 6.507 10.905 12.831c0 .438-.07.859-.198 1.254a2.54 2.54 0 0 1 .709 1.783c-.032 4.117-.101 6.563-.165 7.993c-.06 1.375-.919 2.609-2.434 2.703q-.426.027-.97.028q-.54 0-.969-.028c-1.515-.094-2.372-1.328-2.433-2.703c-.037-.816-.075-1.962-.107-3.56c-3.044.078-8.058.155-15.925.155c-7.879 0-13.812-.078-16.954-.155a151 151 0 0 1-.106 3.564c-.06 1.366-.908 2.601-2.418 2.697q-.43.03-.98.03q-.547 0-.979-.03C1.571 40.237.724 39.001.663 37.635C.578 35.694.48 30.846.48 23.489c0-7.36.098-11.184.183-13.124C.723 9 1.571 7.764 3.08 7.668m32.572 10.168c-3.22-.359-7.093-.593-11.254-.43c-.415.016-.695.31-.727.657a44 44 0 0 0-.182 3.987c0 1.807.117 3.387.233 4.507h19.196c-.02-4.54-3.059-8.253-7.266-8.721M16.33 20.42a3.068 3.068 0 1 0 0 6.135a3.068 3.068 0 0 0 0-6.135" clipRule="evenodd"/></>);

export const MOOD_FACES: AppIcon[] = [
  MoodFacePessimo, MoodFaceRuim, MoodFaceOk, MoodFaceBom, MoodFaceOtimo,
];
export const Plus = makeIcon("plus");
export const ArrowCounterClockwise = makeIcon("undo");
export const Archive = makeIcon("archive");
export const ArrowDown = makeIcon("arrow-down");
export const ArrowDownRight = makeIcon("arrow-down");
export const ArrowRight = makeIcon("arrow-right");
export const ArrowUp = makeIcon("arrow-up");
export const CreditCard = StreamlineCreditCard;
export const PiggyBank = StreamlinePiggyBank;
export const Bed = StreamlineBed;
export const Bell = makeIcon("bell");
export const Receipt = makeIcon("receipt");
export const BookOpen = makeIcon("book-open");
export const Book = makeIcon("book");
export const Brain = makeIcon("bulb");
export const Lightbulb = makeIcon("bulb");
export const Butterfly = makeIcon("butterfly");
export const CalendarCheck = makeIcon("clipboard-check");
export const CalendarDots = makeIcon("calendar");
export const Calendar = makeIcon("calendar");
export const Camera = makeIcon("camera");
export const Carrot = makeIcon("corn");
export const Cat = makeIcon("cat");
export const ChartBar = StreamlineChartBar;
export const ChartLine = StreamlineChartLine;
export const ChartPie = StreamlineChartPie;
export const CheckCircle = makeIcon("check");
export const Check = makeIcon("check");
export const CheckSquare = makeIcon("list-checks");
export const UserCircle = makeIcon("user");
export const ClipboardText = makeIcon("clipboard-list");
export const Clock = StreamlineClock;
export const Hourglass = StreamlineHourglass;
export const X = makeIcon("x");
export const Code = makeIcon("code");
export const Coins = StreamlineCoins;
export const Gauge = makeIcon("gauge");
export const Trash = makeIcon("trash");
export const DotsSixVertical = makeIcon("ellipsis-vertical");
export const CaretDown = makeIcon("chevron-down");
export const DownloadSimple = makeIcon("download");
export const Drop = HabitWater;
export const SmileyXEyes = MoodFacePessimo;
export const Fire = makeIcon("fire");
export const Flag = makeIcon("flag");
export const FlowerTulip = makeIcon("tulip");
export const Flower = makeIcon("flower");
export const Folder = makeIcon("folder");
export const GameController = makeIcon("gamepad");
export const SquaresFour = makeIcon("layout-grid");
export const Smiley = makeIcon("smile");
export const Heart = makeIcon("heart");
export const ClockCounterClockwise = makeIcon("undo");
export const House = makeIcon("home");
export const Info = makeIcon("info");
export const SmileyWink = MoodFaceOtimo;
export const Leaf = makeIcon("leaf");
export const Plant = makeIcon("potted-plant");
export const CaretLeft = makeIcon("chevron-left");
export const ListChecks = makeIcon("list-checks");
export const SmileyMeh = MoodFaceOk;
export const Minus = makeIcon("minus");
export const Moon = makeIcon("moon");
export const MoonStars = makeIcon("moon-stars");
export const More = makeIcon("ellipsis");
export const MusicNote = StreamlineMusicNote;
export const Note = makeIcon("sticky-note");
export const Palette = makeIcon("brush");
export const Pause = StreamlinePause;
export const PencilSimple = makeIcon("pencil");
export const PushPin = makeIcon("pin");
export const Play = makeIcon("play");
export const Rainbow = makeIcon("sun");
export const Repeat = makeIcon("redo");
export const CaretRight = makeIcon("chevron-right");
export const SmileySad = MoodFaceRuim;
export const GraduationCap = HabitGraduation;
export const MagnifyingGlass = makeIcon("search");
export const Gear = makeIcon("gear");
export const Sparkle = makeIcon("stars");
export const Star = makeIcon("star");
export const Timer = StreamlineTimer;
export const CloudSun = makeIcon("clouds");
export const Sun = makeIcon("sun");
export const Target = StreamlineTarget;
export const Trophy = makeIcon("star-medal");
export const CaretUp = makeIcon("chevron-up");
export const Wallet = StreamlineWallet;
export const Warning = makeIcon("warning");

const STREAMLINE_BY_KEY: Record<string, AppIcon> = {
  "streamline-wallet": StreamlineWallet,
  "streamline-coins": StreamlineCoins,
  "streamline-money-bag": StreamlineMoneyBag,
  "streamline-credit-card": StreamlineCreditCard,
  "streamline-chart-line": StreamlineChartLine,
  "streamline-keyboard": StreamlineKeyboard,
};
const categoryIconCache = new Map<string, AppIcon>();
export function CategoryIcon({ category, subcategory, description, size = 18, className }: {
  category: string; subcategory?: string | null; description?: string;
  size?: number; className?: string;
}) {
  const key = iconKeyForCategory(category, subcategory, description);
  let Icon = (Object.hasOwn(STREAMLINE_BY_KEY, key) ? STREAMLINE_BY_KEY[key] : undefined) ?? categoryIconCache.get(key);
  if (!Icon) { Icon = makeIcon(key); categoryIconCache.set(key, Icon); }
  return <Icon size={size} className={className} aria-hidden />;
}

export type Accent = "pink" | "lavender" | "mint" | "butter" | "rose" | "violet" | "sky" | "peach" | "blue" | "cream";

export const accentVars = (a: Accent) => ({
  strong: `var(--${a})`,
  soft: `var(--${a}-soft)`,
});

export const TAB_META: Record<AppTab, { icon: AppIcon; iconFilled: AppIcon; accent: Accent }> = {
  hoje: { icon: House, iconFilled: House, accent: "pink" },
  projetos: { icon: Folder, iconFilled: Folder, accent: "peach" },
  tarefas: { icon: CheckSquare, iconFilled: CheckSquare, accent: "lavender" },
  calendario: { icon: Calendar, iconFilled: Calendar, accent: "blue" },
  habitos: { icon: Leaf, iconFilled: Leaf, accent: "mint" },
  humor: { icon: Smiley, iconFilled: Smiley, accent: "rose" },
  estudos: { icon: BookOpen, iconFilled: BookOpen, accent: "sky" },
  notas: { icon: Note, iconFilled: Note, accent: "cream" },
  financas: { icon: Receipt, iconFilled: Receipt, accent: "butter" },
  metas: { icon: makeIcon("ring"), iconFilled: makeIcon("ring"), accent: "violet" },
  ajustes: { icon: Gear, iconFilled: Gear, accent: "cream" },
};

/* chaves antigas continuam válidas pros dados salvos */
export const HABIT_ICONS: Record<string, { icon: AppIcon; label: string }> = {
  gota: { icon: HabitWater, label: "Água" },
  livro: { icon: Book, label: "Leitura" },
  passos: { icon: HabitSteps, label: "Passos" },
  caminhada: { icon: HabitWalking, label: "Caminhada" },
  haltere: { icon: HabitDumbbell, label: "Haltere" },
  exercicio: { icon: HabitExercise, label: "Exercício" },
  corrida: { icon: HabitRunning, label: "Corrida" },
  bicicleta: { icon: HabitBicycle, label: "Bicicleta" },
  natacao: { icon: HabitSwimming, label: "Natação" },
  piscina: { icon: HabitPool, label: "Piscina" },
  corda: { icon: HabitJumpRope, label: "Pular corda" },
  boxe: { icon: HabitBoxing, label: "Boxe" },
  skate: { icon: HabitSkate, label: "Skate" },
  bola: { icon: HabitBall, label: "Esporte" },
  meditacao: { icon: HabitMeditation, label: "Meditação" },
  yoga: { icon: HabitYoga, label: "Yoga" },
  lua: { icon: MoonStars, label: "Sono" },
  dormir: { icon: HabitSleep, label: "Dormir" },
  sol: { icon: Sun, label: "Manhã" },
  estrela: { icon: Star, label: "Estrela" },
  coracao: { icon: Heart, label: "Coração" },
  foco: { icon: Target, label: "Alvo" },
  check: { icon: ListChecks, label: "Feito" },
  flor: { icon: Flower, label: "Flor" },
  tulipa: { icon: FlowerTulip, label: "Tulipa" },
  folha: { icon: Leaf, label: "Folha" },
  planta: { icon: Plant, label: "Planta" },
  borboleta: { icon: Butterfly, label: "Borboleta" },
  arcoiris: { icon: Rainbow, label: "Arco-íris" },
  gato: { icon: Cat, label: "Gato" },
  patinha: { icon: HabitPaw, label: "Pet" },
  cafe: { icon: HabitCoffee, label: "Café" },
  musica: { icon: MusicNote, label: "Música" },
  comida: { icon: HabitFood, label: "Comida" },
  fruta: { icon: HabitFruit, label: "Fruta" },
  cama: { icon: Bed, label: "Cama" },
  cerebro: { icon: Brain, label: "Cérebro" },
  estudo: { icon: BookOpen, label: "Estudo" },
  formatura: { icon: HabitGraduation, label: "Curso" },
  codigo: { icon: Code, label: "Código" },
  arte: { icon: Palette, label: "Pincel" },
  foto: { icon: Camera, label: "Foto" },
  jogo: { icon: GameController, label: "Jogo" },
  ideia: { icon: Lightbulb, label: "Ideia" },
  trofeu: { icon: Trophy, label: "Troféu" },
  chama: { icon: Fire, label: "Sequência" },
  cofrinho: { icon: PiggyBank, label: "Economia" },
  nuvem: { icon: CloudSun, label: "Nuvem" },
  limpeza: { icon: HabitCleaning, label: "Limpeza" },
  dentes: { icon: HabitTooth, label: "Dentes" },
  maos: { icon: HabitWashingHands, label: "Lavar as mãos" },
  cachorro: { icon: makeIcon("dog"), label: "Cachorro" },
  coelho: { icon: makeIcon("rabbit"), label: "Coelho" },
  passaro: { icon: makeIcon("bird"), label: "Pássaro" },
  peixe: { icon: makeIcon("fish"), label: "Peixe" },
  girassol: { icon: makeIcon("sunflower"), label: "Girassol" },
  cerejeira: { icon: makeIcon("cherry-blossom"), label: "Cerejeira" },
  baloes: { icon: makeIcon("balloons"), label: "Balões" },
  carta: { icon: makeIcon("love-letter"), label: "Carta" },
  estrela_cadente: { icon: makeIcon("shooting-star"), label: "Estrela cadente" },
  neve: { icon: makeIcon("snowflake"), label: "Neve" },
  guarda_chuva: { icon: makeIcon("umbrella"), label: "Guarda-chuva" },
  lapis: { icon: makeIcon("pencil"), label: "Lápis" },
};

/* duplicados de metáfora ficam fora do seletor, válidos no salvo */
const HABIT_ICON_LEGACY = new Set(["arcoiris", "cerebro"]);
export const HABIT_ICON_KEYS = Object.keys(HABIT_ICONS).filter((k) => !HABIT_ICON_LEGACY.has(k));

export const PASTEL_COLORS = [
  "#dfa0b8", "#b3a6d9", "#8fc7ae", "#e8c97e",
  "#93bcd6", "#e5b08a", "#df9aa8", "#aec98f",
];

export function HabitIcon({
  icon,
  color,
  size = 24,
  label,
}: {
  icon: string;
  color?: string;
  size?: number;
  label?: string;
}) {
  const entry = (Object.hasOwn(HABIT_ICONS, icon) ? HABIT_ICONS[icon] : undefined) ?? HABIT_ICONS.estrela;
  const Icon = entry.icon;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center"
      style={{ width: size + 8, height: size + 8, color: color ?? "var(--accent)" }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <Icon size={size} aria-hidden />
    </span>
  );
}

// contorno do P da Schoolbell (OFL), pra marca não depender da fonte carregar
const LOGO_P = "M50 579Q48 595 45.5 610.0Q43 625 42 640Q40 658 41.5 678.0Q43 698 49.5 716.0Q56 734 68.0 748.0Q80 762 101 768Q133 777 166.0 765.5Q199 754 228 740Q256 726 283.0 710.0Q310 694 339 680Q354 673 369.0 665.0Q384 657 395.5 646.5Q407 636 414.5 621.5Q422 607 423 588Q424 568 416.5 549.0Q409 530 401 512Q356 412 286 325Q260 293 227.5 265.5Q195 238 154 230Q163 173 174.5 118.0Q186 63 201 7Q206 -12 196.5 -24.5Q187 -37 173.0 -41.0Q159 -45 144.0 -39.0Q129 -33 124 -14Q92 108 75.0 230.5Q58 353 53 480Q52 497 52.0 513.0Q52 529 51 546Q51 553 51.0 559.5Q51 566 50 572ZM121 676Q120 654 123 629Q124 618 124.5 615.0Q125 612 125 610L128 592Q131 562 131 531Q133 487 134.5 443.5Q136 400 140 356Q141 344 141.5 332.0Q142 320 144 309Q154 312 158.0 314.5Q162 317 166 319Q172 323 175 326Q200 346 217.0 366.0Q234 386 249 407Q282 453 308 502Q313 513 318.0 522.5Q323 532 328 543Q330 548 332.0 552.0Q334 556 336 561Q341 573 343 581Q343 588 340 591Q326 599 319 602Q290 616 263.0 630.5Q236 645 207 661Q193 669 178.5 676.0Q164 683 148 688Q145 689 141.5 690.0Q138 691 135 691Q128 692 127.0 691.5Q126 691 125 691Q123 688 122.5 685.0Q122 682 121 680Z";

export function LogoMark({ size = 38 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="logo-mark inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" focusable="false">
        <g transform="translate(-10 -8) scale(1.42)" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 24 12.5 C 20.5 10.1, 16.4 9.3, 11.8 9.9 C 11.2 18.2, 11.2 26.5, 11.7 34.8 C 16.2 34.3, 20.3 35.1, 23.9 37.3 C 27.6 35.1, 31.7 34.3, 36.2 34.8 C 36.8 26.5, 36.8 18.2, 36.2 9.9 C 31.6 9.3, 27.5 10.1, 24 12.5 Z"
            fill="var(--card)" stroke="var(--ink)" strokeWidth="2.35"
          />
          <path d="M 15.2 19.2 C 17.2 18.9, 19.3 19, 21.4 19.4 M 15.2 24.2 C 17.2 23.9, 19.3 24, 21.4 24.4 M 15.2 29.2 C 17.2 28.9, 19.3 29, 21.4 29.4"
            stroke="var(--pencil)" strokeWidth="1.25" opacity="0.72" />
          <rect x="25.7" y="15.4" width="10.2" height="17.2" rx="1.6"
            transform="rotate(-3 30.8 24)" fill="var(--marker)" />
          <path d="M 24 12.8 C 24.1 20.9, 24.1 29.1, 24 37.1"
            stroke="var(--ink)" strokeWidth="2.1" />
          <path d={LOGO_P} transform="translate(26.7 32.1) scale(0.0185 -0.0185)"
            fill="var(--marker-ink)" />
        </g>
      </svg>
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  accent = "pink",
  text,
}: {
  icon: AppIcon;
  accent?: Accent;
  text: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="empty-sticker" style={{ background: `var(--${accent}-soft)`, color: `var(--${accent})` }} aria-hidden>
        <Icon size={27} />
      </span>
      <span className="font-hand text-xl leading-snug text-[var(--ink)]">{text}</span>
    </span>
  );
}
