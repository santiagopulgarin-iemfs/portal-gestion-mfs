// Genera un .xlsx de revisión del POA 2027 transpuesto, con el mismo formato
// que usa la app (ver hojaDeTabla en src/legacy/xlsx.js). Solo para revisar
// en Excel/Sheets antes de decidir cómo se sube a producción. No toca Supabase.
// Uso: node scripts/exportar-poa-2027-revision.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { construirXlsx, hojaDeTabla } from "../src/legacy/xlsx.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(readFileSync(join(root, "supabase/seed/tablero__poa_2027.json"), "utf8"));

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
function fechaObj(f) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
function diaNombre(f) { const d = fechaObj(f); return d ? DIAS[d.getDay()] : ""; }
function fechaLarga(f) { const d = fechaObj(f); return d ? d.getDate() + " de " + MESES[d.getMonth()] + " de " + d.getFullYear() : "Sin fecha"; }
function mayus(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

const items = data.items.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));

const tablaItems = {
  titulo: "Plan Operativo Anual " + data.anio,
  cols: ["Fecha", "Semana", "Actividad", "Asistentes", "Hora", "Sede y lugar", "Responsables"],
  anchos: [1500, 1300, 3300, 2200, 1500, 1772, 2000],
  texto: true,
  filas: items.map((a) => [
    mayus(diaNombre(a.fecha)) + " " + fechaLarga(a.fecha),
    a.semana || "—",
    a.actividad,
    a.asistentes || "—",
    a.hora || "—",
    [a.sede, a.lugar].filter(Boolean).join(" · ") || "—",
    a.responsables || "—",
  ]),
};

const tablaNotas = {
  titulo: "Hitos / notas " + data.anio,
  cols: ["Mes", "Semana", "Nota"],
  anchos: [1500, 1600, 6000],
  texto: true,
  filas: data.notas.map((n) => [n.mes, n.semana, n.texto]),
};

const hojas = [hojaDeTabla(tablaItems, "POA " + data.anio), hojaDeTabla(tablaNotas, "Notas " + data.anio)];

const blob = await construirXlsx(hojas, JSZip);
const buf = Buffer.from(await blob.arrayBuffer());
const outPath = join(root, "scripts/POA " + data.anio + " (revision).xlsx");
writeFileSync(outPath, buf);
console.log("Generado:", outPath, "(" + items.length + " actividades, " + data.notas.length + " notas)");
