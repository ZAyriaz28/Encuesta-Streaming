/**
 * admin.js
 * ------------------------------------------------------------------
 * Panel de administración. Responsabilidades:
 *   1) Autenticar al admin (Firebase Auth) — solo un usuario
 *      autenticado puede leer la colección "respuestas" (impuesto
 *      por firestore.rules, no por este archivo).
 *   2) Cargar todas las respuestas y mostrarlas en tabla.
 *   3) Graficar la distribución de cualquier pregunta.
 *   4) Exportar un Excel con dos hojas:
 *        - "Respuestas": una fila por persona, legible.
 *        - "Matriz_Binaria": codificación tipo SPSS — una columna
 *          por cada combinación Pregunta+Opción, con 1 si esa fue
 *          la opción marcada, 0 si no. Las preguntas numéricas
 *          (discreta/continua) van en una sola columna con su valor.
 * ------------------------------------------------------------------
 */

import { QUESTIONS, getQuestion } from "./questions.js";
import {
  db,
  auth,
  collection,
  getDocs,
  query,
  orderBy,
  RESPUESTAS_COLLECTION,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "./firebase-config.js";

const els = {
  loginScreen: document.getElementById("login-screen"),
  loginForm: document.getElementById("login-form"),
  loginError: document.getElementById("login-error"),
  dashboard: document.getElementById("dashboard-screen"),
  btnLogout: document.getElementById("btn-logout"),
  btnRefresh: document.getElementById("btn-refresh"),
  btnExport: document.getElementById("btn-export"),
  statGrid: document.getElementById("stat-grid"),
  questionSelect: document.getElementById("question-select"),
  tableContainer: document.getElementById("table-container"),
  chartCanvas: document.getElementById("stats-chart"),
  btnViewGeneral: document.getElementById("btn-view-general"),
  btnViewIndividual: document.getElementById("btn-view-individual"),
  viewGeneral: document.getElementById("view-general"),
  viewIndividual: document.getElementById("view-individual"),
  generalChartCanvas: document.getElementById("general-chart"),
  generalChartWrap: document.getElementById("general-chart-wrap"),
};

let responses = []; // [{ id, answers, createdAt, ruta }]
let chartInstance = null;
let generalChartInstance = null; // única instancia de Chart.js de la vista general
let currentView = "general"; // "general" | "individual" — controla qué contenedor está visible

// Preguntas analizables: excluye pantallas informativas (type "info"),
// que no guardan respuesta y no tienen `options` para graficar/exportar.
const ANALYZABLE_QUESTIONS = QUESTIONS.filter((q) => q.type !== "info");

// Paleta cualitativa para los segmentos del gráfico general (hasta 8
// "grupos" por pregunta). Evito el rojo (--danger) a propósito: en un
// gráfico puramente categórico, un rojo se lee como "alerta/error" y
// no representa nada malo aquí, solo es una categoría más.
const GENERAL_PALETTE = ["#8b5cf6", "#22d3ee", "#34d399", "#fbbf24", "#60a5fa", "#f472b6", "#fb923c", "#2dd4bf"];

// ---------------------------------------------------------------------
// Autenticación
// ---------------------------------------------------------------------
onAuthStateChanged(auth, (user) => {
  if (user) {
    els.loginScreen.classList.add("hidden");
    els.dashboard.classList.remove("hidden");
    loadResponses();
  } else {
    els.dashboard.classList.add("hidden");
    els.loginScreen.classList.remove("hidden");
  }
});

els.loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  els.loginError.textContent = "";
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    els.loginError.textContent = "Credenciales incorrectas o usuario no existe.";
    console.error(err);
  }
});

els.btnLogout.addEventListener("click", () => signOut(auth));
els.btnRefresh.addEventListener("click", loadResponses);

// ---------------------------------------------------------------------
// Carga de datos
// ---------------------------------------------------------------------
async function loadResponses() {
  els.tableContainer.innerHTML = '<p class="empty-state">Cargando respuestas...</p>';
  try {
    const q = query(collection(db, RESPUESTAS_COLLECTION), orderBy("createdAt", "asc"));
    const snap = await getDocs(q);
    responses = snap.docs.map((d, i) => ({
      id: d.id,
      n: i + 1,
      ...d.data(),
    }));
    renderStats();
    populateQuestionSelect();
    renderTable();
    // Redibuja SOLO la vista actualmente visible (general o individual)
    // con los datos recién cargados. Evita calcular/renderizar la vista
    // oculta innecesariamente en cada refresh.
    setView(currentView);
  } catch (err) {
    console.error("Error cargando respuestas:", err);
    els.tableContainer.innerHTML = `<p class="empty-state">Error al cargar los datos. Verifica tu conexión y las reglas de Firestore.</p>`;
  }
}

// ---------------------------------------------------------------------
// Estadísticas resumen
// ---------------------------------------------------------------------
function renderStats() {
  const total = responses.length;
  const rutaA = responses.filter((r) => r.ruta === "A_usuario_streaming").length;
  const rutaB = total - rutaA;
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);

  els.statGrid.innerHTML = "";
  const cards = [
    { label: "Respuestas totales", value: total },
    { label: "Usuarios de streaming", value: `${rutaA} (${pct(rutaA)}%)` },
    { label: "No usuarios", value: `${rutaB} (${pct(rutaB)}%)` },
  ];
  cards.forEach((c) => {
    const div = document.createElement("div");
    div.className = "stat-card";
    div.innerHTML = `<div class="stat-value">${c.value}</div><div class="stat-label">${c.label}</div>`;
    els.statGrid.appendChild(div);
  });
}

// ---------------------------------------------------------------------
// Tabla de respuestas
// ---------------------------------------------------------------------
function renderTable() {
  if (responses.length === 0) {
    els.tableContainer.innerHTML = '<p class="empty-state">Aún no hay respuestas registradas.</p>';
    return;
  }

  // Columnas: solo preguntas que aparecen en al menos una respuesta.
  const usedIds = ANALYZABLE_QUESTIONS.filter((q) => responses.some((r) => r.answers && q.id in r.answers)).map((q) => q.id);

  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  ["N°", "Fecha", "Ruta", ...usedIds].forEach((h) => {
    const th = document.createElement("th");
    th.textContent = h;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  responses.forEach((r) => {
    const tr = document.createElement("tr");
    const fecha = r.createdAt?.toDate ? r.createdAt.toDate().toLocaleString("es-NI") : "—";
    const rutaTag = r.ruta === "A_usuario_streaming"
      ? '<span class="tag tag-a">Usuario</span>'
      : '<span class="tag tag-b">No usuario</span>';

    const tdN = document.createElement("td");
    tdN.textContent = r.n;
    const tdFecha = document.createElement("td");
    tdFecha.textContent = fecha;
    const tdRuta = document.createElement("td");
    tdRuta.innerHTML = rutaTag;
    tr.append(tdN, tdFecha, tdRuta);

    usedIds.forEach((id) => {
      const td = document.createElement("td");
      const val = r.answers?.[id];
      td.textContent = Array.isArray(val) ? val.join("; ") : val ?? "—";
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  els.tableContainer.innerHTML = "";
  els.tableContainer.appendChild(table);
}

// ---------------------------------------------------------------------
// Selector de pregunta + gráfica
// ---------------------------------------------------------------------
function populateQuestionSelect() {
  els.questionSelect.innerHTML = "";
  ANALYZABLE_QUESTIONS.forEach((q) => {
    const opt = document.createElement("option");
    opt.value = q.id;
    opt.textContent = `${q.id} — ${q.text.slice(0, 50)}${q.text.length > 50 ? "…" : ""}`;
    els.questionSelect.appendChild(opt);
  });
}

/**
 * Calcula labels/data para graficar una pregunta a partir de
 * `responses`. Es la ÚNICA fuente de verdad para esta lógica: la
 * usan tanto renderChart() (vista individual) como
 * computeGeneralChartData() (vista general, vía renderGeneralChart()).
 * Si se duplicara, cualquier ajuste futuro (ej. un nuevo `type` de
 * pregunta) habría que replicarlo en dos lugares y eventualmente se
 * desincronizarían.
 */
function computeSeriesForQuestion(q) {
  let labels = [];
  let data = [];

  if (q.type === "discreta" || q.type === "continua") {
    // Histograma simple con bins automáticos.
    const values = responses.map((r) => r.answers?.[q.id]).filter((v) => typeof v === "number");
    const { binLabels, counts } = buildHistogram(values);
    labels = binLabels;
    data = counts;
  } else {
    // Categóricas: cuenta de cada opción (incluye "Otro: ...").
    const counts = new Map();
    const allOptions = q.allowOther ? [...q.options] : q.options;
    allOptions.forEach((o) => counts.set(o, 0));

    responses.forEach((r) => {
      const val = r.answers?.[q.id];
      if (val === undefined || val === null) return;
      const vals = Array.isArray(val) ? val : [val];
      vals.forEach((v) => {
        const key = typeof v === "string" && v.startsWith("Otro:") ? "Otro" : v;
        counts.set(key, (counts.get(key) || 0) + 1);
      });
    });

    labels = Array.from(counts.keys());
    data = Array.from(counts.values());
  }

  return { labels, data };
}

function renderChart(questionId) {
  const q = getQuestion(questionId);
  if (!q) return;

  const { labels, data } = computeSeriesForQuestion(q);

  if (chartInstance) chartInstance.destroy();
  chartInstance = new Chart(els.chartCanvas, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: `${q.id}: ${q.text}`,
          data,
          backgroundColor: "rgba(139,92,246,0.55)",
          borderColor: "rgba(139,92,246,1)",
          borderWidth: 1,
          borderRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
        title: { display: true, text: q.text, color: "#eef0f4", font: { size: 13 } },
      },
      scales: {
        x: { ticks: { color: "#9aa3b5" }, grid: { color: "#313745" } },
        y: { ticks: { color: "#9aa3b5" }, grid: { color: "#313745" }, beginAtZero: true },
      },
    },
  });
}

/**
 * Calcula, para CADA pregunta analizable, sus categorías reales +
 * el % de respondientes en cada una — reutilizando
 * computeSeriesForQuestion() como única fuente de verdad para no
 * duplicar la lógica de conteo/bins.
 *
 * "% de respondientes" (no "% de selecciones"): el denominador es
 * siempre la cantidad de personas que respondieron esa pregunta.
 * Para nominal/ordinal (opción única) los segmentos suman 100%.
 * Para nominal_multi (selección múltiple) pueden sumar MÁS de 100%,
 * porque una misma persona cuenta en varios segmentos a la vez —
 * es matemáticamente correcto, no un error, y se explica en la nota
 * bajo el gráfico.
 */
function computeGeneralChartData() {
  const questions = ANALYZABLE_QUESTIONS.filter((q) => responses.some((r) => r.answers && q.id in r.answers));

  const perQuestion = questions.map((q) => {
    const { labels, data } = computeSeriesForQuestion(q);
    const totalRespondents = responses.filter((r) => r.answers && q.id in r.answers).length;
    const percentages = data.map((count) => (totalRespondents ? (count / totalRespondents) * 100 : 0));
    return { question: q, labels, percentages };
  });

  const maxSegments = perQuestion.reduce((max, pq) => Math.max(max, pq.labels.length), 0);

  // Un dataset por "posición de segmento" (Grupo 1..N), no por
  // categoría real: las categorías cambian de significado entre
  // preguntas (P1 = Sí/No, P7 = Mañana/Tarde...; los bins numéricos
  // son rangos de valores). Guardamos las etiquetas reales en
  // `_realLabels` para el tooltip, ya que la leyenda no puede
  // mostrar 38 vocabularios distintos a la vez.
  const datasets = [];
  for (let i = 0; i < maxSegments; i++) {
    datasets.push({
      label: `Grupo ${i + 1}`,
      data: perQuestion.map((pq) => pq.percentages[i] ?? 0),
      backgroundColor: GENERAL_PALETTE[i % GENERAL_PALETTE.length],
      stack: "pct",
      _realLabels: perQuestion.map((pq) => pq.labels[i] ?? null),
    });
  }

  return {
    yLabels: perQuestion.map((pq) => pq.question.id),
    fullTexts: perQuestion.map((pq) => pq.question.text),
    datasets,
  };
}

/**
 * Vista general: UN SOLO gráfico de barras horizontales apiladas,
 * una barra por pregunta (todas las 38 analizables), cada una
 * dividida en % por categoría. Da un panorama estadístico completo
 * de la encuesta en una sola imagen, cumpliendo el objetivo de
 * "comprender preferencias, frecuencia de uso y comportamiento" de
 * un vistazo, antes de entrar al detalle pregunta por pregunta.
 */
function renderGeneralChart() {
  if (generalChartInstance) {
    generalChartInstance.destroy();
    generalChartInstance = null;
  }

  if (responses.length === 0) {
    els.generalChartWrap.style.height = "auto";
    els.generalChartWrap.innerHTML = '<p class="empty-state">Aún no hay respuestas registradas.</p>';
    return;
  }

  // El canvas se destruye junto con el chart al hacer .destroy() en
  // algunos navegadores al reusar el mismo <canvas>; lo reconstruimos
  // para partir de un elemento limpio en cada render.
  els.generalChartWrap.innerHTML = "";
  const canvas = document.createElement("canvas");
  canvas.id = "general-chart";
  els.generalChartWrap.appendChild(canvas);

  const { yLabels, fullTexts, datasets } = computeGeneralChartData();

  // Altura dinámica: ~26px por barra para que no queden amontonadas
  // con 38 preguntas, con un mínimo razonable si hay pocas.
  els.generalChartWrap.style.height = `${Math.max(320, yLabels.length * 26)}px`;

  generalChartInstance = new Chart(canvas, {
    type: "bar",
    data: { labels: yLabels, datasets },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (items) => {
              const idx = items[0].dataIndex;
              return `${items[0].label} — ${fullTexts[idx]}`;
            },
            label: (ctx) => {
              const realLabel = ctx.dataset._realLabels?.[ctx.dataIndex];
              if (!realLabel || ctx.raw === 0) return null; // omite segmentos vacíos
              return `${realLabel}: ${ctx.raw.toFixed(1)}%`;
            },
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          beginAtZero: true,
          ticks: { color: "#9aa3b5", callback: (v) => `${v}%` },
          grid: { color: "#313745" },
        },
        y: {
          stacked: true,
          ticks: { color: "#9aa3b5", font: { size: 10 } },
          grid: { display: false },
        },
      },
    },
  });
}

/**
 * Alterna entre la vista general (todas las preguntas a la vez) y la
 * vista individual (selector + un gráfico grande). Son mutuamente
 * excluyentes: activar una oculta y detiene el render de la otra.
 */
function setView(view) {
  currentView = view;
  const isGeneral = view === "general";

  els.viewGeneral.classList.toggle("hidden", !isGeneral);
  els.viewIndividual.classList.toggle("hidden", isGeneral);
  els.btnViewGeneral.classList.toggle("active", isGeneral);
  els.btnViewIndividual.classList.toggle("active", !isGeneral);
  els.btnViewGeneral.setAttribute("aria-selected", String(isGeneral));
  els.btnViewIndividual.setAttribute("aria-selected", String(!isGeneral));

  if (responses.length === 0) return;

  if (isGeneral) {
    renderGeneralChart();
  } else {
    renderChart(els.questionSelect.value);
  }
}

els.btnViewGeneral.addEventListener("click", () => setView("general"));
els.btnViewIndividual.addEventListener("click", () => setView("individual"));
els.questionSelect.addEventListener("change", (e) => renderChart(e.target.value));

function buildHistogram(values, binCount = 6) {
  if (values.length === 0) return { binLabels: [], counts: [] };
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return { binLabels: [String(min)], counts: [values.length] };

  const width = (max - min) / binCount;
  const counts = new Array(binCount).fill(0);
  values.forEach((v) => {
    let idx = Math.floor((v - min) / width);
    if (idx >= binCount) idx = binCount - 1;
    counts[idx]++;
  });
  const binLabels = counts.map((_, i) => {
    const lo = (min + i * width).toFixed(1);
    const hi = (min + (i + 1) * width).toFixed(1);
    return `${lo}–${hi}`;
  });
  return { binLabels, counts };
}

// ---------------------------------------------------------------------
// Exportación a Excel (SheetJS)
// ---------------------------------------------------------------------
els.btnExport.addEventListener("click", () => {
  if (responses.length === 0) {
    alert("No hay respuestas para exportar.");
    return;
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buildReadableSheet(), "Respuestas");
  XLSX.utils.book_append_sheet(wb, buildBinaryMatrixSheet(), "Matriz_Binaria");
  const filename = `encuesta_streaming_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, filename);
});

/** Hoja 1: legible, una fila por persona, valores tal cual se respondieron. */
function buildReadableSheet() {
  const usedIds = ANALYZABLE_QUESTIONS.filter((q) => responses.some((r) => r.answers && q.id in r.answers)).map((q) => q.id);
  const rows = responses.map((r) => {
    const row = {
      Persona: `Persona ${r.n}`,
      Fecha: r.createdAt?.toDate ? r.createdAt.toDate().toLocaleString("es-NI") : "",
      Ruta: r.ruta === "A_usuario_streaming" ? "Usuario de streaming" : "No usuario",
    };
    usedIds.forEach((id) => {
      const val = r.answers?.[id];
      row[id] = Array.isArray(val) ? val.join("; ") : val ?? "";
    });
    return row;
  });
  return XLSX.utils.json_to_sheet(rows);
}

/**
 * Hoja 2: matriz binaria estilo SPSS.
 * - Preguntas categóricas (nominal / nominal_multi / ordinal):
 *   una columna por CADA opción posible: "P1_Sí", "P1_No", etc.
 *   Valor = 1 si la persona marcó esa opción, 0 si no.
 * - Preguntas numéricas (discreta / continua): una sola columna
 *   "P4" con el valor numérico tal cual.
 */
function buildBinaryMatrixSheet() {
  const usedQuestions = ANALYZABLE_QUESTIONS.filter((q) => responses.some((r) => r.answers && q.id in r.answers));

  const rows = responses.map((r) => {
    const row = { Persona: `Persona ${r.n}` };

    usedQuestions.forEach((q) => {
      const val = r.answers?.[q.id];

      if (q.type === "discreta" || q.type === "continua") {
        row[q.id] = typeof val === "number" ? val : "";
        return;
      }

      const selected = new Set(Array.isArray(val) ? val : [val]);
      q.options.forEach((opt) => {
        const colName = `${q.id}_${opt}`;
        row[colName] = selected.has(opt) ? 1 : 0;
      });
      if (q.allowOther) {
        const otroSeleccionado = Array.from(selected).some((v) => typeof v === "string" && v.startsWith("Otro:"));
        row[`${q.id}_Otro`] = otroSeleccionado ? 1 : 0;
      }
    });

    return row;
  });

  return XLSX.utils.json_to_sheet(rows);
}
