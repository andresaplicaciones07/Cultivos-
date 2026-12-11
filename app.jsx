/* =====================================================================
   CONTROL DE CULTIVOS — app.jsx — PARTE B (v1)
   Secciones: 1 Datos de ejemplo · 2 Utilidades · 3 Estado y persistencia
              (con validaciones) · 4 Cálculos
   Las Partes C (modales, acciones, respaldo) y D (pantallas, Más, arranque)
   se pegan DESPUÉS de esta, en el mismo archivo app.jsx.
   ===================================================================== */

// ---------- CONSTANTES ----------
const APP_VERSION = 7;
const CLAVE = "cultivos-data";
const CLAVE_DEMO = "cultivos-data-demo";
const ESQUEMA_ACTUAL = 2;
const COMP = "_comp", FINCA = "_finca"; // gasto compartido / inversión de la finca
const ES_DEMO = (typeof location !== "undefined") &&
  new URLSearchParams(location.search).get("demo") === "1";
const CLAVE_ACTUAL = ES_DEMO ? CLAVE_DEMO : CLAVE;

const CATEGORIAS = ["Mano de obra", "Fertilizante", "Fumigación", "Semillas", "Transporte", "Otros"];
const UNIDADES = ["kg", "bultos", "toneladas"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const LIMITES = {
  nombre: 40,
  nota: 200,
  monto: 9999999999,      // pesos
  cantidad: 10000000,
  hectareas: 1000,
  filas: 50000,           // por lista (también al importar)
  fotoLado: 900,          // píxeles del lado mayor
  fotoChars: 150000,      // tamaño máximo de una foto guardada (texto base64)
  almacenamiento: 5000000 // referencia de localStorage (≈5 MB en caracteres)
};

// =====================================================================
// 1. DATOS DE EJEMPLO (SEED) — solo en ?demo=1, 100 % inventados
// =====================================================================
function crearSeed() {
  const hoy = hoyISO();
  const d = (n) => sumarDias(hoy, n);
  const g = (id, dias, s, cat, valor, nota) =>
    ({ id: "g" + id, fecha: d(dias), siembraId: s, categoria: cat, valor: valor, nota: nota, foto: "" });
  const estado = estadoVacio();
  estado.cultivos = [
    { id: "c-ahuyama", nombre: "Ahuyama" },
    { id: "c-maiz", nombre: "Maíz" }
  ];
  estado.siembras = [
    { id: "s1", cultivoId: "c-ahuyama", fecha: d(-210), hectareas: 1.5, estado: "cerrada", nota: "Siembra anterior, ya cosechada" },
    { id: "s2", cultivoId: "c-ahuyama", fecha: d(-40), hectareas: 1.5, estado: "activa", nota: "" },
    { id: "s3", cultivoId: "c-maiz", fecha: d(-75), hectareas: 1.5, estado: "activa", nota: "" }
  ];
  estado.gastos = [
    g(1, -205, "s1", "Semillas", 380000, "Semilla de ahuyama"),
    g(2, -200, "s1", "Mano de obra", 450000, "Siembra, 3 jornales"),
    g(3, -170, "s1", "Fertilizante", 620000, "Abono de fondo"),
    g(4, -150, "s1", "Fumigación", 210000, "Control de plagas"),
    g(5, -120, "s1", "Transporte", 180000, "Flete de insumos"),
    g(6, -38, "s2", "Semillas", 400000, "Semilla de ahuyama"),
    g(7, -35, "s2", "Mano de obra", 480000, "Siembra, 3 jornales"),
    g(8, -20, "s2", "Fertilizante", 650000, ""),
    g(9, -10, "s2", "Fumigación", 230000, "Control de plagas"),
    g(10, -3, "s2", "Transporte", 90000, ""),
    g(11, -72, "s3", "Semillas", 300000, "Semilla de maíz"),
    g(12, -70, "s3", "Mano de obra", 420000, "Siembra, 3 jornales"),
    g(13, -45, "s3", "Fertilizante", 540000, ""),
    g(14, -25, "s3", "Fumigación", 190000, ""),
    g(15, -5, "s3", "Mano de obra", 350000, "Limpieza del lote"),
    g(16, -2, "s3", "Otros", 60000, "Herramienta")
  ];
  estado.cosechas = [
    { id: "h1", fecha: d(-100), siembraId: "s1", cantidad: 4200, unidad: "kg", precio: 900, total: 3780000, nota: "Primera entrega" },
    { id: "h2", fecha: d(-95), siembraId: "s1", cantidad: 25, unidad: "bultos", precio: 60000, total: 1500000, nota: "" },
    { id: "h3", fecha: d(-6), siembraId: "s3", cantidad: 800, unidad: "kg", precio: 1200, total: 960000, nota: "Primeras mazorcas" }
  ];
  return estado;
}

// =====================================================================
// 2. UTILIDADES
// =====================================================================
function uid() { return Math.random().toString(36).slice(2, 10); }

function uidUnico(listas) {
  const usados = Object.create(null);
  for (const l of listas) for (const x of l) usados[x.id] = true;
  let id = uid();
  while (usados[id]) id = uid();
  return id;
}

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function fmtNum(n, dec) {
  if (dec === undefined) dec = 2;
  n = Number(n);
  if (!isFinite(n)) return "0";
  const f = Math.pow(10, dec);
  const r = Math.round(Math.abs(n) * f) / f;
  const partes = r.toFixed(dec).split(".");
  const ent = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const frac = partes[1] ? partes[1].replace(/0+$/, "") : "";
  return (n < 0 && r !== 0 ? "-" : "") + ent + (frac ? "," + frac : "");
}

function cop(v) {
  const n = Math.round(Number(v) || 0);
  return (n < 0 ? "-" : "") + "$" + fmtNum(Math.abs(n), 0);
}

function isoLocal(d) {
  const p = (x) => (x < 10 ? "0" : "") + x;
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
function hoyISO() { return isoLocal(new Date()); }

function parseISO(iso) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const y = +iso.slice(0, 4), m = +iso.slice(5, 7), d = +iso.slice(8, 10);
  const dt = new Date(y, m - 1, d, 12);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}
function esFechaValida(iso) {
  const dt = parseISO(iso);
  return !!dt && dt.getFullYear() >= 2000 && dt.getFullYear() <= 2100;
}
function sumarDias(iso, n) {
  const dt = parseISO(iso);
  dt.setDate(dt.getDate() + n);
  return isoLocal(dt);
}
function diffDias(a, b) {
  return Math.round((parseISO(b) - parseISO(a)) / 86400000);
}
function fmtFecha(iso) {
  const dt = parseISO(iso);
  return dt ? dt.getDate() + " " + MESES[dt.getMonth()] + " " + dt.getFullYear() : "";
}
function fmtMes(clave) { // "2026-03" -> "mar 2026"
  const m = /^(\d{4})-(\d{2})$/.exec(clave || "");
  return m ? MESES[+m[2] - 1] + " " + m[1] : "";
}
function fmtHora(h) { // Date o "HH:MM" -> "3:45 p. m."
  let hh, mm;
  if (h instanceof Date) { hh = h.getHours(); mm = h.getMinutes(); }
  else { const p = String(h).split(":"); hh = +p[0]; mm = +p[1]; }
  if (!isFinite(hh) || !isFinite(mm)) return "";
  const suf = hh >= 12 ? "p. m." : "a. m.";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return h12 + ":" + (mm < 10 ? "0" : "") + mm + " " + suf;
}

// Lee "1.500.000", "1500000", "1,5", "$ 50.000" -> número (NaN si no es número)
function parseNumero(txt) {
  if (typeof txt === "number") return isFinite(txt) ? txt : NaN;
  let s = String(txt == null ? "" : txt).trim().replace(/[$\s]/g, "");
  if (s === "") return NaN;
  let neg = false;
  if (s[0] === "-") { neg = true; s = s.slice(1); }
  if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  const n = parseFloat(s);
  return neg ? -n : n;
}

function limpiarTexto(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
function norm(s) {
  return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Foto: se reduce ANTES de guardar. Devuelve texto "data:image/jpeg;base64,..."
function reducirFoto(archivo) {
  return new Promise((resolve, reject) => {
    if (!archivo || !/^image\//.test(archivo.type)) return reject(new Error("Elige una imagen (JPG o PNG)."));
    if (archivo.size > 20 * 1024 * 1024) return reject(new Error("La foto pesa demasiado. Elige otra."));
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      try {
        let lado = LIMITES.fotoLado, calidad = 0.65;
        for (let i = 0; i < 7; i++) {
          const factor = Math.min(1, lado / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.width * factor));
          c.height = Math.max(1, Math.round(img.height * factor));
          const ctx = c.getContext("2d");
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const data = c.toDataURL("image/jpeg", calidad);
          if (data.length <= LIMITES.fotoChars) { URL.revokeObjectURL(url); return resolve(data); }
          lado = Math.round(lado * 0.8); calidad = Math.max(0.4, calidad - 0.06);
        }
        URL.revokeObjectURL(url);
        reject(new Error("No se pudo reducir la foto. Prueba con otra."));
      } catch (e) { URL.revokeObjectURL(url); reject(new Error("No se pudo leer la foto.")); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("No se pudo abrir la foto. Prueba con otra.")); };
    img.src = url;
  });
}

// =====================================================================
// 3. ESTADO Y PERSISTENCIA
// =====================================================================
// Forma de los datos (esquema 1):
//  cultivos: [{id, nombre}]
//  siembras: [{id, cultivoId, fecha, hectareas, estado:"activa"|"cerrada", nota}]
//  gastos:   [{id, fecha, siembraId, categoria, valor, nota, foto}]
//  cosechas: [{id, fecha, siembraId, cantidad, unidad, precio, total, nota}]
//  config:   {ultimoRespaldo: ISO|null, creado: ISO}
function estadoVacio() {
  return {
    esquema: ESQUEMA_ACTUAL,
    cultivos: [], siembras: [], gastos: [], cosechas: [], categorias: CATEGORIAS.slice(),
    config: { ultimoRespaldo: null, creado: new Date().toISOString() }
  };
}

// MIGRACIONES[n] convierte los datos de la versión n a la n+1. Hoy no hay ninguna.
const MIGRACIONES = {};

function listaCategorias(c, gastos) {
  const l = Array.isArray(c) && c.length ? c.slice() : CATEGORIAS.slice();
  gastos.forEach((g) => { if (typeof g.categoria === "string" && l.indexOf(g.categoria) < 0) l.push(g.categoria); });
  return l;
}

function migrar(d) {
  let v = Number.isInteger(d.esquema) ? d.esquema : 1;
  while (v < ESQUEMA_ACTUAL) {
    if (MIGRACIONES[v]) d = MIGRACIONES[v](d);
    v++;
    d.esquema = v;
  }
  const lista = (x) => (Array.isArray(x) ? x.filter((f) => f && typeof f === "object") : []);
  const cfg = d.config && typeof d.config === "object" && !Array.isArray(d.config) ? d.config : {};
  return {
    esquema: Number.isInteger(d.esquema) ? d.esquema : ESQUEMA_ACTUAL,
    cultivos: lista(d.cultivos), siembras: lista(d.siembras),
    gastos: lista(d.gastos), cosechas: lista(d.cosechas),
    categorias: listaCategorias(d.categorias, lista(d.gastos)),
    config: {
      ultimoRespaldo: typeof cfg.ultimoRespaldo === "string" ? cfg.ultimoRespaldo : null,
      creado: typeof cfg.creado === "string" ? cfg.creado : new Date().toISOString()
    }
  };
}

// Devuelve { estado, nuevo?, corrupto?, sinAlmacenamiento? }. Nunca pierde datos en silencio.
function cargarEstado(clave) {
  let raw = null;
  try { raw = localStorage.getItem(clave); }
  catch (e) { return { estado: estadoVacio(), sinAlmacenamiento: true }; }
  if (!raw) return { estado: estadoVacio(), nuevo: true };
  let d = null;
  try { d = JSON.parse(raw); } catch (e) { d = null; }
  if (!d || typeof d !== "object" || Array.isArray(d)) {
    try { localStorage.setItem(clave + "-copia-danada", raw); } catch (e2) {}
    return { estado: estadoVacio(), corrupto: true };
  }
  return { estado: migrar(d) };
}

function guardarEstado(clave, estado) {
  try {
    localStorage.setItem(clave, JSON.stringify(estado));
    return { ok: true };
  } catch (e) {
    const lleno = e && (e.name === "QuotaExceededError" || e.code === 22);
    return {
      ok: false,
      error: lleno
        ? "No hay espacio en el celular. Exporta un respaldo y quita fotos de recibos viejos."
        : "No se pudo guardar. Intenta de nuevo."
    };
  }
}

function cargarInicial() {
  const r = cargarEstado(CLAVE_ACTUAL);
  if (ES_DEMO && r.nuevo) {
    const e = crearSeed();
    guardarEstado(CLAVE_ACTUAL, e);
    r.estado = e; r.nuevo = false;
  }
  return r;
}

function pedirPersistencia() {
  if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.persist) {
    navigator.storage.persist();
  }
}

// Cuánto del espacio de referencia se usa (para avisar con tiempo)
function usoAlmacenamiento(estado) {
  const chars = JSON.stringify(estado).length;
  return { chars: chars, porcentaje: Math.min(100, Math.round((chars / LIMITES.almacenamiento) * 100)) };
}

// Respaldo: días desde el último (o desde que se empezó, si nunca se ha hecho)
function diasSinRespaldo(estado) {
  const ref = estado.config.ultimoRespaldo || estado.config.creado;
  const t = Date.parse(ref);
  if (!isFinite(t)) return 0;
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}
function estaVacio(estado) {
  return estado.cultivos.length + estado.siembras.length + estado.gastos.length + estado.cosechas.length === 0;
}
function necesitaRespaldo(estado) {
  const hayDatos = estado.gastos.length + estado.cosechas.length > 0;
  return hayDatos && diasSinRespaldo(estado) > 15;
}

// ---------- VALIDACIONES (antes de guardar; mensaje claro, sin jerga) ----------
function fallo(campo, error) { return { ok: false, campo: campo, error: error }; }

function validarMonto(valor, campo, nombre, max) {
  const n = parseNumero(valor);
  if (isNaN(n)) return fallo(campo, "Escribe " + nombre + " solo con números.");
  if (n < 0) return fallo(campo, nombre.charAt(0).toUpperCase() + nombre.slice(1) + " no puede ser negativo.");
  if (n === 0) return fallo(campo, nombre.charAt(0).toUpperCase() + nombre.slice(1) + " debe ser mayor que cero.");
  if (n > max) return fallo(campo, nombre.charAt(0).toUpperCase() + nombre.slice(1) + " es demasiado grande.");
  return { ok: true, n: n };
}

function validarFechaCampo(fecha, permitirFutura) {
  if (!esFechaValida(fecha)) return fallo("fecha", "La fecha no es válida. Elige una fecha real.");
  if (!permitirFutura && fecha > hoyISO()) return fallo("fecha", "La fecha no puede ser futura.");
  if (permitirFutura && fecha > sumarDias(hoyISO(), 365)) return fallo("fecha", "La fecha está muy lejos. Revísala.");
  return { ok: true };
}

function validarNota(nota) {
  const t = limpiarTexto(nota);
  if (t.length > LIMITES.nota) return fallo("nota", "La nota es muy larga (máximo " + LIMITES.nota + " letras).");
  return { ok: true, nota: t };
}

function validarCultivo(entrada, estado, editandoId) {
  const nombre = limpiarTexto(entrada.nombre);
  if (!nombre) return fallo("nombre", "Escribe el nombre del cultivo.");
  if (nombre.length > LIMITES.nombre) return fallo("nombre", "El nombre es muy largo (máximo " + LIMITES.nombre + " letras).");
  const igual = estado.cultivos.some((c) => c.id !== editandoId && norm(c.nombre) === norm(nombre));
  return { ok: true, datos: { nombre: nombre }, aviso: igual ? "Ya tienes un cultivo con ese nombre." : null };
}

function validarSiembra(entrada, estado, editandoId) {
  if (!estado.cultivos.some((c) => c.id === entrada.cultivoId)) return fallo("cultivoId", "Elige el cultivo.");
  const f = validarFechaCampo(entrada.fecha, true); if (!f.ok) return f;
  const h = validarMonto(entrada.hectareas, "hectareas", "las hectáreas", LIMITES.hectareas); if (!h.ok) return h;
  const nt = validarNota(entrada.nota); if (!nt.ok) return nt;
  const est = entrada.estado === "cerrada" ? "cerrada" : "activa";
  const igual = estado.siembras.some((s) => s.id !== editandoId && s.cultivoId === entrada.cultivoId && s.fecha === entrada.fecha);
  return {
    ok: true,
    datos: { cultivoId: entrada.cultivoId, fecha: entrada.fecha, hectareas: Math.round(h.n * 100) / 100, estado: est, nota: nt.nota },
    aviso: igual ? "Ya hay una siembra de este cultivo con esa fecha." : null
  };
}

function validarGasto(entrada, estado, editandoId) {
  const existe = (id) => estado.siembras.some((s) => s.id === id);
  const reparto = entrada.siembraId === COMP ? (entrada.reparto || []).filter(existe) : [];
  if (entrada.siembraId === COMP) { if (reparto.length < 2) return fallo("siembraId", "Elige al menos dos siembras para repartir."); }
  else if (entrada.siembraId !== FINCA && !existe(entrada.siembraId)) return fallo("siembraId", "Elige la siembra.");
  if (estado.categorias.indexOf(entrada.categoria) < 0) return fallo("categoria", "Elige la categoría.");
  const f = validarFechaCampo(entrada.fecha, false); if (!f.ok) return f;
  const v = validarMonto(entrada.valor, "valor", "el valor", LIMITES.monto); if (!v.ok) return v;
  const nt = validarNota(entrada.nota); if (!nt.ok) return nt;
  const foto = entrada.foto || "";
  if (foto) {
    if (typeof foto !== "string" || foto.indexOf("data:image/") !== 0) return fallo("foto", "La foto no es válida. Elige otra.");
    if (foto.length > LIMITES.fotoChars * 1.2) return fallo("foto", "La foto pesa demasiado. Elige otra.");
  }
  const valor = Math.round(v.n);
  const igual = estado.gastos.some((g) => g.id !== editandoId && g.fecha === entrada.fecha &&
    g.siembraId === entrada.siembraId && g.categoria === entrada.categoria && g.valor === valor);
  return {
    ok: true,
    datos: { fecha: entrada.fecha, siembraId: entrada.siembraId, categoria: entrada.categoria, valor: valor, nota: nt.nota, foto: foto, reparto: reparto },
    aviso: igual ? "Ya hay un gasto igual ese día. ¿Es otro distinto?" : null
  };
}

function validarCosecha(entrada, estado, editandoId) {
  if (!estado.siembras.some((s) => s.id === entrada.siembraId)) return fallo("siembraId", "Elige la siembra.");
  if (UNIDADES.indexOf(entrada.unidad) < 0) return fallo("unidad", "Elige la unidad (kg, bultos o toneladas).");
  const f = validarFechaCampo(entrada.fecha, false); if (!f.ok) return f;
  const c = validarMonto(entrada.cantidad, "cantidad", "la cantidad", LIMITES.cantidad); if (!c.ok) return c;
  const p = validarMonto(entrada.precio, "precio", "el precio", LIMITES.monto); if (!p.ok) return p;
  const total = Math.round(c.n * p.n);
  if (total > LIMITES.monto) return fallo("precio", "El total es demasiado grande. Revisa cantidad y precio.");
  const nt = validarNota(entrada.nota); if (!nt.ok) return nt;
  const cantidad = Math.round(c.n * 100) / 100;
  const igual = estado.cosechas.some((h) => h.id !== editandoId && h.fecha === entrada.fecha &&
    h.siembraId === entrada.siembraId && h.cantidad === cantidad && h.unidad === entrada.unidad);
  return {
    ok: true,
    datos: { fecha: entrada.fecha, siembraId: entrada.siembraId, cantidad: cantidad, unidad: entrada.unidad, precio: Math.round(p.n * 100) / 100, total: total, nota: nt.nota },
    aviso: igual ? "Ya hay una cosecha igual ese día. ¿Es otra distinta?" : null
  };
}

// =====================================================================
// 4. CÁLCULOS
// =====================================================================
function sumar(lista, campo) { return lista.reduce((a, x) => a + (Number(x[campo]) || 0), 0); }

function nombreCultivo(estado, cultivoId) {
  const c = estado.cultivos.find((x) => x.id === cultivoId);
  return c ? c.nombre : "Cultivo borrado";
}
function etiquetaSiembra(estado, s) {
  return nombreCultivo(estado, s.cultivoId) + " · " + fmtFecha(s.fecha);
}
// Parte de un gasto que le toca a una siembra (los compartidos van por hectáreas; el último recibe el redondeo)
function parteDe(estado, g, siembraId) {
  if (g.siembraId !== COMP) return g.siembraId === siembraId ? g.valor : 0;
  const l = estado.siembras.filter((s) => (g.reparto || []).indexOf(s.id) >= 0);
  const i = l.findIndex((s) => s.id === siembraId);
  if (i < 0) return 0;
  const ha = sumar(l, "hectareas");
  const cuota = (s) => Math.floor((g.valor * s.hectareas) / ha);
  return i < l.length - 1 ? cuota(l[i]) : g.valor - l.slice(0, -1).reduce((a, s) => a + cuota(s), 0);
}
function compartidosDe(estado, siembraId) {
  return estado.gastos.filter((g) => g.siembraId === COMP && (g.reparto || []).indexOf(siembraId) >= 0).length;
}
function destinoGasto(estado, g) {
  if (g.siembraId === FINCA) return "Inversión de la finca";
  if (g.siembraId === COMP) return "Compartido";
  return chipSiembra(estado, g.siembraId);
}
function contarRelacionados(estado, siembraId) {
  return {
    gastos: estado.gastos.filter((g) => g.siembraId === siembraId).length,
    cosechas: estado.cosechas.filter((h) => h.siembraId === siembraId).length
  };
}
function contarSiembras(estado, cultivoId) {
  return estado.siembras.filter((s) => s.cultivoId === cultivoId).length;
}

function resumenGeneral(estado) {
  const gastos = sumar(estado.gastos, "valor");
  const ingresos = sumar(estado.cosechas, "total");
  const inversion = sumar(estado.gastos.filter((g) => g.siembraId === FINCA), "valor");
  return { gastos: gastos, ingresos: ingresos, inversion: inversion, deCultivos: gastos - inversion,
    utilidad: ingresos - (gastos - inversion), saldo: ingresos - gastos };
}

function resumenPorSiembra(estado) {
  return estado.siembras.map((s) => {
    const gastos = estado.gastos.reduce((a, g) => a + parteDe(estado, g, s.id), 0);
    const ingresos = sumar(estado.cosechas.filter((x) => x.siembraId === s.id), "total");
    const ha = Number(s.hectareas) || 0;
    return {
      siembra: s, etiqueta: etiquetaSiembra(estado, s),
      gastos: gastos, ingresos: ingresos, utilidad: ingresos - gastos,
      hectareas: ha, utilidadHa: ha > 0 ? (ingresos - gastos) / ha : 0
    };
  }).sort((a, b) => (a.siembra.fecha < b.siembra.fecha ? 1 : a.siembra.fecha > b.siembra.fecha ? -1 : 0));
}

function resumenPorCultivo(estado) {
  const filas = resumenPorSiembra(estado);
  return estado.cultivos.map((c) => {
    const mias = filas.filter((f) => f.siembra.cultivoId === c.id);
    const gastos = sumar(mias, "gastos"), ingresos = sumar(mias, "ingresos"), ha = sumar(mias, "hectareas");
    return {
      cultivo: c, siembras: mias.length,
      gastos: gastos, ingresos: ingresos, utilidad: ingresos - gastos,
      hectareas: ha, utilidadHa: ha > 0 ? (ingresos - gastos) / ha : 0
    };
  });
}

// filtro opcional: { siembraId, cultivoId, desde, hasta }
function gastosPorCategoria(estado, filtro) {
  const lista = filtrarGastos(estado, filtro || {});
  return estado.categorias.map((cat) => ({
    categoria: cat, total: sumar(lista.filter((g) => g.categoria === cat), "valor")
  })).filter((x) => x.total > 0).sort((a, b) => b.total - a.total);
}

function resumenPorMes(estado) {
  const m = {};
  const toma = (iso) => { const k = String(iso).slice(0, 7); return m[k] || (m[k] = { mes: k, gastos: 0, ingresos: 0 }); };
  for (const g of estado.gastos) if (esFechaValida(g.fecha)) toma(g.fecha).gastos += Number(g.valor) || 0;
  for (const h of estado.cosechas) if (esFechaValida(h.fecha)) toma(h.fecha).ingresos += Number(h.total) || 0;
  return Object.keys(m).sort().map((k) => ({
    mes: k, etiqueta: fmtMes(k), gastos: m[k].gastos, ingresos: m[k].ingresos, saldo: m[k].ingresos - m[k].gastos
  }));
}

function coincideSiembra(estado, f, siembraId) {
  if (f.siembraId && siembraId !== f.siembraId) return false;
  if (f.cultivoId) {
    const s = estado.siembras.find((x) => x.id === siembraId);
    if (!s || s.cultivoId !== f.cultivoId) return false;
  }
  return true;
}

// Buscador y filtros: texto, siembraId, cultivoId, categoria, desde, hasta. Más nuevo primero.
function filtrarGastos(estado, f) {
  const q = norm(f.texto || "");
  return estado.gastos
    .map((g, i) => ({ g: g, i: i }))
    .filter(({ g }) => {
      if (f.siembraId && g.siembraId !== f.siembraId && (g.reparto || []).indexOf(f.siembraId) < 0) return false;
      if (f.categoria && g.categoria !== f.categoria) return false;
      if (f.desde && g.fecha < f.desde) return false;
      if (f.hasta && g.fecha > f.hasta) return false;
      if (q) {
        const pajar = norm([g.nota, g.categoria, destinoGasto(estado, g), g.valor].join(" "));
        if (pajar.indexOf(q) < 0) return false;
      }
      return true;
    })
    .sort((a, b) => (a.g.fecha < b.g.fecha ? 1 : a.g.fecha > b.g.fecha ? -1 : b.i - a.i))
    .map((x) => x.g);
}

function filtrarCosechas(estado, f) {
  const q = norm(f.texto || "");
  return estado.cosechas
    .map((h, i) => ({ h: h, i: i }))
    .filter(({ h }) => {
      if (!coincideSiembra(estado, f, h.siembraId)) return false;
      if (f.desde && h.fecha < f.desde) return false;
      if (f.hasta && h.fecha > f.hasta) return false;
      if (q) {
        const s = estado.siembras.find((x) => x.id === h.siembraId);
        const pajar = norm([h.nota, h.unidad, s ? etiquetaSiembra(estado, s) : "", h.total].join(" "));
        if (pajar.indexOf(q) < 0) return false;
      }
      return true;
    })
    .sort((a, b) => (a.h.fecha < b.h.fecha ? 1 : a.h.fecha > b.h.fecha ? -1 : b.i - a.i))
    .map((x) => x.h);
}

/* ===================== FIN DE LA PARTE B ===================== */
/* =====================================================================
   CONTROL DE CULTIVOS — app.jsx — PARTE C (v1)
   Secciones: 5 Ventanas (modales) · 6 Acciones · 7 Respaldo
   Va DESPUÉS de la Parte B y ANTES de la Parte D, en el mismo app.jsx.
   ===================================================================== */

const { useState, useEffect, useRef, useMemo, useCallback } = React;

// =====================================================================
// ESTILOS de esta parte (la Parte D los une con los de las pantallas)
// =====================================================================
const ESTILOS_C = `
:root{
  --verde:#2F6B3A; --verde-osc:#235230; --verde-cla:#E4EEE5; --verde-med:#C3DAC7;
  --fondo:#F4F1E8; --tarjeta:#FFFFFF; --texto:#1F2A22; --texto2:#586559;
  --borde:#DAD4C0; --rojo:#9B2C2C; --rojo-cla:#F6E4E2; --ambar-cla:#F7ECCF; --ambar:#7A4F00;
  --nav-h:64px; --radio:16px;
}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
button{font:inherit;color:inherit}
.boton{min-height:52px;padding:0 20px;border-radius:14px;border:0;font-weight:600;font-size:16px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;transition:transform .12s ease,background .15s ease}
.boton:active{transform:scale(.98)}
.boton[disabled]{opacity:.5;pointer-events:none}
.boton-primario{background:var(--verde);color:#fff}
.boton-sec{background:var(--verde-cla);color:var(--verde-osc)}
.boton-peligro{background:var(--rojo);color:#fff}
.boton-texto{background:transparent;color:var(--verde-osc);min-height:44px;padding:0 12px}
.boton-crece{flex:1}
.boton-bloque{width:100%}
.hoja-fondo{position:fixed;inset:0;background:rgba(20,30,22,.45);z-index:50;display:flex;align-items:flex-end;justify-content:center;animation:fundir .18s ease-out}
.hoja{background:var(--tarjeta);color:var(--texto);width:100%;max-width:560px;max-height:92%;border-radius:24px 24px 0 0;display:flex;flex-direction:column;animation:subir .22s ease-out;padding-bottom:env(safe-area-inset-bottom,0px)}
.hoja-cab{display:flex;align-items:center;justify-content:space-between;padding:16px 12px 4px 20px}
.hoja-cab h2{margin:0;font-size:20px;line-height:1.25}
.hoja-cuerpo{overflow-y:auto;padding:12px 20px 16px;-webkit-overflow-scrolling:touch}
.hoja-pie{padding:12px 20px 16px;display:flex;gap:12px;border-top:1px solid var(--borde)}
.campo{margin-bottom:18px}
.rotulo{display:block;font-size:14px;font-weight:600;color:var(--texto2);margin-bottom:6px}
.entrada{width:100%;min-height:52px;padding:0 14px;border:1.5px solid var(--borde);border-radius:12px;background:#fff;font:inherit;font-size:17px;color:var(--texto)}
textarea.entrada{padding:12px 14px;min-height:84px;resize:vertical}
.entrada:focus{outline:2px solid var(--verde);outline-offset:1px;border-color:var(--verde)}
.entrada[aria-invalid="true"]{border-color:var(--rojo)}
.campo-error{color:var(--rojo);font-size:14px;margin-top:6px;font-weight:500}
.campo-ayuda{color:var(--texto2);font-size:14px;margin-top:6px}
.campo-total{font-size:22px;font-weight:700;color:var(--verde-osc);margin-top:6px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{min-height:44px;padding:0 16px;border-radius:999px;border:1.5px solid var(--borde);background:#fff;font-size:15px;cursor:pointer}
.chip[aria-pressed="true"]{background:var(--verde);border-color:var(--verde);color:#fff;font-weight:600}
.error-general{background:var(--rojo-cla);color:var(--rojo);border-radius:12px;padding:12px 14px;margin-bottom:16px;font-weight:500}
.nota-caja{background:var(--ambar-cla);color:var(--ambar);border-radius:12px;padding:12px 14px;margin-bottom:16px;font-size:15px}
.nota-verde{background:var(--verde-cla);color:var(--verde-osc);border-radius:12px;padding:12px 14px;margin-bottom:16px;font-size:15px}
.foto-fila{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.foto-mini{width:84px;height:84px;object-fit:cover;border-radius:12px;border:1.5px solid var(--borde);cursor:pointer}
.oculto{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none}
.resumen-dos{display:grid;gap:10px;margin-bottom:16px}
.resumen-dos div{background:var(--verde-cla);border-radius:12px;padding:12px 14px}
.resumen-dos b{display:block;font-size:13px;color:var(--texto2);font-weight:600;margin-bottom:2px}
.toast{position:fixed;left:12px;right:12px;bottom:calc(var(--nav-h) + env(safe-area-inset-bottom,0px) + 12px);max-width:536px;margin:0 auto;background:#1F2A22;color:#fff;border-radius:14px;padding:12px 16px;display:flex;align-items:center;gap:12px;z-index:60;animation:subir .2s ease-out;box-shadow:0 6px 20px rgba(0,0,0,.25)}
.toast-error{background:var(--rojo)}
.toast-texto{flex:1;font-size:15px;line-height:1.35}
.toast-boton{background:transparent;border:0;color:#CFE8D2;font-weight:700;font-size:15px;min-height:44px;padding:0 8px;cursor:pointer}
.toast-error .toast-boton{color:#fff}
.visor{position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:70;display:flex;flex-direction:column;animation:fundir .15s ease-out}
.visor-barra{display:flex;justify-content:flex-end;padding:calc(env(safe-area-inset-top,0px) + 8px) 8px 8px}
.visor-barra .boton{color:#fff}
.visor img{flex:1;min-height:0;object-fit:contain;width:100%}
@keyframes subir{from{transform:translateY(32px);opacity:0}to{transform:none;opacity:1}}
@keyframes fundir{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}}
`;

// =====================================================================
// AVISOS CORTOS (toasts) con botón Deshacer
// =====================================================================
function useToasts() {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const mostrar = useCallback((texto, op) => {
    op = op || {};
    clearTimeout(timer.current);
    setToast({
      id: Date.now() + Math.random(),
      texto: op.aviso ? texto + " " + op.aviso : texto,
      tipo: op.tipo || "ok",
      deshacer: op.deshacer || null
    });
    timer.current = setTimeout(() => setToast(null), op.deshacer ? 8000 : op.tipo === "error" ? 6000 : 3500);
  }, []);
  const ocultar = useCallback(() => { clearTimeout(timer.current); setToast(null); }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { toast: toast, mostrar: mostrar, ocultar: ocultar };
}

function Toast({ toast, ocultar }) {
  if (!toast) return null;
  return (
    <div className={"toast" + (toast.tipo === "error" ? " toast-error" : "")} role="status" aria-live="polite">
      <span className="toast-texto">{toast.texto}</span>
      {toast.deshacer ? (
        <button className="toast-boton" onClick={() => { const f = toast.deshacer; ocultar(); f(); }}>Deshacer</button>
      ) : null}
    </div>
  );
}

// =====================================================================
// 6. ACCIONES (guardar, editar, borrar, deshacer)
//    Cada cambio se guarda con UN solo setItem: nunca queda un registro a medias.
//    Si guardar falla (sin espacio), la pantalla NO cambia.
// =====================================================================
function plural(n, uno, varios) { return n + " " + (n === 1 ? uno : varios); }

function describirDatos(e) {
  const fotos = e.gastos.filter((g) => g.foto).length;
  const partes = [
    plural(e.cultivos.length, "cultivo", "cultivos"),
    plural(e.siembras.length, "siembra", "siembras"),
    plural(e.gastos.length, "gasto", "gastos"),
    plural(e.cosechas.length, "cosecha", "cosechas")
  ];
  if (fotos) partes.push(plural(fotos, "foto", "fotos"));
  return partes.join(", ");
}

function gastoRefOk(g, sie) {
  if (g.siembraId === FINCA) return true;
  if (g.siembraId === COMP) return Array.isArray(g.reparto) && g.reparto.length > 0 && g.reparto.every((id) => sie[id]);
  return !!sie[g.siembraId];
}

function referenciasOk(e) {
  const cult = Object.create(null), sie = Object.create(null);
  e.cultivos.forEach((c) => { cult[c.id] = true; });
  e.siembras.forEach((s) => { sie[s.id] = true; });
  return e.siembras.every((s) => cult[s.cultivoId]) &&
    e.gastos.every((g) => gastoRefOk(g, sie)) &&
    e.cosechas.every((h) => sie[h.siembraId]);
}

function crearAcciones(obtener, aplicar, avisar) {
  const LISTAS = ["cultivos", "siembras", "gastos", "cosechas"];

  function fallar(r, texto) {
    avisar(texto || r.error, { tipo: "error" });
    return { ok: false, error: texto || r.error };
  }

  function guardarRegistro(lista, validar, entrada, editandoId, textoNuevo, textoEdit) {
    const e = obtener();
    const v = validar(entrada, e, editandoId);
    if (!v.ok) return v;
    let nuevaLista;
    if (editandoId) {
      if (!e[lista].some((x) => x.id === editandoId)) return { ok: false, error: "Ese registro ya no existe." };
      nuevaLista = e[lista].map((x) => (x.id === editandoId ? Object.assign({}, x, v.datos) : x));
    } else {
      if (e[lista].length >= LIMITES.filas) {
        return { ok: false, error: "Ya hay demasiados registros. Exporta un respaldo y borra los más viejos." };
      }
      const id = uidUnico([e.cultivos, e.siembras, e.gastos, e.cosechas]);
      nuevaLista = e[lista].concat([Object.assign({ id: id }, v.datos)]);
    }
    const nuevo = Object.assign({}, e);
    nuevo[lista] = nuevaLista;
    const r = aplicar(nuevo);
    if (!r.ok) return { ok: false, error: r.error };
    avisar(editandoId ? textoEdit : textoNuevo, { aviso: v.aviso });
    return { ok: true, aviso: v.aviso };
  }

  function restaurar(paquete) {
    const e = obtener();
    const nuevo = Object.assign({}, e);
    LISTAS.forEach((l) => {
      const extra = (paquete[l] || []).filter((x) => !e[l].some((y) => y.id === x.id));
      if (extra.length) nuevo[l] = e[l].concat(extra);
    });
    if (!referenciasOk(nuevo)) return fallar({}, "No se puede recuperar: lo que lo contenía ya no existe.");
    const r = aplicar(nuevo);
    if (!r.ok) return fallar(r);
    avisar("Listo, se recuperó.");
    return { ok: true };
  }

  function borrarConPaquete(paquete, texto) {
    const e = obtener();
    const nuevo = Object.assign({}, e);
    LISTAS.forEach((l) => {
      const ids = (paquete[l] || []).map((x) => x.id);
      if (ids.length) nuevo[l] = e[l].filter((x) => ids.indexOf(x.id) < 0);
    });
    const r = aplicar(nuevo);
    if (!r.ok) return fallar(r);
    avisar(texto, { deshacer: () => restaurar(paquete) });
    return { ok: true };
  }

  return {
    avisar: avisar,
    restaurar: restaurar,

    guardarCultivo: (entrada, id) => guardarRegistro("cultivos", validarCultivo, entrada, id, "Cultivo guardado.", "Cultivo actualizado."),
    guardarSiembra: (entrada, id) => guardarRegistro("siembras", validarSiembra, entrada, id, "Siembra guardada.", "Siembra actualizada."),
    guardarGasto: (entrada, id) => guardarRegistro("gastos", validarGasto, entrada, id, "Gasto guardado.", "Gasto actualizado."),
    guardarCosecha: (entrada, id) => guardarRegistro("cosechas", validarCosecha, entrada, id, "Cosecha guardada.", "Cosecha actualizada."),

    cambiarEstadoSiembra: (id, estadoNuevo) => {
      const e = obtener();
      if (!e.siembras.some((s) => s.id === id)) return fallar({}, "Esa siembra ya no existe.");
      const nuevo = Object.assign({}, e, {
        siembras: e.siembras.map((s) => (s.id === id ? Object.assign({}, s, { estado: estadoNuevo }) : s))
      });
      const r = aplicar(nuevo);
      if (!r.ok) return fallar(r);
      avisar(estadoNuevo === "cerrada" ? "Siembra cerrada." : "Siembra reabierta.");
      return { ok: true };
    },

    borrarGasto: (id) => {
      const x = obtener().gastos.find((g) => g.id === id);
      if (!x) return fallar({}, "Ese gasto ya no existe.");
      return borrarConPaquete({ gastos: [x] }, "Gasto borrado.");
    },
    borrarCosecha: (id) => {
      const x = obtener().cosechas.find((h) => h.id === id);
      if (!x) return fallar({}, "Esa cosecha ya no existe.");
      return borrarConPaquete({ cosechas: [x] }, "Cosecha borrada.");
    },
    borrarSiembra: (id) => {
      const e = obtener();
      const s = e.siembras.find((x) => x.id === id);
      if (!s) return fallar({}, "Esa siembra ya no existe.");
      const n = compartidosDe(e, id);
      if (n) return fallar({}, "Esta siembra participa en " + plural(n, "gasto compartido", "gastos compartidos") + ". Edítalos primero.");
      return borrarConPaquete({
        siembras: [s],
        gastos: e.gastos.filter((g) => g.siembraId === id),
        cosechas: e.cosechas.filter((h) => h.siembraId === id)
      }, "Siembra borrada.");
    },
    borrarCultivo: (id) => {
      const e = obtener();
      const c = e.cultivos.find((x) => x.id === id);
      if (!c) return fallar({}, "Ese cultivo ya no existe.");
      const n = contarSiembras(e, id);
      if (n > 0) return fallar({}, "Este cultivo tiene " + plural(n, "siembra", "siembras") + ". Bórralas primero.");
      return borrarConPaquete({ cultivos: [c] }, "Cultivo borrado.");
    },

    // anterior "" = crear · nueva null = borrar · si no, renombrar
    cambiarCategoria: (anterior, nueva) => {
      const e = obtener();
      const nombre = nueva === null ? null : limpiarTexto(nueva);
      if (nombre !== null) {
        if (!nombre || nombre.length > LIMITES.nombre) return fallar({}, "Escribe un nombre de máximo " + LIMITES.nombre + " letras.");
        if (e.categorias.some((c) => c !== anterior && norm(c) === norm(nombre))) return fallar({}, "Ya existe esa categoría.");
      } else if (e.gastos.some((g) => g.categoria === anterior) || e.categorias.length < 2) {
        return fallar({}, "No se puede borrar: tiene gastos o es la única.");
      }
      const categorias = !anterior ? e.categorias.concat([nombre])
        : e.categorias.map((c) => (c === anterior ? nombre : c)).filter((c) => c !== null);
      const gastos = nombre === null ? e.gastos : e.gastos.map((g) => (anterior && g.categoria === anterior ? Object.assign({}, g, { categoria: nombre }) : g));
      const r = aplicar(Object.assign({}, e, { categorias: categorias, gastos: gastos }));
      if (!r.ok) return fallar(r);
      avisar(nombre === null ? "Categoría borrada." : "Categoría guardada.");
      return { ok: true, nombre: nombre };
    },

    // ---- Respaldo ----
    exportarRespaldo: () => {
      const e = obtener();
      const marcado = Object.assign({}, e, { config: Object.assign({}, e.config, { ultimoRespaldo: new Date().toISOString() }) });
      try { descargarTexto(nombreArchivoRespaldo(), JSON.stringify(marcado)); }
      catch (err) { return fallar({}, "No se pudo crear el archivo de respaldo."); }
      aplicar(marcado);
      avisar("Archivo guardado en Descargas. Súbelo a tu WhatsApp o a un Drive privado.");
      return { ok: true };
    },
    importarDatos: (datos) => {
      const r = aplicar(datos);
      if (!r.ok) return fallar(r);
      avisar("Respaldo restaurado: " + describirDatos(datos) + ".");
      return { ok: true };
    },
    borrarMisDatos: () => {
      const nuevo = ES_DEMO ? crearSeed() : estadoVacio();
      const r = aplicar(nuevo);
      if (!r.ok) return fallar(r);
      try { localStorage.removeItem(CLAVE_ACTUAL + "-copia-danada"); } catch (e) {}
      avisar(ES_DEMO ? "Ejemplo restablecido." : "Se borraron todos tus datos.");
      return { ok: true };
    }
  };
}

// Conecta el estado de React con el almacenamiento. La Parte D lo llama una vez.
function useAlmacen() {
  const [inicial] = useState(() => cargarInicial());
  const [estado, setEstado] = useState(inicial.estado);
  const ref = useRef(inicial.estado);
  const t = useToasts();
  const accRef = useRef(null);
  if (!accRef.current) {
    const aplicar = (nuevo) => {
      const r = guardarEstado(CLAVE_ACTUAL, nuevo);
      if (r.ok) { ref.current = nuevo; setEstado(nuevo); }
      return r;
    };
    accRef.current = crearAcciones(() => ref.current, aplicar, t.mostrar);
  }
  return {
    estado: estado,
    acciones: accRef.current,
    aviso: { corrupto: !!inicial.corrupto, sinAlmacenamiento: !!inicial.sinAlmacenamiento },
    toast: t.toast,
    ocultarToast: t.ocultar
  };
}

// =====================================================================
// 7. RESPALDO: archivo, validación de lo que se importa
// =====================================================================
function nombreArchivoRespaldo() {
  return (ES_DEMO ? "cultivos-demo-respaldo-" : "cultivos-respaldo-") + hoyISO() + ".json";
}

function descargarTexto(nombre, texto) {
  const blob = new Blob([texto], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function leerArchivoTexto(archivo) {
  if (archivo.text) return archivo.text();
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result));
    lector.onerror = () => reject(new Error("No se pudo leer el archivo."));
    lector.readAsText(archivo);
  });
}

const LISTAS_RESPALDO = ["cultivos", "siembras", "gastos", "cosechas"];
const esTextoOk = (x, max) => typeof x === "string" && x.length <= (max || 2000);
const esNumeroOk = (x) => typeof x === "number" && isFinite(x);
// Un id válido: letras, números, guion o guion bajo (hasta 100). Se rechazan nombres que JavaScript
// ya usa por dentro (constructor, __proto__, toString...): podrían romper las búsquedas por id.
const esIdReservado = (x) => x === "prototype" || x.indexOf("__") === 0 || (x in Object.prototype);
const esIdOk = (x) => (typeof x === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(x) && !esIdReservado(x)) ||
  (typeof x === "number" && isFinite(x));
const notaOk = (x) => x === undefined || x === null || esTextoOk(x, 2000);
const textoONada = (x) => (typeof x === "string" ? x : "");

// El total de una cosecha debe ser cantidad × precio. La app redondea cantidad y precio a 2 decimales
// y el total a pesos enteros, así que se permite esa diferencia de redondeo y nada más.
const totalCosechaOk = (f) => Math.abs(f.total - f.cantidad * f.precio) <= 1 + 0.005 * (f.cantidad + f.precio);

// Cada función revisa UNA fila y devuelve una copia limpia (solo campos conocidos) o null.
const LIMPIAR_FILA = {
  cultivos: (f) => (esIdOk(f.id) && esTextoOk(f.nombre, 200) && f.nombre.trim() !== ""
    ? { id: f.id, nombre: f.nombre } : null),
  siembras: (f) => (esIdOk(f.id) && esIdOk(f.cultivoId) && esFechaValida(f.fecha) &&
    esNumeroOk(f.hectareas) && f.hectareas > 0 && f.hectareas <= 100000 &&
    (f.estado === "activa" || f.estado === "cerrada") && notaOk(f.nota)
    ? { id: f.id, cultivoId: f.cultivoId, fecha: f.fecha, hectareas: f.hectareas, estado: f.estado, nota: textoONada(f.nota) } : null),
  gastos: (f) => (esIdOk(f.id) && esIdOk(f.siembraId) && esFechaValida(f.fecha) &&
    esTextoOk(f.categoria, LIMITES.nombre) && f.categoria.trim() !== "" && esNumeroOk(f.valor) && f.valor >= 0 && f.valor <= LIMITES.monto &&
    notaOk(f.nota) &&
    (f.foto === undefined || f.foto === null || f.foto === "" ||
      (typeof f.foto === "string" && f.foto.indexOf("data:image/") === 0 && f.foto.length <= LIMITES.fotoChars * 1.5))
    ? { id: f.id, fecha: f.fecha, siembraId: f.siembraId, categoria: f.categoria, valor: f.valor, nota: textoONada(f.nota), foto: textoONada(f.foto), reparto: Array.isArray(f.reparto) ? f.reparto.filter(esIdOk) : [] } : null),
  cosechas: (f) => (esIdOk(f.id) && esIdOk(f.siembraId) && esFechaValida(f.fecha) &&
    esNumeroOk(f.cantidad) && f.cantidad > 0 && UNIDADES.indexOf(f.unidad) >= 0 &&
    esNumeroOk(f.precio) && f.precio >= 0 && esNumeroOk(f.total) && f.total >= 0 && f.total <= LIMITES.monto * 10 &&
    totalCosechaOk(f) && notaOk(f.nota)
    ? { id: f.id, fecha: f.fecha, siembraId: f.siembraId, cantidad: f.cantidad, unidad: f.unidad, precio: f.precio, total: f.total, nota: textoONada(f.nota) } : null)
};

// Valida el TEXTO de un respaldo ANTES de tocar nada. Devuelve {ok, datos} o {ok:false, error}.
function validarRespaldo(texto) {
  if (typeof texto !== "string") return { ok: false, error: "No es un respaldo válido" };
  if (texto.length > 25 * 1024 * 1024) return { ok: false, error: "Archivo muy grande" };
  let d;
  try { d = JSON.parse(texto); } catch (e) { return { ok: false, error: "No es un respaldo válido" }; }
  if (!d || typeof d !== "object" || Array.isArray(d)) return { ok: false, error: "Formato no reconocido" };
  if (!LISTAS_RESPALDO.some((k) => k in d)) return { ok: false, error: "No parece una copia de esta app" };
  if (d.esquema !== undefined && !Number.isInteger(d.esquema)) return { ok: false, error: "La copia está dañada (versión)" };
  if (Number.isInteger(d.esquema) && d.esquema > ESQUEMA_ACTUAL) {
    return { ok: false, error: "La copia es de una versión más nueva de la app" };
  }
  if (d.config !== undefined && (!d.config || typeof d.config !== "object" || Array.isArray(d.config))) {
    return { ok: false, error: "La copia está dañada (configuración)" };
  }
  if (d.categorias !== undefined && (!Array.isArray(d.categorias) || d.categorias.length > 200 ||
    !d.categorias.every((c) => esTextoOk(c, LIMITES.nombre) && c.trim() !== ""))) {
    return { ok: false, error: "La copia está dañada (categorías)" };
  }

  const limpio = { esquema: ESQUEMA_ACTUAL };
  for (const k of LISTAS_RESPALDO) {
    const lista = d[k] === undefined ? [] : d[k];
    if (!Array.isArray(lista) || lista.length > LIMITES.filas) return { ok: false, error: "La copia está dañada (" + k + ")" };
    const vistos = Object.create(null);
    limpio[k] = [];
    for (const f of lista) {
      const fila = f && typeof f === "object" && !Array.isArray(f) ? LIMPIAR_FILA[k](f) : null;
      if (!fila || vistos[fila.id]) return { ok: false, error: "La copia está dañada (" + k + ")" };
      vistos[fila.id] = true;
      limpio[k].push(fila);
    }
  }
  if (!referenciasOk(limpio)) {
    const cult = Object.create(null), sie = Object.create(null);
    limpio.cultivos.forEach((c) => { cult[c.id] = true; });
    limpio.siembras.forEach((s) => { sie[s.id] = true; });
    const donde = !limpio.siembras.every((s) => cult[s.cultivoId]) ? "siembras" :
      !limpio.gastos.every((g) => gastoRefOk(g, sie)) ? "gastos" : "cosechas";
    return { ok: false, error: "La copia está dañada (" + donde + ")" };
  }
  limpio.categorias = listaCategorias(d.categorias, limpio.gastos);
  const cfg = d.config || {};
  limpio.config = {
    ultimoRespaldo: typeof cfg.ultimoRespaldo === "string" && isFinite(Date.parse(cfg.ultimoRespaldo)) ? cfg.ultimoRespaldo : null,
    creado: typeof cfg.creado === "string" && isFinite(Date.parse(cfg.creado)) ? cfg.creado : new Date().toISOString()
  };
  return { ok: true, datos: limpio };
}

// =====================================================================
// 5. VENTANAS (modales): hoja que sube desde abajo, botones al alcance del pulgar
// =====================================================================
function Hoja({ titulo, onCerrar, children, pie }) {
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  useEffect(() => {
    const alTecla = (e) => { if (e.key === "Escape") cerrarRef.current(); };
    document.addEventListener("keydown", alTecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", alTecla); document.body.style.overflow = antes; };
  }, []);
  return (
    <div className="hoja-fondo" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="hoja" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="hoja-cab">
          <h2>{titulo}</h2>
          <button className="boton boton-texto" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        <div className="hoja-cuerpo">{children}</div>
        {pie ? <div className="hoja-pie">{pie}</div> : null}
      </div>
    </div>
  );
}

function Campo({ etiqueta, error, ayuda, children }) {
  return (
    <div className="campo">
      <span className="rotulo">{etiqueta}</span>
      {children}
      {error ? <div className="campo-error" role="alert">{error}</div> : null}
      {!error && ayuda ? <div className="campo-ayuda">{ayuda}</div> : null}
    </div>
  );
}

function Chips({ opciones, valor, onElegir }) {
  return (
    <div className="chips">
      {opciones.map((o) => (
        <button key={o} type="button" className="chip" aria-pressed={valor === o} onClick={() => onElegir(o)}>{o}</button>
      ))}
    </div>
  );
}

function BotonesGuardar({ onCerrar, onGuardar, deshabilitado, texto }) {
  return (
    <>
      <button className="boton boton-sec" onClick={onCerrar}>Cancelar</button>
      <button className="boton boton-primario boton-crece" onClick={onGuardar} disabled={deshabilitado}>{texto || "Guardar"}</button>
    </>
  );
}

// Siembras para elegir: activas primero, la más nueva arriba
function siembrasOrdenadas(estado) {
  return estado.siembras.slice().sort((a, b) => {
    const ca = a.estado === "cerrada" ? 1 : 0, cb = b.estado === "cerrada" ? 1 : 0;
    if (ca !== cb) return ca - cb;
    return a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0;
  });
}
function textoOpcionSiembra(estado, s) {
  return etiquetaSiembra(estado, s) + " · " + fmtNum(s.hectareas) + " ha" + (s.estado === "cerrada" ? " (cerrada)" : "");
}

function SelectorSiembra({ estado, valor, onCambiar, invalido }) {
  return (
    <select className="entrada" value={valor} onChange={(e) => onCambiar(e.target.value)} aria-invalid={invalido}>
      <option value="">Elige la siembra…</option>
      {siembrasOrdenadas(estado).map((s) => (
        <option key={s.id} value={s.id}>{textoOpcionSiembra(estado, s)}</option>
      ))}
    </select>
  );
}

function SinSiembras({ abrir }) {
  return (
    <div className="nota-caja">
      Primero crea una siembra: ahí se anotan los gastos y las cosechas.
      <div style={{ marginTop: 10 }}>
        <button className="boton boton-sec" onClick={() => abrir({ tipo: "siembra" })}>Crear siembra</button>
      </div>
    </div>
  );
}

function useCampos(inicial) {
  const [f, setF] = useState(inicial);
  const [error, setError] = useState(null);
  const poner = (k, v) => {
    setF((p) => Object.assign({}, p, { [k]: v }));
    setError((e) => (e && e.campo === k ? null : e));
  };
  const err = (c) => (error && error.campo === c ? error.error : null);
  return { f: f, poner: poner, error: error, setError: setError, err: err };
}

function FormCultivo({ acciones, editando, onCerrar }) {
  const { f, poner, error, setError, err } = useCampos({ nombre: editando ? editando.nombre : "" });
  const guardar = () => {
    const r = acciones.guardarCultivo({ nombre: f.nombre }, editando ? editando.id : null);
    if (!r.ok) { setError(r); return; }
    onCerrar();
  };
  return (
    <Hoja titulo={editando ? "Editar cultivo" : "Nuevo cultivo"} onCerrar={onCerrar}
      pie={<BotonesGuardar onCerrar={onCerrar} onGuardar={guardar} />}>
      <Campo etiqueta="Nombre del cultivo" error={err("nombre")}>
        <input className="entrada" value={f.nombre} maxLength={LIMITES.nombre} placeholder="Ej. Ahuyama"
          aria-invalid={!!err("nombre")} onChange={(e) => poner("nombre", e.target.value)} />
      </Campo>
      {!editando && !f.nombre ? (
        <div className="campo">
          <span className="rotulo">Sugeridos</span>
          <Chips opciones={["Ahuyama", "Maíz"]} valor="" onElegir={(v) => poner("nombre", v)} />
        </div>
      ) : null}
      {error && !error.campo ? <div className="error-general">{error.error}</div> : null}
    </Hoja>
  );
}

function FormSiembra({ estado, acciones, editando, onCerrar, abrir }) {
  const { f, poner, error, setError, err } = useCampos(editando ? {
    cultivoId: editando.cultivoId, fecha: editando.fecha, hectareas: String(editando.hectareas).replace(".", ","),
    estado: editando.estado, nota: editando.nota || ""
  } : {
    cultivoId: estado.cultivos.length === 1 ? estado.cultivos[0].id : "", fecha: hoyISO(), hectareas: "", estado: "activa", nota: ""
  });
  const guardar = () => {
    const r = acciones.guardarSiembra(f, editando ? editando.id : null);
    if (!r.ok) { setError(r); return; }
    onCerrar();
  };
  const sinCultivos = estado.cultivos.length === 0;
  return (
    <Hoja titulo={editando ? "Editar siembra" : "Nueva siembra"} onCerrar={onCerrar}
      pie={sinCultivos ? null : <BotonesGuardar onCerrar={onCerrar} onGuardar={guardar} />}>
      {sinCultivos ? (
        <div className="nota-caja">
          Primero crea un cultivo (por ejemplo, Ahuyama o Maíz).
          <div style={{ marginTop: 10 }}>
            <button className="boton boton-sec" onClick={() => abrir({ tipo: "cultivo" })}>Crear cultivo</button>
          </div>
        </div>
      ) : (
        <>
          <Campo etiqueta="Cultivo" error={err("cultivoId")}>
            <Chips opciones={estado.cultivos.map((c) => c.nombre)}
              valor={(estado.cultivos.find((c) => c.id === f.cultivoId) || {}).nombre}
              onElegir={(nombre) => poner("cultivoId", estado.cultivos.find((c) => c.nombre === nombre).id)} />
          </Campo>
          <Campo etiqueta="Fecha de siembra" error={err("fecha")}>
            <input type="date" className="entrada" value={f.fecha} aria-invalid={!!err("fecha")}
              onChange={(e) => poner("fecha", e.target.value)} />
          </Campo>
          <Campo etiqueta="Hectáreas" error={err("hectareas")} ayuda="Ejemplo: 1,5">
            <input className="entrada" inputMode="decimal" value={f.hectareas} placeholder="0"
              aria-invalid={!!err("hectareas")} onChange={(e) => poner("hectareas", e.target.value)} />
          </Campo>
          {editando ? (
            <Campo etiqueta="Estado">
              <Chips opciones={["Activa", "Cerrada"]} valor={f.estado === "cerrada" ? "Cerrada" : "Activa"}
                onElegir={(v) => poner("estado", v === "Cerrada" ? "cerrada" : "activa")} />
            </Campo>
          ) : null}
          <Campo etiqueta="Nota (opcional)" error={err("nota")}>
            <textarea className="entrada" value={f.nota} maxLength={LIMITES.nota} onChange={(e) => poner("nota", e.target.value)} />
          </Campo>
          {error && !error.campo ? <div className="error-general">{error.error}</div> : null}
        </>
      )}
    </Hoja>
  );
}

function FormGasto({ estado, acciones, editando, onCerrar, abrir }) {
  const porDefecto = () => { const o = siembrasOrdenadas(estado)[0]; return o ? o.id : ""; };
  const { f, poner, error, setError, err } = useCampos(editando ? {
    fecha: editando.fecha, siembraId: editando.siembraId, categoria: editando.categoria,
    valor: String(editando.valor), nota: editando.nota || "", foto: editando.foto || "", reparto: editando.reparto || []
  } : { fecha: hoyISO(), siembraId: porDefecto(), categoria: "", valor: "", nota: "", foto: "",
    reparto: estado.siembras.filter((s) => s.estado !== "cerrada").map((s) => s.id) });
  const [nuevaCat, setNuevaCat] = useState(null);
  const tipo = f.siembraId === COMP ? "Compartido" : f.siembraId === FINCA ? "Inversión finca" : "Un cultivo";
  const [procesando, setProcesando] = useState(false);
  const [viendoFoto, setViendoFoto] = useState(false);
  const n = parseNumero(f.valor);

  const elegirFoto = async (e) => {
    const archivo = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!archivo) return;
    setProcesando(true);
    try { poner("foto", await reducirFoto(archivo)); }
    catch (x) { setError({ campo: "foto", error: x.message }); }
    setProcesando(false);
  };
  const guardar = () => {
    const r = acciones.guardarGasto(f, editando ? editando.id : null);
    if (!r.ok) { setError(r); return; }
    onCerrar();
  };
  if (estado.siembras.length === 0 && !editando) {
    return <Hoja titulo="Nuevo gasto" onCerrar={onCerrar}><SinSiembras abrir={abrir} /></Hoja>;
  }
  return (
    <Hoja titulo={editando ? "Editar gasto" : "Nuevo gasto"} onCerrar={onCerrar}
      pie={<BotonesGuardar onCerrar={onCerrar} onGuardar={guardar} deshabilitado={procesando} />}>
      <Campo etiqueta="Valor" error={err("valor")}>
        <input className="entrada" inputMode="decimal" value={f.valor} placeholder="$ 0" autoFocus={!editando}
          aria-invalid={!!err("valor")} onChange={(e) => poner("valor", e.target.value)} />
        {isFinite(n) && n > 0 ? <div className="campo-total">{cop(n)}</div> : null}
      </Campo>
      <Campo etiqueta="Categoría" error={err("categoria")}>
        <Chips opciones={estado.categorias} valor={f.categoria} onElegir={(v) => poner("categoria", v)} />
        {nuevaCat === null ? <button className="boton boton-texto" onClick={() => setNuevaCat("")}>+ Nueva categoría</button> : (
          <div className="herramientas" style={{ marginTop: 8 }}>
            <input className="entrada" value={nuevaCat} maxLength={LIMITES.nombre} placeholder="Ej. Documentación" onChange={(e) => setNuevaCat(e.target.value)} />
            <button className="boton boton-sec" onClick={() => { const r = acciones.cambiarCategoria("", nuevaCat); if (r.ok) { poner("categoria", r.nombre); setNuevaCat(null); } }}>Crear</button>
          </div>
        )}
      </Campo>
      <Campo etiqueta="¿Para qué es?" error={err("siembraId")}
        ayuda={tipo === "Compartido" ? "Se reparte según las hectáreas de las siembras marcadas." : tipo === "Inversión finca" ? "Escrituras, herramientas. No resta utilidad a los cultivos." : null}>
        <Chips opciones={["Un cultivo", "Compartido", "Inversión finca"]} valor={tipo}
          onElegir={(v) => poner("siembraId", v === "Compartido" ? COMP : v === "Inversión finca" ? FINCA : porDefecto())} />
        <div style={{ marginTop: 10 }}>
          {tipo === "Un cultivo" ? <SelectorSiembra estado={estado} valor={f.siembraId} invalido={!!err("siembraId")} onCambiar={(v) => poner("siembraId", v)} /> : null}
          {tipo === "Compartido" ? <div className="chips">{siembrasOrdenadas(estado).map((s) => {
            const on = f.reparto.indexOf(s.id) >= 0;
            return <button key={s.id} type="button" className="chip" aria-pressed={on}
              onClick={() => poner("reparto", on ? f.reparto.filter((x) => x !== s.id) : f.reparto.concat([s.id]))}>{textoOpcionSiembra(estado, s)}</button>;
          })}</div> : null}
        </div>
      </Campo>
      <Campo etiqueta="Fecha" error={err("fecha")}>
        <input type="date" className="entrada" value={f.fecha} max={hoyISO()} aria-invalid={!!err("fecha")}
          onChange={(e) => poner("fecha", e.target.value)} />
      </Campo>
      <Campo etiqueta="Nota (opcional)" error={err("nota")}>
        <textarea className="entrada" value={f.nota} maxLength={LIMITES.nota} onChange={(e) => poner("nota", e.target.value)} />
      </Campo>
      <Campo etiqueta="Foto del recibo (opcional)" error={err("foto")}>
        <div className="foto-fila">
          {f.foto ? <img className="foto-mini" src={f.foto} alt="Foto del recibo" onClick={() => setViendoFoto(true)} /> : null}
          <label className="boton boton-sec" style={{ cursor: "pointer" }}>
            {procesando ? "Preparando foto…" : f.foto ? "Cambiar foto" : "Agregar foto"}
            <input type="file" accept="image/*" className="oculto" onChange={elegirFoto} />
          </label>
          {f.foto ? <button className="boton boton-texto" onClick={() => poner("foto", "")}>Quitar</button> : null}
        </div>
      </Campo>
      {error && !error.campo ? <div className="error-general">{error.error}</div> : null}
      {viendoFoto ? <VisorFoto foto={f.foto} onCerrar={() => setViendoFoto(false)} /> : null}
    </Hoja>
  );
}

function FormCosecha({ estado, acciones, editando, onCerrar, abrir }) {
  const porDefecto = () => { const o = siembrasOrdenadas(estado)[0]; return o ? o.id : ""; };
  const { f, poner, error, setError, err } = useCampos(editando ? {
    fecha: editando.fecha, siembraId: editando.siembraId, cantidad: String(editando.cantidad).replace(".", ","),
    unidad: editando.unidad, precio: String(editando.precio).replace(".", ","), nota: editando.nota || ""
  } : { fecha: hoyISO(), siembraId: porDefecto(), cantidad: "", unidad: "kg", precio: "", nota: "" });
  const c = parseNumero(f.cantidad), p = parseNumero(f.precio);
  const guardar = () => {
    const r = acciones.guardarCosecha(f, editando ? editando.id : null);
    if (!r.ok) { setError(r); return; }
    onCerrar();
  };
  if (estado.siembras.length === 0) {
    return <Hoja titulo="Nueva cosecha" onCerrar={onCerrar}><SinSiembras abrir={abrir} /></Hoja>;
  }
  return (
    <Hoja titulo={editando ? "Editar cosecha" : "Nueva cosecha"} onCerrar={onCerrar}
      pie={<BotonesGuardar onCerrar={onCerrar} onGuardar={guardar} />}>
      <Campo etiqueta="Cantidad" error={err("cantidad")}>
        <input className="entrada" inputMode="decimal" value={f.cantidad} placeholder="0" autoFocus={!editando}
          aria-invalid={!!err("cantidad")} onChange={(e) => poner("cantidad", e.target.value)} />
      </Campo>
      <Campo etiqueta="Unidad" error={err("unidad")}>
        <Chips opciones={UNIDADES} valor={f.unidad} onElegir={(v) => poner("unidad", v)} />
      </Campo>
      <Campo etiqueta={"Precio por " + (f.unidad === "bultos" ? "bulto" : f.unidad === "toneladas" ? "tonelada" : "kg")} error={err("precio")}>
        <input className="entrada" inputMode="decimal" value={f.precio} placeholder="$ 0"
          aria-invalid={!!err("precio")} onChange={(e) => poner("precio", e.target.value)} />
        {isFinite(c) && isFinite(p) && c > 0 && p > 0 ? <div className="campo-total">Total: {cop(c * p)}</div> : null}
      </Campo>
      <Campo etiqueta="Siembra" error={err("siembraId")}>
        <SelectorSiembra estado={estado} valor={f.siembraId} invalido={!!err("siembraId")} onCambiar={(v) => poner("siembraId", v)} />
      </Campo>
      <Campo etiqueta="Fecha" error={err("fecha")}>
        <input type="date" className="entrada" value={f.fecha} max={hoyISO()} aria-invalid={!!err("fecha")}
          onChange={(e) => poner("fecha", e.target.value)} />
      </Campo>
      <Campo etiqueta="Nota (opcional)" error={err("nota")}>
        <textarea className="entrada" value={f.nota} maxLength={LIMITES.nota} onChange={(e) => poner("nota", e.target.value)} />
      </Campo>
      {error && !error.campo ? <div className="error-general">{error.error}</div> : null}
    </Hoja>
  );
}

function Confirmar({ titulo, texto, textoBoton, peligro, alConfirmar, onCerrar }) {
  const aceptar = () => { onCerrar(); alConfirmar(); };
  return (
    <Hoja titulo={titulo} onCerrar={onCerrar}
      pie={<>
        <button className="boton boton-sec" onClick={onCerrar}>Cancelar</button>
        <button className={"boton boton-crece " + (peligro ? "boton-peligro" : "boton-primario")} onClick={aceptar}>{textoBoton || "Aceptar"}</button>
      </>}>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.45 }}>{texto}</p>
    </Hoja>
  );
}

function VisorFoto({ foto, onCerrar }) {
  return (
    <div className="visor" role="dialog" aria-modal="true" aria-label="Foto del recibo" onClick={onCerrar}>
      <div className="visor-barra"><button className="boton boton-texto" onClick={onCerrar}>Cerrar ✕</button></div>
      <img src={foto} alt="Foto del recibo" />
    </div>
  );
}

function ModalImportar({ estado, acciones, onCerrar }) {
  const [paso, setPaso] = useState({ tipo: "elegir" });
  const leer = async (e) => {
    const archivo = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!archivo) return;
    if (archivo.size > 25 * 1024 * 1024) { setPaso({ tipo: "error", mensaje: "El archivo es muy grande (máximo 25 MB)." }); return; }
    setPaso({ tipo: "leyendo" });
    let texto;
    try { texto = await leerArchivoTexto(archivo); }
    catch (x) { setPaso({ tipo: "error", mensaje: "No se pudo leer el archivo." }); return; }
    const v = validarRespaldo(texto);
    if (!v.ok) setPaso({ tipo: "error", mensaje: v.error + ". No se cambió nada." });
    else setPaso({ tipo: "listo", datos: v.datos, nombre: archivo.name });
  };
  const elegir = (
    <label className="boton boton-primario boton-bloque" style={{ cursor: "pointer" }}>
      Elegir archivo de respaldo
      <input type="file" accept=".json,application/json" className="oculto" onChange={leer} />
    </label>
  );
  return (
    <Hoja titulo="Importar respaldo" onCerrar={onCerrar}
      pie={paso.tipo === "listo" ? <>
        <button className="boton boton-sec" onClick={onCerrar}>Cancelar</button>
        <button className="boton boton-peligro boton-crece"
          onClick={() => { const r = acciones.importarDatos(paso.datos); if (r.ok) onCerrar(); }}>Reemplazar todo</button>
      </> : null}>
      {paso.tipo === "elegir" ? (
        <>
          <p style={{ marginTop: 0 }}>Elige el archivo .json que guardaste con Exportar. Primero se revisa; no se cambia nada sin tu confirmación.</p>
          {elegir}
        </>
      ) : null}
      {paso.tipo === "leyendo" ? <p>Revisando el archivo…</p> : null}
      {paso.tipo === "error" ? (
        <>
          <div className="error-general">{paso.mensaje}</div>
          {elegir}
        </>
      ) : null}
      {paso.tipo === "listo" ? (
        <>
          <div className="resumen-dos">
            <div><b>El respaldo trae</b>{describirDatos(paso.datos)}</div>
            <div><b>Tu celular tiene ahora</b>{describirDatos(estado)}</div>
          </div>
          <div className="nota-caja">Al reemplazar, lo que hay ahora en el celular se pierde. Si quieres conservarlo, cancela y exporta primero.</div>
        </>
      ) : null}
    </Hoja>
  );
}

function ModalBorrarDatos({ estado, acciones, onCerrar }) {
  return (
    <Hoja titulo={ES_DEMO ? "Restablecer ejemplo" : "Borrar mis datos"} onCerrar={onCerrar}
      pie={<>
        <button className="boton boton-sec" onClick={onCerrar}>Cancelar</button>
        <button className="boton boton-peligro boton-crece" onClick={() => { const r = acciones.borrarMisDatos(); if (r.ok) onCerrar(); }}>
          {ES_DEMO ? "Restablecer" : "Borrar todo"}
        </button>
      </>}>
      <div className="error-general">
        {ES_DEMO
          ? "Se vuelven a cargar los datos de ejemplo. Tus datos reales no se tocan."
          : "Se borra todo lo que hay en este celular: " + describirDatos(estado) + ". No se puede deshacer."}
      </div>
      {ES_DEMO ? null : <p style={{ margin: 0 }}>Si no tienes un respaldo, cancela y exporta uno primero.</p>}
    </Hoja>
  );
}

function FilaCategoria({ nombre, acciones }) {
  const [v, setV] = useState(nombre);
  return (
    <div className="herramientas">
      <input className="entrada" aria-label={"Categoría " + nombre} value={v} maxLength={LIMITES.nombre} onChange={(e) => setV(e.target.value)} />
      {v !== nombre
        ? <button className="boton boton-primario" onClick={() => acciones.cambiarCategoria(nombre, v)}>Guardar</button>
        : <button className="boton boton-texto" onClick={() => acciones.cambiarCategoria(nombre, null)}>Borrar</button>}
    </div>
  );
}

// Router de ventanas. La Parte D guarda un "modal" en su estado y lo pasa aquí.
//   abrir({ tipo: "gasto" | "cosecha" | "siembra" | "cultivo", editando?: registro })
//   abrir({ tipo: "confirmar", titulo, texto, textoBoton, peligro, alConfirmar })
//   abrir({ tipo: "foto", foto })  ·  abrir({ tipo: "importar" })  ·  abrir({ tipo: "borrar-datos" })
function Modales({ modal, cerrar, abrir, estado, acciones }) {
  if (!modal) return null;
  switch (modal.tipo) {
    case "categorias": return <Hoja titulo="Categorías" onCerrar={cerrar}>
      <p className="sub">Cambia un nombre y toca Guardar. Las nuevas se crean al registrar un gasto.</p>
      {estado.categorias.map((c) => <FilaCategoria key={c} nombre={c} acciones={acciones} />)}
    </Hoja>;
    case "cultivo": return <FormCultivo acciones={acciones} editando={modal.editando} onCerrar={cerrar} />;
    case "siembra": return <FormSiembra estado={estado} acciones={acciones} editando={modal.editando} onCerrar={cerrar} abrir={abrir} />;
    case "gasto": return <FormGasto estado={estado} acciones={acciones} editando={modal.editando} onCerrar={cerrar} abrir={abrir} />;
    case "cosecha": return <FormCosecha estado={estado} acciones={acciones} editando={modal.editando} onCerrar={cerrar} abrir={abrir} />;
    case "confirmar": return <Confirmar titulo={modal.titulo} texto={modal.texto} textoBoton={modal.textoBoton} peligro={modal.peligro} alConfirmar={modal.alConfirmar} onCerrar={cerrar} />;
    case "foto": return <VisorFoto foto={modal.foto} onCerrar={cerrar} />;
    case "importar": return <ModalImportar estado={estado} acciones={acciones} onCerrar={cerrar} />;
    case "borrar-datos": return <ModalBorrarDatos estado={estado} acciones={acciones} onCerrar={cerrar} />;
    default: return null;
  }
}

// Pide confirmación antes de borrar (dice qué se va a borrar). La usa la Parte D.
function pedirBorrado(abrir, estado, acciones, tipo, id) {
  if (tipo === "gasto") {
    const g = estado.gastos.find((x) => x.id === id); if (!g) return;
    abrir({ tipo: "confirmar", titulo: "¿Borrar este gasto?", peligro: true, textoBoton: "Borrar",
      texto: cop(g.valor) + " · " + g.categoria + " · " + fmtFecha(g.fecha), alConfirmar: () => acciones.borrarGasto(id) });
  } else if (tipo === "cosecha") {
    const h = estado.cosechas.find((x) => x.id === id); if (!h) return;
    abrir({ tipo: "confirmar", titulo: "¿Borrar esta cosecha?", peligro: true, textoBoton: "Borrar",
      texto: fmtNum(h.cantidad) + " " + h.unidad + " · " + cop(h.total) + " · " + fmtFecha(h.fecha), alConfirmar: () => acciones.borrarCosecha(id) });
  } else if (tipo === "siembra") {
    const s = estado.siembras.find((x) => x.id === id); if (!s) return;
    const r = contarRelacionados(estado, id);
    const extra = r.gastos + r.cosechas > 0
      ? " Se borrarán también " + plural(r.gastos, "gasto", "gastos") + " y " + plural(r.cosechas, "cosecha", "cosechas") + " de esta siembra."
      : "";
    abrir({ tipo: "confirmar", titulo: "¿Borrar esta siembra?", peligro: true, textoBoton: "Borrar",
      texto: etiquetaSiembra(estado, s) + "." + extra + " Podrás deshacerlo unos segundos.", alConfirmar: () => acciones.borrarSiembra(id) });
  } else if (tipo === "cultivo") {
    const c = estado.cultivos.find((x) => x.id === id); if (!c) return;
    if (contarSiembras(estado, id) > 0) { acciones.borrarCultivo(id); return; } // avisa por qué no se puede
    abrir({ tipo: "confirmar", titulo: "¿Borrar este cultivo?", peligro: true, textoBoton: "Borrar",
      texto: c.nombre, alConfirmar: () => acciones.borrarCultivo(id) });
  }
}

/* ===================== FIN DE LA PARTE C ===================== */
/* =====================================================================
   CONTROL DE CULTIVOS — app.jsx — PARTE D (v1)
   Sección: 8 Pantallas (Gastos, Cultivos, Resumen, Cosecha, Más) · 9 Arranque
   Va DESPUÉS de las Partes B y C, en el mismo app.jsx.
   ===================================================================== */

const ESTILOS_D = `
html,body{margin:0;padding:0;background:var(--fondo);color:var(--texto);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:16px;line-height:1.4;-webkit-text-size-adjust:100%}
body{overscroll-behavior-y:none}
.app{max-width:560px;margin:0 auto;min-height:100vh;padding-top:env(safe-area-inset-top,0px)}
.contenido{padding:4px 16px calc(var(--nav-h) + env(safe-area-inset-bottom,0px) + 96px)}
.titulo{font-size:28px;line-height:1.15;margin:14px 0 4px;font-weight:800;letter-spacing:-.01em}
.subtitulo{color:var(--texto2);margin:0 0 14px;font-size:15px}
.seccion{font-size:18px;font-weight:700;margin:24px 0 10px}
.tarjeta{background:var(--tarjeta);border:1px solid var(--borde);border-radius:var(--radio);padding:14px 16px;margin-bottom:12px}
.cifra-grande{font-size:34px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.1;letter-spacing:-.02em}
.cifra{font-variant-numeric:tabular-nums;font-weight:700}
.sub{color:var(--texto2);font-size:14px}
.pos{color:var(--verde-osc)}
.neg{color:var(--rojo)}
.fila{display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:12px 14px;margin-bottom:10px;background:var(--tarjeta);border:1px solid var(--borde);border-radius:var(--radio);text-align:left;cursor:pointer;transition:background .15s ease}
.fila:active{background:var(--verde-cla)}
.fila-izq{flex:1;min-width:0}
.fila-titulo{font-weight:700;font-size:16px}
.fila-sub{color:var(--texto2);font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fila-der{text-align:right;font-weight:700;font-variant-numeric:tabular-nums;display:flex;flex-direction:column;align-items:flex-end;gap:2px}
.insignia{display:inline-block;font-size:12px;font-weight:600;padding:2px 9px;border-radius:999px;background:var(--verde-cla);color:var(--verde-osc)}
.insignia-gris{background:#ECE8D8;color:var(--texto2)}
.barra{height:10px;border-radius:6px;background:var(--verde-cla);overflow:hidden;margin-top:6px}
.barra i{display:block;height:100%;background:var(--verde);border-radius:6px}
.barra-rojo i{background:#B65A52}
.renglon{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.bloque-barra{margin-bottom:14px}
.vacio{text-align:center;padding:40px 16px;color:var(--texto2)}
.vacio h3{color:var(--texto);margin:14px 0 6px;font-size:19px}
.vacio p{margin:0 auto;max-width:320px}
.vacio .boton{margin-top:16px}
.vacio-icono{color:var(--verde);opacity:.8}
.banda{border-radius:12px;padding:10px 14px;margin:8px 0;font-size:14px;display:flex;gap:10px;align-items:center;justify-content:space-between}
.banda-ambar{background:var(--ambar-cla);color:var(--ambar)}
.banda-rojo{background:var(--rojo-cla);color:var(--rojo)}
.banda-verde{background:var(--verde-cla);color:var(--verde-osc)}
.banda a{color:inherit;font-weight:700}
.banda .boton{min-height:40px;padding:0 14px;font-size:14px;flex:none}
.herramientas{display:flex;gap:8px;margin-bottom:12px}
.herramientas .entrada{flex:1}
.herramientas .boton{flex:none}
.filtros{margin-bottom:14px}
.filtros-fechas{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.nav{position:fixed;left:0;right:0;bottom:0;z-index:40;background:#fff;border-top:1px solid var(--borde);padding-bottom:env(safe-area-inset-bottom,0px)}
.nav-in{max-width:560px;margin:0 auto;display:flex;height:var(--nav-h)}
.nav button{flex:1;border:0;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:12px;color:var(--texto2);cursor:pointer;position:relative;min-width:0}
.nav button[aria-current="page"]{color:var(--verde-osc);font-weight:700}
.nav button[aria-current="page"]::before{content:"";position:absolute;top:0;width:36px;height:3px;border-radius:0 0 3px 3px;background:var(--verde)}
.fab{position:fixed;right:max(16px,calc(50vw - 264px));bottom:calc(var(--nav-h) + env(safe-area-inset-bottom,0px) + 16px);z-index:30;min-height:56px;padding:0 22px 0 18px;border-radius:999px;border:0;background:var(--verde);color:#fff;font-weight:700;font-size:16px;display:flex;align-items:center;gap:8px;cursor:pointer;box-shadow:0 4px 14px rgba(35,82,48,.35);transition:transform .12s ease}
.fab:active{transform:scale(.96)}
.detalle-fila{display:flex;justify-content:space-between;gap:14px;padding:10px 0;border-bottom:1px solid var(--borde)}
.detalle-fila:last-child{border-bottom:0}
.detalle-fila span:first-child{color:var(--texto2)}
.detalle-fila span:last-child{text-align:right;font-weight:600;font-variant-numeric:tabular-nums}
.zona-peligro{margin-top:28px;padding-top:8px}
.boton-borde-rojo{background:transparent;color:var(--rojo);border:1.5px solid var(--rojo)}
.enlace{color:var(--verde-osc);font-weight:600}
.falla-pantalla{margin:24px 16px;padding:16px;border-radius:16px;background:#fff;border:1px solid var(--borde)}
/* ===== Decoración de finca (v6) ===== */
:root{--tierra:#7A5230;--ahuyama:#D9822B;--ahuyama-cla:#FBE9D3;--maiz:#E2B93B;--maiz-cla:#FAF0CB;--serif:Georgia,"Times New Roman",serif}
body{background-image:repeating-linear-gradient(172deg,rgba(47,107,58,.035) 0 2px,transparent 2px 22px)}
.cab{position:relative;height:168px;margin:0 -16px -22px;background:linear-gradient(180deg,#2B6136,#3E7C47);color:#fff;overflow:hidden;border-radius:0 0 24px 24px}
.cab-paisaje{position:absolute;left:0;bottom:0;width:100%;height:100%}
.cab-txt{position:absolute;left:20px;right:20px;top:20px}
.cab-peq{font-size:12.5px;letter-spacing:.12em;text-transform:uppercase;opacity:.9;font-weight:600}
.cab-titulo{font-family:var(--serif);font-size:31px;line-height:1.1;margin:4px 0 0;font-weight:700}
.cab-lema{font-size:13.5px;opacity:.93;margin-top:4px}
.cab ~ *{position:relative;z-index:1}
.tarjeta{position:relative;border-radius:18px;box-shadow:0 2px 6px rgba(70,60,20,.06)}
.seccion{font-family:var(--serif);color:var(--verde-osc);font-size:19px}
.hoja-cab h2{font-family:var(--serif)}
.hoja-deco{position:absolute;right:10px;top:8px;width:56px;height:56px;opacity:.1;color:var(--verde);pointer-events:none}
.dia{font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--tierra);margin:14px 4px 8px;display:flex;align-items:center;gap:8px}
.dia::after{content:"";flex:1;height:1px;background:repeating-linear-gradient(90deg,var(--borde) 0 5px,transparent 5px 9px)}
.ico{width:44px;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;flex:none}
.i-mo{background:#F3E4D3;color:#8A5A2B}.i-fe{background:var(--verde-cla);color:var(--verde-osc)}
.i-fu{background:#DDEBF2;color:#2F6A86}.i-se{background:var(--maiz-cla);color:#8A6A00}
.i-tr{background:#ECE8D8;color:#58513A}.i-ot{background:#EFE6F1;color:#6A4A74}
.fila{padding-left:10px;box-shadow:0 1px 3px rgba(70,60,20,.05)}
.total-g{background:var(--maiz-cla);border-color:#EBDCA0}
.total-g .cifra-grande{color:#6B5200;font-family:var(--serif)}
.util{background:linear-gradient(135deg,#2F6B3A 0%,#3F8148 100%);color:#fff;border:0;overflow:hidden}
.util .sub{color:#D7EBDA}
.util .cifra-grande{font-family:var(--serif)}
.util .pos,.util .cifra-grande.pos{color:#fff}
.util .neg,.util .cifra-grande.neg{color:#FFD9D4}
.util .cifra{color:#fff}
.util-marca{position:absolute;right:6px;bottom:-4px;width:120px;opacity:.22;pointer-events:none}
.punto-c{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px}
.cul{padding:0;overflow:hidden;border-radius:20px}
.cul-arte{height:104px;position:relative}
.cul-arte svg{position:absolute;inset:0;width:100%;height:100%}
.cul-info{padding:12px 16px 14px}
.nav .pi{width:54px;height:30px;border-radius:15px;display:flex;align-items:center;justify-content:center;transition:background .15s ease}
.nav button[aria-current="page"] .pi{background:var(--verde-cla)}
.nav button[aria-current="page"]::before{content:none}
.fab{background:linear-gradient(180deg,#388148,#2F6B3A)}
/* ===== Inicio (v7) ===== */
.nav button{font-size:11px}
.nav .pi{width:48px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}
.ficha{border-radius:18px;padding:13px 14px;border:1px solid var(--borde);box-shadow:0 2px 6px rgba(70,60,20,.06)}
.ficha .cifra-ficha{font-family:var(--serif);font-size:21px;font-weight:700;margin-top:2px;font-variant-numeric:tabular-nums}
.f-gas{background:var(--maiz-cla);border-color:#EBDCA0}.f-gas .cifra-ficha{color:#6B5200}
.f-ing{background:var(--verde-cla);border-color:var(--verde-med)}.f-ing .cifra-ficha{color:var(--verde-osc)}
.util .cifra-grande{font-size:38px;margin:2px 0 6px}
.estado2{display:inline-flex;align-items:center;background:rgba(255,255,255,.18);border-radius:999px;padding:3px 12px;font-size:13px;font-weight:600;color:#fff}
.sec-inicio{margin:18px 2px 10px;align-items:center}
.sec-inicio .boton-texto{min-height:40px;padding:0 4px}
.fab-ancho{left:max(16px,calc(50vw - 264px));justify-content:center;min-height:58px;font-size:18px;padding:0 22px}
`;

// ---------- Íconos (SVG sencillos) ----------
function Icono({ n, tam }) {
  const t = tam || 24;
  const trazos = {
    gastos: <><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6.5 9.5v.01M17.5 14.5v.01" /></>,
    cultivos: <><path d="M12 21v-9" /><path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6z" /><path d="M12 16c0-3-2-5-6-5 0 3 2 5 6 5z" /></>,
    resumen: <path d="M4 20V11M10 20V4M16 20v-7M21 20H3" />,
    cosecha: <><path d="M3 10h18l-2 10H5z" /><path d="M8 10l3-6M16 10l-3-6" /></>,
    mas: <><circle cx="5" cy="12" r="1.6" fill="currentColor" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /><circle cx="19" cy="12" r="1.6" fill="currentColor" /></>,
    mas_: <path d="M12 5v14M5 12h14" />,
    foto: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="M21 16l-5-5-9 9" /></>,
    mo: <><path d="M5 20L14 8" /><path d="M12 6c2-2 6-2 8 0-3 0-5 1-6 3z" /></>,
    fe: <><path d="M7 8h10l1 12H6z" /><path d="M9 8l1-4h4l1 4" /><path d="M10 13h4" /></>,
    fu: <path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" />,
    se: <><path d="M12 21c-4-3-5-8-1-14 5 4 6 10 1 14z" /><path d="M12 21V11" /></>,
    tr: <><rect x="2" y="6" width="12" height="10" /><path d="M14 9.5h4l3 3.5v3h-7z" /><circle cx="7" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></>,
    inicio: <><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10" /><path d="M10 20v-6h4v6" /></>,
    ot: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.3" /></>
  };
  return (
    <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {trazos[n]}
    </svg>
  );
}

// =====================================================================
// 8. PANTALLAS
// =====================================================================
function chipSiembra(estado, siembraId) {
  const s = estado.siembras.find((x) => x.id === siembraId);
  return s ? nombreCultivo(estado, s.cultivoId) + " · " + fmtMes(s.fecha.slice(0, 7)) : "Siembra borrada";
}
function claseSigno(n) { return n < 0 ? "neg" : "pos"; }

// ---------- Decoración de finca (todo en SVG y CSS, funciona sin internet) ----------
const COLOR_CULTIVO = { ah: "#D9822B", ma: "#E2B93B", gen: "#2F6B3A" };
function tipoCultivo(nombre) {
  const n = norm(nombre);
  return n.indexOf("ahuyama") >= 0 ? "ah" : (n.indexOf("maiz") >= 0 ? "ma" : "gen");
}
function iconoCat(cat) {
  const n = norm(cat);
  if (n.indexOf("mano") >= 0) return "mo";
  if (n.indexOf("fertil") >= 0 || n.indexOf("abono") >= 0) return "fe";
  if (n.indexOf("fumig") >= 0) return "fu";
  if (n.indexOf("semill") >= 0) return "se";
  if (n.indexOf("transp") >= 0) return "tr";
  return "ot";
}

function Cabecera({ peq, titulo, lema }) {
  return (
    <header className="cab">
      <svg className="cab-paisaje" aria-hidden="true"><use href="#paisaje" /></svg>
      <div className="cab-txt">
        <div className="cab-peq">{peq}</div>
        <h1 className="cab-titulo">{titulo}</h1>
        <div className="cab-lema">{lema}</div>
      </div>
    </header>
  );
}

function Simbolos() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <defs>
        <symbol id="hoja" viewBox="0 0 24 24"><path d="M5 20C5 11 10 5 20 4c0 10-5 16-13 16" fill="currentColor" /><path d="M5 20c3-5 6-8 10-11" stroke="#fff" strokeWidth="1.2" fill="none" /></symbol>
        <symbol id="paisaje" viewBox="0 0 390 178" preserveAspectRatio="xMidYMax slice">
          <circle cx="318" cy="62" r="46" fill="#F6D77A" opacity=".16" />
          <circle cx="318" cy="62" r="26" fill="#F6D77A" opacity=".95" />
          <path d="M0 128 C70 96 140 110 210 104 S330 86 390 100 V178 H0Z" fill="#4C8F52" />
          <path d="M0 146 C80 122 150 134 230 126 S340 118 390 128 V178 H0Z" fill="#62A55A" />
          <g stroke="#4E8F4B" strokeWidth="2" fill="none" opacity=".75">
            <path d="M-10 160 C90 140 200 150 400 138" /><path d="M-10 170 C100 152 220 160 400 148" /><path d="M-10 178 C110 162 230 170 400 158" />
          </g>
          <path d="M0 160 C90 146 180 158 270 150 S350 146 390 150 V178 H0Z" fill="#7DB65F" opacity=".9" />
          <g transform="translate(40 112)" fill="#2F6B3A"><path d="M0 60 V8" stroke="#2A5E34" strokeWidth="3" /><path d="M0 40 C-16 34 -22 22 -24 12 C-10 16 -2 26 0 40Z" /><path d="M0 32 C16 26 22 14 26 4 C10 8 2 18 0 32Z" /><ellipse cx="3" cy="14" rx="4" ry="10" fill="#E2B93B" /></g>
          <g transform="translate(66 120)" fill="#2F6B3A"><path d="M0 50 V8" stroke="#2A5E34" strokeWidth="3" /><path d="M0 34 C-14 30 -18 20 -20 10 C-8 14 -2 22 0 34Z" /><path d="M0 28 C14 22 18 12 22 4 C8 8 2 16 0 28Z" /></g>
          <g transform="translate(300 142)"><ellipse cx="0" cy="8" rx="19" ry="14" fill="#D9822B" /><ellipse cx="-8" cy="8" rx="8" ry="14" fill="#E8993F" /><ellipse cx="8" cy="8" rx="8" ry="14" fill="#C9721F" /><path d="M0 -6 q2-8 7-9" stroke="#2F6B3A" strokeWidth="3" fill="none" strokeLinecap="round" /></g>
          <g transform="translate(348 150) scale(.75)"><ellipse cx="0" cy="8" rx="19" ry="14" fill="#E8993F" /><ellipse cx="-8" cy="8" rx="8" ry="14" fill="#F1A94F" /><path d="M0 -6 q2-8 7-9" stroke="#2F6B3A" strokeWidth="3" fill="none" strokeLinecap="round" /></g>
        </symbol>
        <symbol id="campo-ah" viewBox="0 0 358 112" preserveAspectRatio="xMidYMid slice">
          <rect width="358" height="112" fill="#F8E7C6" />
          <circle cx="300" cy="28" r="16" fill="#F6C75A" />
          <path d="M0 60 C80 44 160 54 240 48 S330 42 358 46 V112 H0Z" fill="#B9D28A" />
          <path d="M0 80 C90 66 170 76 260 70 S330 66 358 70 V112 H0Z" fill="#8DBB6A" />
          <g stroke="#6FA255" strokeWidth="2" fill="none" opacity=".8"><path d="M0 92 C100 80 220 90 358 82" /><path d="M0 104 C110 94 230 102 358 96" /></g>
          <g><ellipse cx="60" cy="86" rx="24" ry="17" fill="#D9822B" /><ellipse cx="50" cy="86" rx="9" ry="17" fill="#E8993F" /><ellipse cx="70" cy="86" rx="9" ry="17" fill="#C9721F" /><path d="M60 69 q3-9 9-10" stroke="#2F6B3A" strokeWidth="3.5" fill="none" strokeLinecap="round" /></g>
          <g><ellipse cx="128" cy="94" rx="18" ry="13" fill="#E8993F" /><ellipse cx="121" cy="94" rx="7" ry="13" fill="#F1A94F" /><path d="M128 81 q2-7 7-8" stroke="#2F6B3A" strokeWidth="3" fill="none" strokeLinecap="round" /></g>
          <g fill="#3F8148"><path d="M180 96 q14-22 34-18 q-8 18-34 18z" /><path d="M196 100 q10-14 28-10 q-6 12-28 10z" fill="#2F6B3A" /><path d="M40 70 q-14-16-32-10 q8 14 32 10z" /></g>
        </symbol>
        <symbol id="campo-ma" viewBox="0 0 358 112" preserveAspectRatio="xMidYMid slice">
          <rect width="358" height="112" fill="#F5EBC4" />
          <circle cx="48" cy="28" r="16" fill="#F6C75A" />
          <path d="M0 62 C80 46 160 56 240 50 S330 44 358 48 V112 H0Z" fill="#C3D68A" />
          <path d="M0 84 C90 70 170 80 260 74 S330 70 358 74 V112 H0Z" fill="#8DBB6A" />
          <g fill="#2F6B3A">
            <g transform="translate(120 28)"><path d="M0 84 V6" stroke="#2A5E34" strokeWidth="4" /><path d="M0 58 C-22 52 -30 36 -32 22 C-14 26 -2 40 0 58Z" /><path d="M0 46 C22 38 30 22 36 8 C16 14 2 30 0 46Z" /><ellipse cx="4" cy="26" rx="6" ry="15" fill="#E2B93B" /></g>
            <g transform="translate(180 40)"><path d="M0 72 V6" stroke="#2A5E34" strokeWidth="4" /><path d="M0 50 C-20 44 -26 30 -28 18 C-12 22 -2 34 0 50Z" /><path d="M0 40 C20 32 26 18 32 6 C14 12 2 26 0 40Z" /><ellipse cx="3" cy="22" rx="5.5" ry="13" fill="#E2B93B" /></g>
            <g transform="translate(240 34)"><path d="M0 78 V6" stroke="#2A5E34" strokeWidth="4" /><path d="M0 54 C-22 48 -30 32 -32 18 C-14 22 -2 36 0 54Z" /><path d="M0 42 C22 34 30 18 36 4 C16 10 2 26 0 42Z" /><ellipse cx="4" cy="24" rx="6" ry="14" fill="#E2B93B" /></g>
            <g transform="translate(300 48)"><path d="M0 64 V6" stroke="#2A5E34" strokeWidth="4" /><path d="M0 44 C-18 38 -24 26 -26 14 C-10 18 -2 28 0 44Z" /><path d="M0 34 C18 28 24 14 28 4 C12 8 2 20 0 34Z" /></g>
          </g>
          <g stroke="#6FA255" strokeWidth="2" fill="none" opacity=".8"><path d="M0 96 C100 86 220 94 358 86" /><path d="M0 106 C110 98 230 104 358 100" /></g>
        </symbol>
        <symbol id="campo-gen" viewBox="0 0 358 112" preserveAspectRatio="xMidYMid slice">
          <rect width="358" height="112" fill="#E4EEE5" />
          <circle cx="300" cy="28" r="16" fill="#F6D77A" />
          <path d="M0 62 C80 46 160 56 240 50 S330 44 358 48 V112 H0Z" fill="#B9D6B4" />
          <path d="M0 84 C90 70 170 80 260 74 S330 70 358 74 V112 H0Z" fill="#8DBB6A" />
          <g stroke="#6FA255" strokeWidth="2" fill="none" opacity=".8"><path d="M0 96 C100 86 220 94 358 86" /><path d="M0 106 C110 98 230 104 358 100" /></g>
          <g fill="#3F8148"><path d="M170 92 q10-26 30-24 q-4 20-30 24z" /><path d="M190 96 q-4-22-26-24 q-2 16 26 24z" fill="#2F6B3A" /></g>
        </symbol>
      </defs>
    </svg>
  );
}

function Vacio({ titulo, texto, boton, onClick, icono }) {
  return (
    <div className="vacio">
      <div className="vacio-icono"><Icono n={icono || "cultivos"} tam={44} /></div>
      <h3>{titulo}</h3>
      <p>{texto}</p>
      {boton ? <button className="boton boton-primario" onClick={onClick}>{boton}</button> : null}
    </div>
  );
}

// ---------- Inicio (vistazo rápido) ----------
function PantallaInicio({ estado, abrir, irA }) {
  const g = useMemo(() => resumenGeneral(estado), [estado]);
  const ultimos = useMemo(() => filtrarGastos(estado, { texto: "" }).slice(0, 3), [estado]);
  const fechaHoy = new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
  const cab = <Cabecera peq={fechaHoy} titulo="Inicio" lema="Así va la finca hoy." />;
  if (estado.gastos.length + estado.cosechas.length === 0) {
    return (
      <>
        {cab}
        <Vacio icono="inicio" titulo="Aún no hay movimientos"
          texto={estado.siembras.length === 0
            ? "Crea tu primer cultivo y su siembra. Después aquí verás cómo va la finca."
            : "Anota tu primer gasto o cosecha y aquí verás cómo va la finca."}
          boton={estado.siembras.length === 0 ? "Crear cultivo" : "Anotar un gasto"}
          onClick={() => abrir({ tipo: estado.siembras.length === 0 ? "cultivo" : "gasto" })} />
      </>
    );
  }
  const aviso = g.utilidad > 0 ? "▲ Vas ganando" : (g.utilidad < 0 ? "▼ Vas perdiendo" : "Vas parejo");
  const ayer = sumarDias(hoyISO(), -1);
  return (
    <>
      {cab}
      <div className="tarjeta util">
        <svg className="util-marca" viewBox="0 0 120 90" aria-hidden="true"><g fill="#fff"><path d="M60 88 V30" stroke="#fff" strokeWidth="4" /><path d="M60 62 C36 56 28 40 26 24 C46 28 58 44 60 62Z" /><path d="M60 50 C84 42 92 26 98 10 C76 16 62 32 60 50Z" /><ellipse cx="64" cy="26" rx="7" ry="17" /></g></svg>
        <div className="sub">Utilidad hasta hoy</div>
        <div className={"cifra-grande " + claseSigno(g.utilidad)}>{cop(g.utilidad)}</div>
        <div className="estado2">{aviso}</div>
      </div>
      <div className="grid2">
        <div className="ficha f-gas"><div className="sub">Gastado</div><div className="cifra-ficha">{cop(g.deCultivos)}</div></div>
        <div className="ficha f-ing"><div className="sub">Ingresos</div><div className="cifra-ficha">{cop(g.ingresos)}</div></div>
      </div>
      <div className="renglon sec-inicio">
        <h2 className="seccion" style={{ margin: 0 }}>Últimos gastos</h2>
        <button className="boton boton-texto" onClick={() => irA("gastos")}>Ver todos ›</button>
      </div>
      {ultimos.length === 0 ? <div className="vacio"><p>Aún no hay gastos anotados.</p></div> : ultimos.map((x) => (
        <button key={x.id} className="fila" onClick={() => abrir({ tipo: "detalle", clase: "gasto", id: x.id })}>
          <div className={"ico i-" + iconoCat(x.categoria)}><Icono n={iconoCat(x.categoria)} tam={23} /></div>
          <div className="fila-izq">
            <div className="fila-titulo">{x.categoria}</div>
            <div className="fila-sub">{destinoGasto(estado, x)} · {x.fecha === hoyISO() ? "hoy" : (x.fecha === ayer ? "ayer" : fmtFecha(x.fecha))}</div>
          </div>
          <div className="fila-der">{cop(x.valor)}</div>
        </button>
      ))}
    </>
  );
}

// ---------- Gastos ----------
function PantallaGastos({ estado, abrir }) {
  const [texto, setTexto] = useState("");
  const [verFiltros, setVerFiltros] = useState(false);
  const [f, setF] = useState({ siembraId: "", categoria: "", desde: "", hasta: "" });
  const [limite, setLimite] = useState(60);
  const lista = useMemo(() => filtrarGastos(estado, Object.assign({ texto: texto }, f)), [estado, texto, f]);
  const total = sumar(lista, "valor");
  const nFiltros = (f.siembraId ? 1 : 0) + (f.categoria ? 1 : 0) + (f.desde ? 1 : 0) + (f.hasta ? 1 : 0);
  const hayFiltro = nFiltros > 0 || texto.trim() !== "";
  const poner = (k, v) => { setF((p) => Object.assign({}, p, { [k]: v })); setLimite(60); };

  if (estado.gastos.length === 0) {
    return (
      <>
        <Cabecera peq="Mi finca" titulo="Gastos" lema="Cada peso de la siembra, anotado." />
        <Vacio icono="gastos" titulo="Aún no hay gastos"
          texto={estado.siembras.length === 0
            ? "Para anotar gastos, primero crea un cultivo y su siembra."
            : "Anota lo que te avise el encargado: mano de obra, abono, fumigación…"}
          boton={estado.siembras.length === 0 ? "Crear cultivo" : "Registrar gasto"}
          onClick={() => abrir({ tipo: estado.siembras.length === 0 ? "cultivo" : "gasto" })} />
      </>
    );
  }
  return (
    <>
      <Cabecera peq="Mi finca" titulo="Gastos" lema="Cada peso de la siembra, anotado." />
      <div className="tarjeta total-g">
        <div className="sub">{hayFiltro ? "Total con los filtros" : "Total gastado"}</div>
        <div className="cifra-grande">{cop(total)}</div>
        <div className="sub">{plural(lista.length, "gasto", "gastos")}</div>
      </div>
      <div className="herramientas">
        <input className="entrada" type="search" placeholder="Buscar gasto…" value={texto}
          onChange={(e) => { setTexto(e.target.value); setLimite(60); }} aria-label="Buscar gasto" />
        <button className={"boton " + (nFiltros ? "boton-primario" : "boton-sec")} onClick={() => setVerFiltros(!verFiltros)}>
          Filtros{nFiltros ? " (" + nFiltros + ")" : ""}
        </button>
      </div>
      {verFiltros ? (
        <div className="tarjeta filtros">
          <Campo etiqueta="Siembra">
            <select className="entrada" value={f.siembraId} onChange={(e) => poner("siembraId", e.target.value)}>
              <option value="">Todas las siembras</option>
              <option value={COMP}>Compartidos</option>
              <option value={FINCA}>Inversión de la finca</option>
              {siembrasOrdenadas(estado).map((s) => <option key={s.id} value={s.id}>{textoOpcionSiembra(estado, s)}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Categoría">
            <select className="entrada" value={f.categoria} onChange={(e) => poner("categoria", e.target.value)}>
              <option value="">Todas las categorías</option>
              {estado.categorias.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Campo>
          <div className="filtros-fechas">
            <Campo etiqueta="Desde"><input type="date" className="entrada" value={f.desde} onChange={(e) => poner("desde", e.target.value)} /></Campo>
            <Campo etiqueta="Hasta"><input type="date" className="entrada" value={f.hasta} onChange={(e) => poner("hasta", e.target.value)} /></Campo>
          </div>
          {nFiltros ? <button className="boton boton-sec boton-bloque" onClick={() => { setF({ siembraId: "", categoria: "", desde: "", hasta: "" }); setLimite(60); }}>Quitar filtros</button> : null}
        </div>
      ) : null}
      {lista.length === 0 ? (
        <div className="vacio"><p>No hay gastos con esa búsqueda o esos filtros.</p></div>
      ) : lista.slice(0, limite).map((g, i, arr) => (
        <React.Fragment key={g.id}>
          {i === 0 || arr[i - 1].fecha !== g.fecha ? <div className="dia">{g.fecha === hoyISO() ? "Hoy · " : ""}{fmtFecha(g.fecha)}</div> : null}
          <button className="fila" onClick={() => abrir({ tipo: "detalle", clase: "gasto", id: g.id })}>
            <div className={"ico i-" + iconoCat(g.categoria)}><Icono n={iconoCat(g.categoria)} tam={23} /></div>
            <div className="fila-izq">
              <div className="fila-titulo">{g.categoria}</div>
              {g.nota ? <div className="fila-sub">{g.nota}</div> : null}
              <div className="fila-sub">{destinoGasto(estado, g)}</div>
            </div>
            <div className="fila-der">{cop(g.valor)}{g.foto ? <span className="sub"><Icono n="foto" tam={16} /></span> : null}</div>
          </button>
        </React.Fragment>
      ))}
      {lista.length > limite ? <button className="boton boton-sec boton-bloque" onClick={() => setLimite(limite + 60)}>Ver más gastos</button> : null}
    </>
  );
}

// ---------- Cultivos y siembras ----------
function PantallaCultivos({ estado, abrir }) {
  const filas = useMemo(() => resumenPorSiembra(estado), [estado]);
  if (estado.cultivos.length === 0) {
    return (
      <>
        <Cabecera peq="Lo que está sembrado" titulo="Cultivos" lema="Ahuyama y maíz, lote por lote." />
        <Vacio titulo="Aún no hay cultivos" texto="Crea tu primer cultivo, por ejemplo Ahuyama o Maíz. Después le agregas cada siembra."
          boton="Crear cultivo" onClick={() => abrir({ tipo: "cultivo" })} />
      </>
    );
  }
  return (
    <>
      <Cabecera peq="Lo que está sembrado" titulo="Cultivos" lema="Ahuyama y maíz, lote por lote." />
      <p className="subtitulo">Cada cultivo puede tener varias siembras al año.</p>
      <div className="herramientas">
        <button className="boton boton-sec boton-crece" onClick={() => abrir({ tipo: "cultivo" })}>Nuevo cultivo</button>
      </div>
      {estado.cultivos.map((c) => {
        const mias = filas.filter((x) => x.siembra.cultivoId === c.id);
        const ha = sumar(mias, "hectareas");
        return (
          <div className="tarjeta cul" key={c.id}>
            <div className="cul-arte"><svg aria-hidden="true"><use href={"#campo-" + tipoCultivo(c.nombre)} /></svg></div>
            <div className="cul-info">
            <button className="fila" style={{ border: 0, padding: 0, minHeight: 0, background: "transparent", marginBottom: 8 }}
              onClick={() => abrir({ tipo: "detalle", clase: "cultivo", id: c.id })}>
              <div className="fila-izq">
                <div className="fila-titulo" style={{ fontSize: 20 }}>{c.nombre}</div>
                <div className="fila-sub">{mias.length === 0 ? "Sin siembras todavía" : plural(mias.length, "siembra", "siembras") + " · " + fmtNum(ha) + " ha en total"}</div>
              </div>
              <span className="insignia">Editar nombre</span>
            </button>
            {mias.map((x) => (
              <button key={x.siembra.id} className="fila" onClick={() => abrir({ tipo: "detalle", clase: "siembra", id: x.siembra.id })}>
                <div className="fila-izq">
                  <div className="fila-titulo">Siembra del {fmtFecha(x.siembra.fecha)}</div>
                  <div className="fila-sub">{fmtNum(x.hectareas)} ha · gastos {cop(x.gastos)}</div>
                  <span className={"insignia" + (x.siembra.estado === "cerrada" ? " insignia-gris" : "")}>{x.siembra.estado === "cerrada" ? "Cerrada" : "Activa"}</span>
                </div>
                <div className="fila-der"><span className={claseSigno(x.utilidad)}>{cop(x.utilidad)}</span><span className="sub" style={{ fontWeight: 400 }}>utilidad</span></div>
              </button>
            ))}
            <button className="boton boton-sec boton-bloque" onClick={() => abrir({ tipo: "siembra" })}>Agregar siembra</button>
            </div>
          </div>
        );
      })}
    </>
  );
}

// ---------- Resumen ----------
function PantallaResumen({ estado, abrir }) {
  const g = useMemo(() => resumenGeneral(estado), [estado]);
  const porCultivo = useMemo(() => resumenPorCultivo(estado).filter((x) => x.siembras > 0), [estado]);
  const cats = useMemo(() => gastosPorCategoria(estado), [estado]);
  const meses = useMemo(() => resumenPorMes(estado).slice().reverse().slice(0, 12), [estado]);
  if (estado.gastos.length + estado.cosechas.length === 0) {
    return (
      <>
        <Cabecera peq="Cómo va la cosecha" titulo="Resumen" lema="Lo que entró y lo que salió." />
        <Vacio icono="resumen" titulo="Aún no hay números" texto="Cuando registres gastos y cosechas, aquí verás cuánto va gastado y cuánta utilidad queda."
          boton={estado.siembras.length === 0 ? "Crear cultivo" : "Registrar gasto"}
          onClick={() => abrir({ tipo: estado.siembras.length === 0 ? "cultivo" : "gasto" })} />
      </>
    );
  }
  const maxC = Math.max.apply(null, porCultivo.map((x) => x.gastos).concat([1]));
  const maxK = Math.max.apply(null, cats.map((x) => x.total).concat([1]));
  const maxM = Math.max.apply(null, meses.map((x) => Math.max(x.gastos, x.ingresos)).concat([1]));
  return (
    <>
      <Cabecera peq="Cómo va la cosecha" titulo="Resumen" lema="Lo que entró y lo que salió." />
      <div className="tarjeta util">
        <svg className="util-marca" viewBox="0 0 120 90" aria-hidden="true"><g fill="#fff"><path d="M60 88 V30" stroke="#fff" strokeWidth="4" /><path d="M60 62 C36 56 28 40 26 24 C46 28 58 44 60 62Z" /><path d="M60 50 C84 42 92 26 98 10 C76 16 62 32 60 50Z" /><ellipse cx="64" cy="26" rx="7" ry="17" /></g></svg>
        <div className="sub">Utilidad de los cultivos</div>
        <div className={"cifra-grande " + claseSigno(g.utilidad)}>{cop(g.utilidad)}</div>
        <div className="renglon" style={{ marginTop: 10 }}>
          <span className="sub">Gastos de cultivos</span><span className="cifra">{cop(g.deCultivos)}</span>
        </div>
        <div className="renglon">
          <span className="sub">Ingresos por cosecha</span><span className="cifra">{cop(g.ingresos)}</span>
        </div>
      </div>
      <div className="tarjeta">
        <svg className="hoja-deco" aria-hidden="true"><use href="#hoja" /></svg>
        <div className="renglon"><span className="sub">Inversión de la finca</span><span className="cifra">{cop(g.inversion)}</span></div>
        <div className="renglon"><span className="sub">Saldo total (entró menos salió)</span><span className={"cifra " + claseSigno(g.saldo)}>{cop(g.saldo)}</span></div>
      </div>

      <h2 className="seccion">Gastado por cultivo</h2>
      <div className="tarjeta">
        {porCultivo.length === 0 ? <div className="sub">Aún no hay siembras.</div> : porCultivo.map((x) => (
          <div className="bloque-barra" key={x.cultivo.id}>
            <div className="renglon"><b><span className="punto-c" style={{ background: COLOR_CULTIVO[tipoCultivo(x.cultivo.nombre)] }} />{x.cultivo.nombre}</b><span className="cifra">{cop(x.gastos)}</span></div>
            <div className="barra"><i style={{ width: Math.max(2, Math.round((x.gastos / maxC) * 100)) + "%", background: COLOR_CULTIVO[tipoCultivo(x.cultivo.nombre)] }} /></div>
          </div>
        ))}
      </div>

      <h2 className="seccion">Gastado por categoría</h2>
      <div className="tarjeta">
        {cats.length === 0 ? <div className="sub">Aún no hay gastos.</div> : cats.map((x) => (
          <div className="bloque-barra" key={x.categoria}>
            <div className="renglon"><span>{x.categoria}</span><span className="cifra">{cop(x.total)}</span></div>
            <div className="barra"><i style={{ width: Math.max(2, Math.round((x.total / maxK) * 100)) + "%" }} /></div>
          </div>
        ))}
      </div>

      <h2 className="seccion">Por mes</h2>
      <div className="tarjeta">
        {meses.map((x) => (
          <div className="bloque-barra" key={x.mes}>
            <div className="renglon"><b>{x.etiqueta}</b><span className={"cifra " + claseSigno(x.saldo)}>{cop(x.saldo)}</span></div>
            <div className="barra barra-rojo"><i style={{ width: Math.max(x.gastos ? 2 : 0, Math.round((x.gastos / maxM) * 100)) + "%" }} /></div>
            <div className="sub">Gastado {cop(x.gastos)}{x.ingresos ? " · Ingresos " + cop(x.ingresos) : ""}</div>
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- Cosecha e ingresos ----------
function PantallaCosecha({ estado, abrir }) {
  const [texto, setTexto] = useState("");
  const [limite, setLimite] = useState(60);
  const lista = useMemo(() => filtrarCosechas(estado, { texto: texto }), [estado, texto]);
  const porCultivo = useMemo(() => resumenPorCultivo(estado).filter((x) => x.siembras > 0), [estado]);
  if (estado.cosechas.length === 0) {
    return (
      <>
        <Cabecera peq="Lo que dio la tierra" titulo="Cosecha" lema="Cuánto se cosechó y a cómo se vendió." />
        <Vacio icono="cosecha" titulo="Aún no hay cosechas"
          texto={estado.siembras.length === 0 ? "Primero crea un cultivo y su siembra." : "Anota cuánto se cosechó y a qué precio se vendió. La utilidad se calcula sola."}
          boton={estado.siembras.length === 0 ? "Crear cultivo" : "Registrar cosecha"}
          onClick={() => abrir({ tipo: estado.siembras.length === 0 ? "cultivo" : "cosecha" })} />
      </>
    );
  }
  return (
    <>
      <Cabecera peq="Lo que dio la tierra" titulo="Cosecha" lema="Cuánto se cosechó y a cómo se vendió." />
      {porCultivo.map((x) => (
        <div className="tarjeta" key={x.cultivo.id}>
          <div className="renglon"><b style={{ fontSize: 18 }}><span className="punto-c" style={{ background: COLOR_CULTIVO[tipoCultivo(x.cultivo.nombre)] }} />{x.cultivo.nombre}</b><span className="sub">{fmtNum(x.hectareas)} ha</span></div>
          <div className={"cifra-grande " + claseSigno(x.utilidad)} style={{ fontSize: 28, marginTop: 4 }}>{cop(x.utilidad)}</div>
          <div className="sub">utilidad · {cop(x.utilidadHa)} por hectárea</div>
          <div className="renglon" style={{ marginTop: 8 }}><span className="sub">Ingresos</span><span className="cifra">{cop(x.ingresos)}</span></div>
          <div className="renglon"><span className="sub">Gastos</span><span className="cifra">{cop(x.gastos)}</span></div>
        </div>
      ))}
      <h2 className="seccion">Cosechas registradas</h2>
      <div className="herramientas">
        <input className="entrada" type="search" placeholder="Buscar cosecha…" value={texto}
          onChange={(e) => { setTexto(e.target.value); setLimite(60); }} aria-label="Buscar cosecha" />
      </div>
      {lista.length === 0 ? <div className="vacio"><p>No hay cosechas con esa búsqueda.</p></div> : lista.slice(0, limite).map((h) => (
        <button key={h.id} className="fila" onClick={() => abrir({ tipo: "detalle", clase: "cosecha", id: h.id })}>
          <div className="fila-izq">
            <div className="fila-titulo">{fmtNum(h.cantidad)} {h.unidad}</div>
            <div className="fila-sub">× {cop(h.precio)} · {fmtFecha(h.fecha)}</div>
            <div className="fila-sub">{chipSiembra(estado, h.siembraId)}</div>
          </div>
          <div className="fila-der">{cop(h.total)}</div>
        </button>
      ))}
      {lista.length > limite ? <button className="boton boton-sec boton-bloque" onClick={() => setLimite(limite + 60)}>Ver más cosechas</button> : null}
    </>
  );
}

// ---------- Más ----------
function PantallaMas({ estado, acciones, abrir }) {
  const dias = diasSinRespaldo(estado);
  const uso = usoAlmacenamiento(estado);
  const ultimo = estado.config.ultimoRespaldo;
  const textoUltimo = ultimo
    ? "Último respaldo: " + fmtFecha(isoLocal(new Date(ultimo))) + (dias === 0 ? " (hoy)" : " (hace " + plural(dias, "día", "días") + ")")
    : "Aún no has hecho un respaldo.";
  return (
    <>
      <Cabecera peq="Tu finca" titulo="Más" lema="Respaldo y ajustes." />
      <div className="tarjeta">
        <svg className="hoja-deco" aria-hidden="true"><use href="#hoja" /></svg>
        <div style={{ fontSize: 20, fontWeight: 800, fontFamily: "var(--serif)" }}>Control de Cultivos</div>
        <div className="sub">Ahuyama y maíz · versión {APP_VERSION}</div>
      </div>

      <h2 className="seccion">Respaldo</h2>
      <div className="tarjeta">
        <p style={{ margin: "0 0 4px" }}>{textoUltimo}</p>
        <p className="sub" style={{ margin: "0 0 14px" }}>Tus datos viven solo en este celular. Guarda el respaldo en tu WhatsApp o en un Drive privado, una vez por semana.</p>
        <button className="boton boton-primario boton-bloque" style={{ marginBottom: 10 }} onClick={() => acciones.exportarRespaldo()}>Exportar respaldo</button>
        <button className="boton boton-sec boton-bloque" onClick={() => abrir({ tipo: "importar" })}>Importar respaldo</button>
      </div>

      <h2 className="seccion">Categorías de gastos</h2>
      <div className="tarjeta">
        <button className="boton boton-sec boton-bloque" onClick={() => abrir({ tipo: "categorias" })}>Editar categorías</button>
      </div>

      <h2 className="seccion">Espacio en el celular</h2>
      <div className="tarjeta">
        <div className="renglon"><span>Usado por la app</span><span className="cifra">{uso.porcentaje}%</span></div>
        <div className={"barra" + (uso.porcentaje >= 80 ? " barra-rojo" : "")}><i style={{ width: Math.max(2, uso.porcentaje) + "%" }} /></div>
        <p className="sub" style={{ margin: "8px 0 0" }}>Las fotos de recibos son lo que más espacio ocupa.</p>
      </div>

      <h2 className="seccion">Privacidad</h2>
      <div className="tarjeta">
        <p style={{ margin: 0 }}>Todo se guarda solo en este celular. No hay cuentas ni nube. Sin PIN: tus datos quedan protegidos por el bloqueo del celular.</p>
      </div>

      <h2 className="seccion">Modo demo</h2>
      <div className="tarjeta">
        <p style={{ margin: "0 0 8px" }}>{ES_DEMO ? "Estás viendo datos de ejemplo." : "Prueba la app con datos inventados, sin tocar los tuyos."}</p>
        <a className="enlace" href={ES_DEMO ? "./" : "./?demo=1"}>{ES_DEMO ? "Volver a mis datos" : "Abrir con datos de ejemplo"}</a>
      </div>

      <div className="zona-peligro">
        <button className="boton boton-borde-rojo boton-bloque" onClick={() => abrir({ tipo: "borrar-datos" })}>
          {ES_DEMO ? "Restablecer ejemplo" : "Borrar mis datos"}
        </button>
      </div>
    </>
  );
}

// ---------- Detalle de un registro (toque en una tarjeta) ----------
function Filas({ filas }) {
  return <div>{filas.filter((x) => x[1] !== "" && x[1] != null).map((x) => (
    <div className="detalle-fila" key={x[0]}><span>{x[0]}</span><span>{x[1]}</span></div>
  ))}</div>;
}

function Detalle({ modal, estado, acciones, abrir, cerrar }) {
  const { clase, id } = modal;
  const pie = (editar, borrar) => (
    <>
      <button className="boton boton-sec boton-crece" onClick={editar}>Editar</button>
      <button className="boton boton-peligro boton-crece" onClick={borrar}>Borrar</button>
    </>
  );
  if (clase === "gasto") {
    const g = estado.gastos.find((x) => x.id === id); if (!g) return null;
    return (
      <Hoja titulo="Gasto" onCerrar={cerrar}
        pie={pie(() => abrir({ tipo: "gasto", editando: g }), () => pedirBorrado(abrir, estado, acciones, "gasto", id))}>
        <div className="cifra-grande" style={{ marginBottom: 8 }}>{cop(g.valor)}</div>
        <Filas filas={[["Categoría", g.categoria], ["Fecha", fmtFecha(g.fecha)], ["Para", destinoGasto(estado, g)], ["Nota", g.nota]].concat(g.siembraId === COMP
          ? g.reparto.map((sid) => [chipSiembra(estado, sid), cop(parteDe(estado, g, sid))]) : [])} />
        {g.foto ? <div style={{ marginTop: 12 }}><img className="foto-mini" style={{ width: 120, height: 120 }} src={g.foto} alt="Foto del recibo" onClick={() => abrir({ tipo: "foto", foto: g.foto })} /></div> : null}
      </Hoja>
    );
  }
  if (clase === "cosecha") {
    const h = estado.cosechas.find((x) => x.id === id); if (!h) return null;
    return (
      <Hoja titulo="Cosecha" onCerrar={cerrar}
        pie={pie(() => abrir({ tipo: "cosecha", editando: h }), () => pedirBorrado(abrir, estado, acciones, "cosecha", id))}>
        <div className="cifra-grande" style={{ marginBottom: 8 }}>{cop(h.total)}</div>
        <Filas filas={[["Cantidad", fmtNum(h.cantidad) + " " + h.unidad], ["Precio", cop(h.precio)], ["Fecha", fmtFecha(h.fecha)], ["Siembra", chipSiembra(estado, h.siembraId)], ["Nota", h.nota]]} />
      </Hoja>
    );
  }
  if (clase === "siembra") {
    const x = resumenPorSiembra(estado).find((r) => r.siembra.id === id); if (!x) return null;
    const cerrada = x.siembra.estado === "cerrada";
    const rel = contarRelacionados(estado, id);
    return (
      <Hoja titulo={"Siembra de " + nombreCultivo(estado, x.siembra.cultivoId)} onCerrar={cerrar}
        pie={pie(() => abrir({ tipo: "siembra", editando: x.siembra }), () => pedirBorrado(abrir, estado, acciones, "siembra", id))}>
        <Filas filas={[
          ["Sembrada", fmtFecha(x.siembra.fecha)], ["Hectáreas", fmtNum(x.hectareas)], ["Estado", cerrada ? "Cerrada" : "Activa"],
          ["Gastos", cop(x.gastos) + " (" + plural(rel.gastos, "registro", "registros") + ")"],
          ["Ingresos", cop(x.ingresos) + " (" + plural(rel.cosechas, "cosecha", "cosechas") + ")"],
          ["Utilidad", cop(x.utilidad)], ["Utilidad por hectárea", cop(x.utilidadHa)], ["Nota", x.siembra.nota]
        ]} />
        <button className="boton boton-sec boton-bloque" style={{ marginTop: 14 }}
          onClick={() => { acciones.cambiarEstadoSiembra(id, cerrada ? "activa" : "cerrada"); }}>
          {cerrada ? "Reabrir siembra" : "Cerrar siembra (ya se cosechó todo)"}
        </button>
      </Hoja>
    );
  }
  if (clase === "cultivo") {
    const c = estado.cultivos.find((x) => x.id === id); if (!c) return null;
    return (
      <Hoja titulo={c.nombre} onCerrar={cerrar}
        pie={pie(() => abrir({ tipo: "cultivo", editando: c }), () => pedirBorrado(abrir, estado, acciones, "cultivo", id))}>
        <Filas filas={[["Siembras", String(contarSiembras(estado, id))]]} />
        <p className="sub">Para borrar un cultivo, primero borra sus siembras.</p>
      </Hoja>
    );
  }
  return null;
}

// =====================================================================
// 9. ARRANQUE
// =====================================================================
const PESTANAS = [
  { id: "inicio", nombre: "Inicio" },
  { id: "gastos", nombre: "Gastos" },
  { id: "cultivos", nombre: "Cultivos" },
  { id: "resumen", nombre: "Resumen" },
  { id: "cosecha", nombre: "Cosecha" },
  { id: "mas", nombre: "Más" }
];

function App() {
  const { estado, acciones, aviso, toast, ocultarToast } = useAlmacen();
  const [pestana, setPestana] = useState("inicio");
  const [modal, setModal] = useState(null);
  const historial = useRef(false);

  // El botón "atrás" del celular cierra la ventana abierta en vez de salir de la app.
  const abrir = (m) => {
    if (!historial.current) { try { window.history.pushState({ ventana: 1 }, ""); historial.current = true; } catch (e) {} }
    setModal(m);
  };
  const cerrar = () => {
    if (historial.current) { historial.current = false; try { window.history.back(); } catch (e) { setModal(null); } }
    else setModal(null);
  };
  useEffect(() => {
    const alAtras = () => { historial.current = false; setModal(null); };
    window.addEventListener("popstate", alAtras);
    return () => window.removeEventListener("popstate", alAtras);
  }, []);
  useEffect(() => { pedirPersistencia(); }, []);
  useEffect(() => { document.title = ES_DEMO ? "Cultivos (demo)" : "Control de Cultivos"; }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [pestana]);

  const dias = diasSinRespaldo(estado);
  const uso = usoAlmacenamiento(estado);
  const fab = { inicio: ["gasto", "Anotar un gasto"], gastos: ["gasto", "Gasto"], cultivos: ["siembra", "Siembra"], cosecha: ["cosecha", "Cosecha"] }[pestana];

  let pantalla = null;
  if (pestana === "inicio") pantalla = <PantallaInicio estado={estado} abrir={abrir} irA={setPestana} />;
  else if (pestana === "gastos") pantalla = <PantallaGastos estado={estado} abrir={abrir} />;
  else if (pestana === "cultivos") pantalla = <PantallaCultivos estado={estado} abrir={abrir} />;
  else if (pestana === "resumen") pantalla = <PantallaResumen estado={estado} abrir={abrir} />;
  else if (pestana === "cosecha") pantalla = <PantallaCosecha estado={estado} abrir={abrir} />;
  else pantalla = <PantallaMas estado={estado} acciones={acciones} abrir={abrir} />;

  return (
    <div className="app">
      <Simbolos />
      <main className="contenido">
        {ES_DEMO ? (
          <div className="banda banda-verde"><span>Modo demo: datos de ejemplo, no tocan los tuyos.</span><a href="./">Salir</a></div>
        ) : null}
        {aviso.corrupto ? (
          <div className="banda banda-rojo"><span>Los datos guardados estaban dañados. Se apartó una copia. Restaura tu último respaldo en Más.</span></div>
        ) : null}
        {aviso.sinAlmacenamiento ? (
          <div className="banda banda-rojo"><span>Este navegador no deja guardar datos. Sal de la navegación privada.</span></div>
        ) : null}
        {!ES_DEMO && !aviso.sinAlmacenamiento && estaVacio(estado) ? (
          <div className="banda banda-ambar">
            <span>¿Ya tenías datos? Restaura tu respaldo.</span>
            <button className="boton boton-primario" onClick={() => abrir({ tipo: "importar" })}>Importar respaldo</button>
          </div>
        ) : null}
        {!ES_DEMO && necesitaRespaldo(estado) ? (
          <div className="banda banda-ambar">
            <span>{estado.config.ultimoRespaldo ? "Hace " + plural(dias, "día", "días") + " no haces respaldo." : "Aún no has hecho un respaldo."}</span>
            <button className="boton boton-primario" onClick={() => acciones.exportarRespaldo()}>Exportar</button>
          </div>
        ) : null}
        {uso.porcentaje >= 80 ? (
          <div className="banda banda-rojo"><span>El espacio de la app va por el {uso.porcentaje}%. Exporta un respaldo y quita fotos viejas.</span></div>
        ) : null}
        {pantalla}
      </main>

      {fab ? (
        <button className={"fab" + (pestana === "inicio" ? " fab-ancho" : "")} onClick={() => abrir({ tipo: fab[0] })} aria-label={"Agregar " + fab[1].toLowerCase()}>
          <Icono n="mas_" tam={22} />{fab[1]}
        </button>
      ) : null}

      <nav className="nav" aria-label="Secciones">
        <div className="nav-in">
          {PESTANAS.map((p) => (
            <button key={p.id} onClick={() => setPestana(p.id)} aria-current={pestana === p.id ? "page" : undefined}>
              <span className="pi"><Icono n={p.id} /></span>
              <span>{p.nombre}</span>
            </button>
          ))}
        </div>
      </nav>

      {modal && modal.tipo === "detalle"
        ? <Detalle modal={modal} estado={estado} acciones={acciones} abrir={abrir} cerrar={cerrar} />
        : <Modales modal={modal} cerrar={cerrar} abrir={abrir} estado={estado} acciones={acciones} />}
      <Toast toast={toast} ocultar={ocultarToast} />
    </div>
  );
}

// Si algo se rompe al dibujar, se muestra un aviso claro (los datos siguen guardados).
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error: error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="falla-pantalla">
          <b>Algo salió mal al mostrar la pantalla.</b>
          <p>Cierra la app y ábrela otra vez. Tus datos siguen guardados en el celular.</p>
          <details><summary>Detalle para Claude</summary><pre style={{ whiteSpace: "pre-wrap" }}>{String(this.state.error && this.state.error.stack ? this.state.error.stack : this.state.error)}</pre></details>
        </div>
      );
    }
    return this.props.children;
  }
}

(function arrancar() {
  const estilo = document.createElement("style");
  estilo.id = "estilos-app";
  estilo.textContent = ESTILOS_C + ESTILOS_D;
  document.head.appendChild(estilo);
  ReactDOM.createRoot(document.getElementById("root")).render(<ErrorBoundary><App /></ErrorBoundary>);
})();

/* ===================== FIN DE LA PARTE D ===================== */
