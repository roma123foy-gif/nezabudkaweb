/** Разбор свободной речи без нейросети (работает офлайн): давление/пульс/сахар + жалобы. */
export interface Free {
  pressure?: { sys: number; dia?: number };
  pulse?: number;
  sugar?: number;
  symptoms: string[];
  urgent: boolean;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/[,!?;:«»"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Пара «180 на 80» без слова «давление». Берём только правдоподобную (верхнее > нижнего, в разумных
 * пределах) и не ту, что стоит сразу после слова «пульс»/«сахар». (Копия есть в fuzzy.ts —
 * там нет импортов намеренно, чтобы selftest запускался без сборки.)
 */
export function bareBP(t: string): { sys: number; dia: number } | null {
  const re = /(?:^|\s)(\d{2,3})\s*(?:на|\/)\s*(\d{2,3})(?!\d)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (/(пульс|сахар)\S*\s*$/.test(t.slice(0, m.index))) continue;
    if (a >= 70 && a <= 260 && b >= 30 && b <= 180 && a > b) return { sys: a, dia: b };
  }
  return null;
}

const SYMPTOMS: [RegExp, string][] = [
  [/(болел[а-я]*|болит|болят)\s+голов|голов[а-я]*\s+(болел[а-я]*|болит|кружит[а-я]*)|кружит[а-я]*\s+голов|головокружен|голов[а-я]*\s+кружит/, "головная боль или головокружение"],
  [/слабост|ослаб[а-я]*|нет сил/, "слабость"],
  [/тошнит|тошнот/, "тошнота"],
  [/одышк|тяжело дышать|трудно дышать|задыха/, "одышка"],
  [/(болит|болело|колет|давит)\s+(в\s+)?(сердц|груд)|боль\s+(в\s+)?(сердц|груд)|сердце\s+(болит|колет|давит)/, "боль в груди или сердце"],
  [/сердцебиени|сердце\s+(колотится|бьется)/, "сердцебиение"],
  [/отек|отеч|опухл[а-я]*\s+ног/, "отёки"],
  [/темнеет в глазах|мушки/, "потемнение в глазах"],
];
const URGENT = /боль в груди|одышка|не могу дышать|задых|онемел|не чувствую (руку|ногу)|потерял сознан/;

export function extractFree(raw: string): Free {
  const t = norm(raw);
  const out: Free = { symptoms: [], urgent: false };

  const two = t.match(/давлени[а-я]*\D{0,18}?(\d{2,3})(?:\s*(?:на|\/|\\|-|и)\s*|\s+)(\d{2,3})(?!\d)/);
  const one = t.match(/давлени[а-я]*\D{0,18}?(\d{2,3})/);
  if (two) out.pressure = { sys: Number(two[1]), dia: Number(two[2]) };
  else if (one) out.pressure = { sys: Number(one[1]) };
  else {
    // Без слова «давление»: «180 на 80, пульс 86»
    const bare = bareBP(t);
    if (bare) out.pressure = bare;
  }

  const pulse = t.match(/пульс[а-я]*\D{0,12}?(\d{2,3})/);
  if (pulse) out.pulse = Number(pulse[1]);
  const sugar = t.match(/сахар[а-я]*\D{0,12}?(\d{1,2}(?:\.\d{1,2})?)/);
  if (sugar) out.sugar = Number(sugar[1]);

  for (const [re, name] of SYMPTOMS) if (re.test(t)) out.symptoms.push(name);
  out.urgent = out.symptoms.some((s) => /грудн|одышк/.test(s) || /груд/.test(s)) || URGENT.test(t);
  return out;
}

/** Ответ на уточняющий вопрос «а нижнее какое?» — одно число */
export function lonelyNumber(raw: string): number | null {
  const m = norm(raw).match(/^(?:нижнее\s+|а\s+)?(\d{2,3})$/);
  return m ? Number(m[1]) : null;
}
