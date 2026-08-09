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
};

let responses = []; // [{ id, answers, createdAt, ruta }]
let chartInstance = null;

// Preguntas analizables: excluye pantallas informativas (type "info"),
// que no guardan respuesta y no tienen `options` para graficar/exportar.
const ANALYZABLE_QUESTIONS = QUESTIONS.filter((q) => q.type !== "info");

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
    renderChart(els.questionSelect.value);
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
  els.questionSelect.addEventListener("change", (e) => renderChart(e.target.value));
}

function renderChart(questionId) {
  const q = getQuestion(questionId);
  if (!q) return;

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
