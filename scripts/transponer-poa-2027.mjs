// Transpone las actividades del POA 2026 (supabase/seed/tablero__poa.json)
// al calendario académico 2027 (Resolución Secretaría de Educación de Antioquia),
// preservando el día de la semana de cada actividad dentro de su semana ESC/INST equivalente.
// Uso: node scripts/transponer-poa-2027.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcPath = join(root, "supabase/seed/tablero__poa.json");
const outPath = join(root, "supabase/seed/tablero__poa_2027.json");
const reportPath = join(root, "scripts/transponer-poa-2027.report.json");

const data = JSON.parse(readFileSync(srcPath, "utf8"));

function mondayOf(dstr) {
  const dt = new Date(dstr + "T00:00:00Z");
  const dow = (dt.getUTCDay() + 6) % 7; // 0=lunes
  dt.setUTCDate(dt.getUTCDate() - dow);
  return dt;
}
function addDays(dt, n) {
  const r = new Date(dt);
  r.setUTCDate(r.getUTCDate() + n);
  return r;
}
function iso(dt) {
  return dt.toISOString().slice(0, 10);
}
function weekNumIso(dt) {
  const d = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow + 3);
  const firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const fdow = (firstThu.getUTCDay() + 6) % 7;
  firstThu.setUTCDate(firstThu.getUTCDate() - fdow + 3);
  return 1 + Math.round((d - firstThu) / (7 * 86400000));
}

// ---- Tabla 2027: lunes de cada semana ESC (1-40) e INST (1-5), según Resolución Calendario A 2027 ----
const esc27 = {};
const inst27 = {};
{
  let m;
  inst27[1] = mondayOf("2027-01-11");
  m = mondayOf("2027-01-18");
  for (let i = 1; i <= 9; i++) { esc27[i] = new Date(m); m = addDays(m, 7); }
  inst27[2] = mondayOf("2027-03-22");
  esc27[10] = mondayOf("2027-03-29");
  m = mondayOf("2027-04-05");
  for (let i = 11; i <= 20; i++) { esc27[i] = new Date(m); m = addDays(m, 7); }
  inst27[3] = mondayOf("2027-06-14");
  m = mondayOf("2027-07-05");
  for (let i = 21; i <= 30; i++) { esc27[i] = new Date(m); m = addDays(m, 7); }
  m = mondayOf("2027-09-13");
  for (let i = 31; i <= 34; i++) { esc27[i] = new Date(m); m = addDays(m, 7); }
  inst27[4] = mondayOf("2027-10-11");
  m = mondayOf("2027-10-18");
  for (let i = 35; i <= 40; i++) { esc27[i] = new Date(m); m = addDays(m, 7); }
  inst27[5] = mondayOf("2027-11-29");
}

// ---- Resolver, para cada item 2026, a qué "semana" ESC/INST pertenece ----
// Casos:
//  - "semana" trae "ESC <n>"  -> ESC n
//  - "semana" trae "INST <n>" -> INST n (si no trae ESC)
//  - semana vacía y fecha en el hueco 2026-03-02..03-06 (entre ESC6 y ESC8) -> ESC7 (dato sin etiquetar)
//  - "semana" === "SEM 1" (2026-01-01, feriado) -> fecha fija 2027-01-01, no se desplaza por semana
//  - etiqueta final "Semana de Desarrollo Institucional del 30 ..." -> INST 5
function resolverGrupo(item) {
  const s = item.semana || "";
  if (s === "SEM 1") return { tipo: "fijo", fecha: "2027-01-01" };
  if (/Desarrollo Institucional del 30/i.test(s)) return { tipo: "INST", n: 5 };
  const mEsc = s.match(/ESC\s*(\d+)/i);
  if (mEsc) return { tipo: "ESC", n: Number(mEsc[1]) };
  const mInst = s.match(/INST\s*(\d+)/i);
  if (mInst) return { tipo: "INST", n: Number(mInst[1]) };
  if (s === "" && item.fecha >= "2026-03-02" && item.fecha <= "2026-03-06") return { tipo: "ESC", n: 7 };
  return { tipo: "desconocido" };
}

const sinResolver = [];
const nuevosItems = data.items.map((item) => {
  const grupo = resolverGrupo(item);
  let nuevaFecha;
  if (grupo.tipo === "fijo") {
    nuevaFecha = grupo.fecha;
  } else if (grupo.tipo === "ESC" || grupo.tipo === "INST") {
    const tabla = grupo.tipo === "ESC" ? esc27 : inst27;
    const lunes27 = tabla[grupo.n];
    if (!lunes27) { sinResolver.push(item); return item; }
    const lunes26 = mondayOf(item.fecha);
    const offsetDias = Math.round((new Date(item.fecha + "T00:00:00Z") - lunes26) / 86400000);
    nuevaFecha = iso(addDays(lunes27, offsetDias));
  } else {
    sinResolver.push(item);
    return item;
  }
  const semNueva = weekNumIso(new Date(nuevaFecha + "T00:00:00Z"));
  const nuevaSemana =
    grupo.tipo === "fijo" ? "SEM " + semNueva
    : grupo.tipo === "ESC" ? "SEM " + semNueva + " / ESC " + grupo.n
    : "SEM " + semNueva + " / INST " + grupo.n;
  return { ...item, fecha: nuevaFecha, semana: nuevaSemana };
});

// ---- notas: se resuelven igual por semana, pero el texto libre queda marcado para revisión manual ----
const notasNuevas = data.notas.map((n) => {
  const grupo = resolverGrupo({ semana: n.semana, fecha: n.mes + "-01" });
  let mesNuevo = n.mes, semanaNueva = n.semana, revisar = true;
  if (grupo.tipo === "ESC" || grupo.tipo === "INST") {
    const tabla = grupo.tipo === "ESC" ? esc27 : inst27;
    const lunes27 = tabla[grupo.n];
    if (lunes27) {
      mesNuevo = iso(lunes27).slice(0, 7);
      const semNueva = weekNumIso(lunes27);
      semanaNueva = "SEM " + semNueva + " / " + grupo.tipo + " " + grupo.n;
    }
  }
  return { ...n, mes: mesNuevo, semana: semanaNueva, _revisarTexto: revisar };
});

const salida = { anio: "2027", items: nuevosItems, notas: notasNuevas, periodicas: data.periodicas };
writeFileSync(outPath, JSON.stringify(salida, null, 2) + "\n");
writeFileSync(
  reportPath,
  JSON.stringify(
    {
      totalItems: data.items.length,
      sinResolver: sinResolver.map((i) => ({ id: i.id, fecha: i.fecha, semana: i.semana, actividad: i.actividad })),
      notasParaRevisarTexto: notasNuevas.map((n) => ({ id: n.id, mesNuevo: n.mes, semanaNueva: n.semana, texto: n.texto })),
    },
    null,
    2
  )
);

console.log("Items totales:", data.items.length);
console.log("Sin resolver:", sinResolver.length);
console.log("Escrito:", outPath);
console.log("Reporte:", reportPath);
