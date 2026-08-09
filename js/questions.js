/**
 * questions.js
 * ------------------------------------------------------------------
 * Fuente única de verdad del cuestionario "Hábitos de Consumo de
 * Contenido en Streaming".
 *
 * Por qué existe este archivo separado (Separation of Concerns):
 *   - survey.js  (motor del formulario) NO debe saber el contenido
 *     de las preguntas, solo cómo renderizarlas y navegar.
 *   - admin.js   (panel admin) necesita la MISMA definición para
 *     poder generar el Excel y las gráficas con las mismas etiquetas
 *     y el mismo orden. Si las preguntas vivieran duplicadas en dos
 *     archivos, cualquier cambio futuro rompería la consistencia
 *     entre formulario y reportes (viola DRY).
 *
 * Tipos de pregunta soportados:
 *   - "nominal"        -> opción única (radio buttons)
 *   - "nominal_multi"  -> selección múltiple (checkboxes)
 *   - "ordinal"         -> opción única, escala ordenada (radio buttons)
 *   - "discreta"        -> número entero
 *   - "continua"        -> número decimal
 *
 * Lógica condicional (showIf):
 *   Cada pregunta puede definir showIf(answers) => boolean.
 *   El motor del formulario (survey.js) recalcula, en cada paso,
 *   la lista de preguntas visibles según las respuestas ya dadas.
 *   Esto evita mantener dos árboles de preguntas duplicados para
 *   la Ruta A (usuarios de streaming) y la Ruta B (no usuarios):
 *   basta con una lista plana + condiciones.
 *
 * IMPORTANTE sobre los IDs:
 *   Firestore interpreta el punto "." dentro de un nombre de campo
 *   como separador de subcampo. Por eso las preguntas 29.1 .. 29.5
 *   se identifican como "P29_1" .. "P29_5" en vez de "P29.1".
 * ------------------------------------------------------------------
 */

// Valor especial usado quando el usuario elige "Otro" y escribe texto libre.
export const OTRO_VALOR = "__otro__";

export const QUESTIONS = [
  // ============================================================
  // SECCIÓN 1. Identificación del consumo
  // ============================================================
  {
    id: "P1",
    section: "Sección 1. Identificación del consumo",
    text: '¿Había escuchado, antes de esta encuesta, el término "streaming"?',
    type: "nominal",
    options: ["Sí", "No"],
    required: true,
    showIf: (a) => a.P3 === "Sí",
  },
  {
    id: "P2",
    section: "Sección 1. Identificación del consumo",
    text: "¿Utiliza Internet para ver o escuchar contenido directamente, sin tener que descargarlo previamente?",
    type: "nominal",
    options: ["Sí", "No"],
    required: true,
    helpText: "Esta es la pregunta filtro principal de la encuesta.",
  },
  {
    id: "INFO_STREAMING",
    section: "Sección 1. Identificación del consumo",
    type: "info",
    text: "Antes de continuar...",
    content:
      'Para efectos de esta encuesta, "contenido en streaming" se refiere a contenido que se puede ' +
      "reproducir directamente a través de Internet —como películas, series, videos, música, " +
      "transmisiones deportivas y documentales— sin necesidad de descargarlo, usando teléfonos, " +
      "computadoras, televisores inteligentes o tabletas.",
    // Solo se muestra a quien respondió "No" en P1 (no conocía el término),
    // para darle contexto antes de que siga respondiendo. Quien respondió
    // "Sí" ya conoce el concepto y pasa directo a P2.
    showIf: (a) => a.P1 === "No",
  },
  {
    id: "P3",
    section: "Sección 1. Identificación del consumo",
    text: "Aunque no utilice este tipo de contenido actualmente, ¿reconoce alguno de los siguientes ejemplos?",
    type: "nominal_multi",
    options: [
      "Ver películas o series por Internet",
      "Ver videos por Internet",
      "Escuchar música por Internet",
      "Ver transmisiones en vivo",
      "Ninguno de los anteriores",
    ],
    exclusiveOption: "Ninguno de los anteriores",
    required: true,
    // Ruta A: es la primera pregunta de detalle para quienes SÍ usan streaming.
    showIf: (a) => a.P2 === "Sí",
  },

  // ============================================================
  // SECCIÓN 2. Frecuencia de consumo (Ruta A: P2 === "Sí")
  // ============================================================
  {
    id: "P4",
    section: "Sección 2. Frecuencia de consumo",
    text: "En una semana normal, ¿cuántos días utiliza contenido por Internet mediante reproducción directa?",
    type: "discreta",
    unit: "días",
    min: 0,
    max: 7,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P5",
    section: "Sección 2. Frecuencia de consumo",
    text: "En un día habitual, ¿cuántas veces inicia una sesión para ver o escuchar contenido por Internet?",
    type: "discreta",
    unit: "veces",
    min: 0,
    max: 50,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P6",
    section: "Sección 2. Frecuencia de consumo",
    text: "Aproximadamente, ¿cuántas horas dedica al día al consumo de este tipo de contenido?",
    type: "continua",
    unit: "horas",
    min: 0,
    max: 24,
    step: 0.5,
    helpText: "Puede introducir valores como 1.5, 2.5, etc.",
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P7",
    section: "Sección 2. Frecuencia de consumo",
    text: "¿En qué momento del día suele consumir contenido por Internet?",
    type: "nominal",
    options: ["Mañana", "Mediodía", "Tarde", "Noche", "Madrugada", "En diferentes momentos del día"],
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P8",
    section: "Sección 2. Frecuencia de consumo",
    text: "¿Cómo considera la frecuencia con la que consume este tipo de contenido?",
    type: "ordinal",
    options: ["Nunca", "Rara vez", "Algunas veces", "Frecuentemente", "Muy frecuentemente"],
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },

  // ============================================================
  // SECCIÓN 3. Preferencias de consumo (Ruta A)
  // ============================================================
  {
    id: "P9",
    section: "Sección 3. Preferencias de consumo",
    text: "¿Qué tipo de contenido consume principalmente?",
    type: "nominal_multi",
    options: ["Películas", "Series", "Videos", "Música", "Documentales", "Deportes", "Noticias", "Contenido educativo"],
    allowOther: true,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P10",
    section: "Sección 3. Preferencias de consumo",
    text: "¿Desde qué dispositivo consume principalmente este contenido?",
    type: "nominal",
    options: ["Teléfono celular", "Computadora o laptop", "Televisor inteligente", "Tableta"],
    allowOther: true,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P11",
    section: "Sección 3. Preferencias de consumo",
    text: "¿Cuál es el principal motivo por el que consume este tipo de contenido?",
    type: "nominal",
    options: [
      "Entretenimiento",
      "Aprendizaje",
      "Información",
      "Relajación",
      "Mantenerme actualizado(a)",
      "Acompañamiento mientras realizo otras actividades",
    ],
    allowOther: true,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P12",
    section: "Sección 3. Preferencias de consumo",
    text: "¿Qué importancia tiene para usted poder elegir qué contenido ver y cuándo verlo?",
    type: "ordinal",
    options: ["Nada importante", "Poco importante", "Moderadamente importante", "Importante", "Muy importante"],
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P13",
    section: "Sección 3. Preferencias de consumo",
    text: "¿Cuántos tipos diferentes de contenido consume habitualmente?",
    type: "discreta",
    unit: "tipos",
    min: 0,
    max: 20,
    helpText: "Ejemplo: películas, series y música = 3 tipos.",
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },

  // ============================================================
  // SECCIÓN 4. Plataformas y servicios utilizados (Ruta A)
  // ============================================================
  {
    id: "P14",
    section: "Sección 4. Plataformas y servicios utilizados",
    text: "¿Qué servicios o plataformas utiliza para consumir contenido por Internet?",
    type: "nominal_multi",
    options: ["Netflix", "YouTube", "Disney+", "Prime Video", "Max", "Spotify", "Ninguna"],
    allowOther: true,
    exclusiveOption: "Ninguna",
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P15",
    section: "Sección 4. Plataformas y servicios utilizados",
    text: "¿Cuántos servicios o plataformas utiliza actualmente?",
    type: "discreta",
    unit: "plataformas",
    min: 0,
    max: 30,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P16",
    section: "Sección 4. Plataformas y servicios utilizados",
    text: "¿Cuánto dinero aproximadamente destina cada mes al pago de servicios de contenido por Internet?",
    type: "continua",
    unit: "C$",
    min: 0,
    max: 100000,
    helpText: "Si no paga por ningún servicio, coloque C$0.",
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P17",
    section: "Sección 4. Plataformas y servicios utilizados",
    text: "¿Cómo considera el costo de los servicios que utiliza?",
    type: "ordinal",
    options: ["Muy bajo", "Bajo", "Moderado", "Alto", "Muy alto"],
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },

  // ============================================================
  // SECCIÓN 5. Comportamiento de visualización (Ruta A)
  // ============================================================
  {
    id: "P18",
    section: "Sección 5. Comportamiento de visualización",
    text: "Generalmente, ¿con quién consume este tipo de contenido?",
    type: "nominal",
    options: ["Solo(a)", "Con familiares", "Con amigos", "Con pareja", "Depende del contenido"],
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P19",
    section: "Sección 5. Comportamiento de visualización",
    text: "¿Con qué frecuencia ve varios episodios o contenidos consecutivos en una misma sesión?",
    type: "ordinal",
    options: ["Nunca", "Rara vez", "Algunas veces", "Frecuentemente", "Siempre"],
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P20",
    section: "Sección 5. Comportamiento de visualización",
    text: "Cuando comienza una serie, ¿qué tan probable es que continúe viéndola hasta terminarla?",
    type: "ordinal",
    options: ["Nada probable", "Poco probable", "Moderadamente probable", "Probable", "Muy probable"],
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P21",
    section: "Sección 5. Comportamiento de visualización",
    text: "En una semana normal, ¿cuántos episodios de series ve aproximadamente?",
    type: "discreta",
    unit: "episodios",
    min: 0,
    max: 200,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P22",
    section: "Sección 5. Comportamiento de visualización",
    text: "Cuando ve una película, ¿cuánto tiempo suele dedicar aproximadamente a esa sesión?",
    type: "continua",
    unit: "horas",
    min: 0,
    max: 24,
    step: 0.5,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P23",
    section: "Sección 5. Comportamiento de visualización",
    text: "¿Qué tan frecuentemente utiliza el teléfono celular para consumir este tipo de contenido?",
    type: "ordinal",
    options: ["Nunca", "Rara vez", "Algunas veces", "Frecuentemente", "Siempre"],
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P24",
    section: "Sección 5. Comportamiento de visualización",
    text: "¿Cuántas personas suelen utilizar la misma cuenta de servicios de contenido que usted?",
    type: "discreta",
    unit: "personas",
    min: 0,
    max: 20,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },

  // ============================================================
  // SECCIÓN 6. Decisiones y preferencias (Ruta A)
  // ============================================================
  {
    id: "P25",
    section: "Sección 6. Decisiones y preferencias",
    text: "Cuando tiene varias opciones disponibles, ¿qué factor influye más en su decisión de qué contenido ver?",
    type: "nominal",
    options: [
      "Género o tipo de contenido",
      "Recomendaciones",
      "Popularidad",
      "Duración",
      "Opiniones de otras personas",
      "Actor, artista o creador",
      "Tema",
    ],
    allowOther: true,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P26",
    section: "Sección 6. Decisiones y preferencias",
    text: "¿Qué tan satisfecho(a) está con el contenido que encuentra habitualmente?",
    type: "ordinal",
    options: ["Muy insatisfecho(a)", "Insatisfecho(a)", "Ni satisfecho(a) ni insatisfecho(a)", "Satisfecho(a)", "Muy satisfecho(a)"],
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P27",
    section: "Sección 6. Decisiones y preferencias",
    text: "¿Cuántos dispositivos diferentes utiliza para consumir contenido por Internet?",
    type: "discreta",
    unit: "dispositivos",
    min: 0,
    max: 20,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P28",
    section: "Sección 6. Decisiones y preferencias",
    text: "¿Cuánto tiempo aproximadamente lleva utilizando servicios de contenido por Internet?",
    type: "continua",
    unit: "años",
    min: 0,
    max: 80,
    step: 0.5,
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },

  // ============================================================
  // SECCIÓN 7. Preguntas condicionales (Ruta A)
  // ============================================================
  {
    id: "P29",
    section: "Sección 7. Preguntas condicionales",
    text: "¿Actualmente paga por algún servicio de contenido por Internet?",
    type: "nominal",
    options: ["Sí", "No"],
    required: true,
    showIf: (a) => a.P2 === "Sí",
  },
  {
    id: "P29_1",
    section: "Sección 7. Preguntas condicionales",
    text: "¿Cuántos servicios de pago utiliza actualmente?",
    type: "discreta",
    unit: "servicios",
    min: 0,
    max: 20,
    required: true,
    showIf: (a) => a.P2 === "Sí" && a.P29 === "Sí",
  },
  {
    id: "P29_2",
    section: "Sección 7. Preguntas condicionales",
    text: "¿Qué tan satisfecho(a) está con los servicios por los que paga?",
    type: "ordinal",
    options: ["Muy insatisfecho(a)", "Insatisfecho(a)", "Neutral", "Satisfecho(a)", "Muy satisfecho(a)"],
    required: true,
    showIf: (a) => a.P2 === "Sí" && a.P29 === "Sí",
  },
  {
    id: "P29_3",
    section: "Sección 7. Preguntas condicionales",
    text: "¿Ha considerado cancelar alguno de estos servicios?",
    type: "nominal",
    options: ["Sí", "No"],
    required: true,
    showIf: (a) => a.P2 === "Sí" && a.P29 === "Sí",
  },
  {
    id: "P29_4",
    section: "Sección 7. Preguntas condicionales",
    text: "¿Cuál es la principal razón por la que ha considerado cancelarlo?",
    type: "nominal",
    options: ["Precio", "Poco contenido de interés", "Falta de tiempo", "Prefiero otro servicio"],
    allowOther: true,
    required: true,
    showIf: (a) => a.P2 === "Sí" && a.P29 === "Sí" && a.P29_3 === "Sí",
  },
  {
    id: "P29_5",
    section: "Sección 7. Preguntas condicionales",
    text: "¿Cuál es la principal razón por la que no paga por estos servicios?",
    type: "nominal",
    options: [
      "Prefiero utilizar opciones gratuitas",
      "No me interesa pagar por estos servicios",
      "El precio es elevado",
      "No los utilizo con suficiente frecuencia",
    ],
    allowOther: true,
    required: true,
    showIf: (a) => (a.P2 === "Sí" && a.P29 === "No") || a.P2 === "No",
  },

  // ============================================================
  // SECCIÓN 8. Datos generales (ambas rutas)
  // ============================================================
  {
    id: "P30",
    section: "Sección 8. Datos generales",
    text: "Edad",
    type: "continua",
    unit: "años",
    min: 5,
    max: 110,
    step: 1,
    required: true,
  },
  {
    id: "P31",
    section: "Sección 8. Datos generales",
    text: "Sexo",
    type: "nominal",
    options: ["Masculino", "Femenino", "Prefiero no responder"],
    required: true,
  },
  {
    id: "P32",
    section: "Sección 8. Datos generales",
    text: "Nivel académico",
    type: "ordinal",
    options: ["Primaria", "Secundaria", "Técnico", "Universitario", "Posgrado"],
    required: true,
  },
  {
    id: "P33",
    section: "Sección 8. Datos generales",
    text: "Ocupación principal",
    type: "nominal",
    options: ["Estudiante", "Trabajador(a)", "Estudia y trabaja", "Negocio propio", "Ama/o de casa"],
    allowOther: true,
    required: true,
  },
];

/**
 * Devuelve la lista de preguntas visibles dado el estado actual de
 * respuestas, respetando el orden de definición y la lógica showIf.
 * @param {Object} answers - respuestas acumuladas hasta el momento
 * @returns {Array} preguntas visibles, en orden
 */
export function getVisibleQuestions(answers) {
  return QUESTIONS.filter((q) => (q.showIf ? q.showIf(answers) : true));
}

/** Pregunta por id (búsqueda O(1) memorizada). */
const _byId = new Map(QUESTIONS.map((q) => [q.id, q]));
export function getQuestion(id) {
  return _byId.get(id);
}
