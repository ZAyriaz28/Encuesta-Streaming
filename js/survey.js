/**
 * survey.js
 * ------------------------------------------------------------------
 * Motor del formulario de encuesta. Responsabilidad única:
 * renderizar la pregunta actual, validar la respuesta, avanzar o
 * retroceder respetando la lógica condicional (showIf), y enviar
 * el resultado final a Firestore.
 *
 * Diseño: wizard de "una pregunta por pantalla". Se eligió sobre
 * mostrar todo el formulario de golpe porque:
 *   1) La encuesta tiene ramas condicionales (P3, P29.x) que
 *      dependen de respuestas previas — mostrarlas de una sola vez
 *      obligaría a ocultar/mostrar bloques con JS de todas formas.
 *   2) En estudios de UX de encuestas largas, el formato de una
 *      pregunta a la vez reduce significativamente la tasa de
 *      abandono frente a un formulario largo de scroll.
 *   3) Simplifica la barra de progreso y el manejo de foco/teclado
 *      en móvil (público objetivo: gente respondiendo desde su
 *      celular vía un link).
 * ------------------------------------------------------------------
 */

import { QUESTIONS, getVisibleQuestions, OTRO_VALOR } from "./questions.js";
import { db, collection, addDoc, serverTimestamp, RESPUESTAS_COLLECTION } from "./firebase-config.js";

// ---- Estado del formulario -----------------------------------------
const answers = {}; // { P1: "Sí", P4: 3, P9: ["Películas","Series"], ... }
const otherText = {}; // texto libre para opciones "Otro"
let currentIndex = 0; // índice dentro de la lista de preguntas VISIBLES actual
let visibleQuestions = getVisibleQuestions(answers);

// ---- Referencias al DOM --------------------------------------------
const els = {
  form: document.getElementById("survey-form"),
  progressBar: document.getElementById("progress-bar"),
  progressLabel: document.getElementById("progress-label"),
  sectionLabel: document.getElementById("section-label"),
  questionWrap: document.getElementById("question-wrap"),
  btnBack: document.getElementById("btn-back"),
  btnNext: document.getElementById("btn-next"),
  errorMsg: document.getElementById("error-msg"),
  intro: document.getElementById("intro-screen"),
  wizard: document.getElementById("wizard-screen"),
  thanks: document.getElementById("thanks-screen"),
  btnStart: document.getElementById("btn-start"),
};

// ---------------------------------------------------------------------
// Recalcula la lista de preguntas visibles cada vez que cambian las
// respuestas, preservando (en lo posible) la posición del usuario.
// ---------------------------------------------------------------------
function recomputeVisibleQuestions(preserveId) {
  visibleQuestions = getVisibleQuestions(answers);
  if (preserveId) {
    const idx = visibleQuestions.findIndex((q) => q.id === preserveId);
    if (idx !== -1) currentIndex = idx;
  }
  if (currentIndex >= visibleQuestions.length) {
    currentIndex = visibleQuestions.length - 1;
  }
}

function currentQuestion() {
  return visibleQuestions[currentIndex];
}

// ---------------------------------------------------------------------
// Renderizado
// ---------------------------------------------------------------------
function render() {
  const q = currentQuestion();
  if (!q) return;

  els.sectionLabel.textContent = q.section;
  els.progressLabel.textContent = `Pregunta ${currentIndex + 1} de ${visibleQuestions.length}`;
  const pct = Math.round(((currentIndex + 1) / visibleQuestions.length) * 100);
  els.progressBar.style.width = `${pct}%`;
  els.progressBar.setAttribute("aria-valuenow", String(pct));

  els.errorMsg.textContent = "";
  els.questionWrap.innerHTML = "";
  els.questionWrap.appendChild(buildQuestionField(q));

  els.btnBack.disabled = currentIndex === 0;
  if (currentIndex === visibleQuestions.length - 1) {
    els.btnNext.textContent = "Enviar encuesta";
  } else if (q.type === "info") {
    els.btnNext.textContent = "Entendido, continuar";
  } else {
    els.btnNext.textContent = "Siguiente";
  }
}

function buildQuestionField(q) {
  const wrap = document.createElement("div");
  wrap.className = "question-card";

  const title = document.createElement("h2");
  title.className = "question-text";
  title.textContent = `${q.text}`;
  wrap.appendChild(title);

  if (q.helpText) {
    const help = document.createElement("p");
    help.className = "question-help";
    help.textContent = q.helpText;
    wrap.appendChild(help);
  }

  // Pantallas informativas (sin pregunta que responder): solo texto + botón continuar.
  if (q.type === "info") {
    const info = document.createElement("p");
    info.className = "lead";
    info.textContent = q.content;
    wrap.appendChild(info);
    return wrap;
  }

  const fieldWrap = document.createElement("div");
  fieldWrap.className = "field-wrap";

  if (q.type === "nominal" || q.type === "ordinal") {
    fieldWrap.appendChild(buildSingleChoice(q));
  } else if (q.type === "nominal_multi") {
    fieldWrap.appendChild(buildMultiChoice(q));
  } else if (q.type === "discreta" || q.type === "continua") {
    fieldWrap.appendChild(buildNumberInput(q));
  }

  wrap.appendChild(fieldWrap);
  return wrap;
}

function buildSingleChoice(q) {
  const container = document.createElement("div");
  container.className = "options-list";

  const allOptions = q.allowOther ? [...q.options, "Otro"] : q.options;

  allOptions.forEach((opt, i) => {
    const isOtro = opt === "Otro";
    const value = isOtro ? OTRO_VALOR : opt;
    const id = `${q.id}-opt-${i}`;

    const label = document.createElement("label");
    label.className = "option-pill";
    label.setAttribute("for", id);

    const input = document.createElement("input");
    input.type = "radio";
    input.name = q.id;
    input.id = id;
    input.value = value;
    input.checked = answers[q.id] === value;
    input.addEventListener("change", () => {
      answers[q.id] = value;
      toggleOtherInput(q, container, isOtro);
    });

    const span = document.createElement("span");
    span.textContent = opt;

    label.appendChild(input);
    label.appendChild(span);
    container.appendChild(label);
  });

  if (q.allowOther) {
    container.appendChild(buildOtherTextInput(q, answers[q.id] === OTRO_VALOR));
  }

  return container;
}

function buildMultiChoice(q) {
  const container = document.createElement("div");
  container.className = "options-list";
  if (!Array.isArray(answers[q.id])) answers[q.id] = [];

  const allOptions = q.allowOther ? [...q.options, "Otro"] : q.options;

  allOptions.forEach((opt, i) => {
    const isOtro = opt === "Otro";
    const value = isOtro ? OTRO_VALOR : opt;
    const id = `${q.id}-opt-${i}`;

    const label = document.createElement("label");
    label.className = "option-pill";
    label.setAttribute("for", id);

    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    input.value = value;
    input.checked = answers[q.id].includes(value);
    input.addEventListener("change", () => {
      const set = new Set(answers[q.id]);
      if (input.checked) {
        set.add(value);
        // Si hay una opción exclusiva (ej. "Ninguno de los anteriores")
        // y se marca otra opción, se desmarca la exclusiva, y viceversa.
        if (q.exclusiveOption) {
          if (value === q.exclusiveOption) {
            set.clear();
            set.add(value);
          } else {
            set.delete(q.exclusiveOption);
          }
        }
      } else {
        set.delete(value);
      }
      answers[q.id] = Array.from(set);
      // Refresca los checkboxes visualmente para reflejar la exclusividad.
      container.querySelectorAll("input[type=checkbox]").forEach((el) => {
        el.checked = answers[q.id].includes(el.value);
      });
      toggleOtherInput(q, container, answers[q.id].includes(OTRO_VALOR));
    });

    const span = document.createElement("span");
    span.textContent = opt;

    label.appendChild(input);
    label.appendChild(span);
    container.appendChild(label);
  });

  if (q.allowOther) {
    container.appendChild(buildOtherTextInput(q, answers[q.id].includes(OTRO_VALOR)));
  }

  return container;
}

function buildOtherTextInput(q, visible) {
  const input = document.createElement("input");
  input.type = "text";
  input.className = "other-input";
  input.placeholder = "Especifique...";
  input.style.display = visible ? "block" : "none";
  input.value = otherText[q.id] || "";
  input.addEventListener("input", () => {
    otherText[q.id] = input.value;
  });
  input.dataset.role = "other-input";
  return input;
}

function toggleOtherInput(q, container, show) {
  const input = container.querySelector('[data-role="other-input"]');
  if (input) input.style.display = show ? "block" : "none";
}

function buildNumberInput(q) {
  const wrap = document.createElement("div");
  wrap.className = "number-wrap";

  const input = document.createElement("input");
  input.type = "number";
  input.className = "number-input";
  input.min = q.min ?? "";
  input.max = q.max ?? "";
  input.step = q.type === "discreta" ? 1 : q.step ?? "any";
  input.value = answers[q.id] ?? "";
  input.placeholder = q.unit ? `Ej. 0` : "";
  input.addEventListener("input", () => {
    answers[q.id] = input.value === "" ? undefined : Number(input.value);
  });
  wrap.appendChild(input);

  if (q.unit) {
    const unit = document.createElement("span");
    unit.className = "number-unit";
    unit.textContent = q.unit;
    wrap.appendChild(unit);
  }

  return wrap;
}

// ---------------------------------------------------------------------
// Validación
// ---------------------------------------------------------------------
function validateCurrent() {
  const q = currentQuestion();
  if (q.type === "info") return null; // pantalla informativa, nada que validar

  const val = answers[q.id];

  if (q.type === "nominal_multi") {
    if (!Array.isArray(val) || val.length === 0) return "Selecciona al menos una opción.";
  } else if (q.type === "nominal" || q.type === "ordinal") {
    if (val === undefined || val === null || val === "") return "Selecciona una opción.";
  } else if (q.type === "discreta" || q.type === "continua") {
    if (val === undefined || Number.isNaN(val)) return "Ingresa un valor numérico.";
    if (q.min !== undefined && val < q.min) return `El valor mínimo permitido es ${q.min}.`;
    if (q.max !== undefined && val > q.max) return `El valor máximo permitido es ${q.max}.`;
  }

  // Si eligió "Otro", debe escribir texto.
  const chosOtro = q.type === "nominal_multi" ? Array.isArray(val) && val.includes(OTRO_VALOR) : val === OTRO_VALOR;
  if (chosOtro && !(otherText[q.id] || "").trim()) {
    return 'Especifica tu respuesta en el campo "Otro".';
  }

  return null;
}

// Convierte OTRO_VALOR en el texto libre real antes de guardar/exportar.
function resolveAnswerForStorage(q) {
  const val = answers[q.id];
  if (q.type === "nominal_multi") {
    return (val || []).map((v) => (v === OTRO_VALOR ? `Otro: ${otherText[q.id]}` : v));
  }
  return val === OTRO_VALOR ? `Otro: ${otherText[q.id]}` : val;
}

// ---------------------------------------------------------------------
// Navegación
// ---------------------------------------------------------------------
function goNext() {
  const err = validateCurrent();
  if (err) {
    els.errorMsg.textContent = err;
    return;
  }
  els.errorMsg.textContent = "";

  const q = currentQuestion();
  recomputeVisibleQuestions(); // las respuestas pudieron abrir/cerrar ramas

  const isLast = currentIndex >= visibleQuestions.length - 1 && visibleQuestions[visibleQuestions.length - 1].id === q.id;

  if (isLast) {
    submitSurvey();
    return;
  }

  // Avanza al siguiente índice dentro de la lista recalculada.
  const idxNow = visibleQuestions.findIndex((vq) => vq.id === q.id);
  currentIndex = idxNow + 1;
  render();
  els.questionWrap.scrollIntoView({ behavior: "smooth", block: "start" });
}

function goBack() {
  if (currentIndex === 0) return;
  currentIndex -= 1;
  recomputeVisibleQuestions(currentQuestion().id);
  render();
}

// ---------------------------------------------------------------------
// Envío a Firestore
// ---------------------------------------------------------------------
async function submitSurvey() {
  els.btnNext.disabled = true;
  els.btnNext.textContent = "Enviando...";

  const finalAnswers = {};
  QUESTIONS.forEach((q) => {
    if (q.type === "info") return; // no es una respuesta, es una pantalla informativa
    const isVisible = visibleQuestions.some((vq) => vq.id === q.id);
    if (isVisible) {
      finalAnswers[q.id] = resolveAnswerForStorage(q);
    }
  });

  try {
    await addDoc(collection(db, RESPUESTAS_COLLECTION), {
      answers: finalAnswers,
      createdAt: serverTimestamp(),
      // Ruta tomada, útil para segmentar reportes sin recalcular.
      ruta: answers.P2 === "Sí" ? "A_usuario_streaming" : "B_no_usuario",
    });
    showThanks();
  } catch (e) {
    console.error("Error al guardar la respuesta:", e);
    els.errorMsg.textContent = "No se pudo enviar la encuesta. Revisa tu conexión a Internet e inténtalo de nuevo.";
    els.btnNext.disabled = false;
    els.btnNext.textContent = "Enviar encuesta";
  }
}

function showThanks() {
  els.wizard.classList.add("hidden");
  els.thanks.classList.remove("hidden");
}

// ---------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------
els.btnStart.addEventListener("click", () => {
  els.intro.classList.add("hidden");
  els.wizard.classList.remove("hidden");
  recomputeVisibleQuestions();
  render();
});

els.btnNext.addEventListener("click", goNext);
els.btnBack.addEventListener("click", goBack);

els.form.addEventListener("submit", (e) => e.preventDefault());
