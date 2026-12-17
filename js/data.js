/* =========================================================
   MARTÍN BERASATEGUI CULINARY HUB
   Datos del brochure

   Aquí vive todo el contenido editable:
   - categories        → tipos de formación (filtros y etiquetas)
   - degreesContent    → diplomas del popup "Explorar titulaciones"
   - programs          → catálogo académico (se carga de data/programs.json)
   - admissionsContent → proceso, requisitos y documentación
   - getProgram / filterPrograms → consultas sobre el catálogo

   Campos de un programa (data/programs.json, editable desde admin/):
     id, title, category ("master" | "grado" | "fp"), area, fecha,
     duration, modality[], image, pdf, summary, highlights[],
     careerPaths[], requirements, ctaLabel?, ctaUrl?, video?, pdfs?[]
   (ctaUrl y video son opcionales: si no existen, no se pinta el
   bloque correspondiente.)
   pdfs es opcional y sustituye a pdf cuando un programa tiene un
   PDF por modalidad: [{ label: "Presencial", url }, { label: "Online", url }]
   Se pinta un botón por cada entrada.
   ========================================================= */

export const categories = [
  { id: "master", label: "Másteres" },
  { id: "grado", label: "Grado universitario" },
  { id: "fp", label: "Formación profesional" },
];

/* ---------------------------------------------------------
   Diplomas del popup "Explorar titulaciones"
   Las rutas son relativas a index.html (compatibles con
   GitHub Pages en subcarpeta).
   --------------------------------------------------------- */
export const degreesContent = {
  master: {
    title: "Dos títulos. Una formación especializada.",
    description: "Consulta las dos tipologías de título y sus características académicas.",
    diplomas: [
      {
        title: "Título de la Universitat de Barcelona",
        description: "Titulación asociada a los programas para estudiantes que cuentan con reconocimiento académico universitario previo.",
        image: "./assets/images/titulo-master-ub.jpg",
        alt: "Diploma universitario de Martín Berasategui Culinary Hub"
      },
      {
        title: "Título propio de Martín Berasategui Culinary Hub",
        description: "Reconocimiento formativo propio de la escuela, según las condiciones académicas de cada programa.",
        image: "./assets/images/diploma-bch-master.png",
        alt: "Diploma propio de Martín Berasategui Culinary Hub"
      },
      {
        title: "Diploma Superior de la Universitat de Barcelona",
        description: "Reconocimiento formativo de la Universidad de Barcelona, para alumnos sin reconocimiento universitario previo.",
        image: "./assets/images/diploma-ub.jpg",
        alt: "Diploma Superior de la Universitat de Barcelona"
      }
    ]
  },

  grado: {
    title: "Titulación universitaria.",
    description: "Conoce las acreditaciones académicas de nuestros grados.",
    diplomas: [
      {
        title: "Título universitario Martín Berasategui Culinary Hub",
        description: "Titulación correspondiente al programa de grado. Expedido por el Martín Berasategui Culinary Hub",
        image: "./assets/images/diploma-bch-grado.png",
        alt: "Título universitario de grado"
      },
      {
        title: "Título de la Universitat de Barcelona",
        description: "Titulación correspondiente al programa de grado. Expedido por la Universitat de Barcelona",
        image: "./assets/images/diploma-grado-universitario-de-la-ub.png",
        alt: "Título universitario de grado"
      }
    ]
  },

  fp: {
    title: "Titulación oficial de Formación Profesional.",
    description: "Conoce las titulaciones oficiales correspondientes a nuestros ciclos formativos.",
    diplomas: [
      {
        title: "Título de Técnico Superior",
        description: "Titulación oficial correspondiente a los Ciclos Formativos de Grado Superior.",
        image: "./assets/images/diploma-bch-fp.png",
        alt: "Título oficial de Formación Profesional"
      },
      {
        title: "Título de Técnico Medio",
        description: "Titulación oficial correspondiente a los Ciclos Formativos de Grado Medio.",
        image: "./assets/images/diploma-bch-fp.png",
        alt: "Título oficial de Formación Profesional"
      }
    ]
  }
};

/* ---------------------------------------------------------
   Catálogo
   Los programas viven en data/programs.json y se editan desde el
   panel admin/ (sin tocar código). loadPrograms() debe resolverse
   antes de pintar el catálogo; app.js lo espera.
   --------------------------------------------------------- */
export let programs = [];

const PROGRAMS_URL = "./data/programs.json";

export async function loadPrograms() {
  const response = await fetch(PROGRAMS_URL, { cache: "no-cache" });

  if (!response.ok) {
    throw new Error(`No se pudo cargar ${PROGRAMS_URL} (HTTP ${response.status})`);
  }

  const data = await response.json();

  if (!Array.isArray(data)) {
    throw new Error(`${PROGRAMS_URL} debe contener una lista de programas`);
  }

  // Normaliza los campos de lista para que el resto del código no falle
  // si un programa se guardó sin highlights o careerPaths.
  basePrograms = data.map((program) => ({
    ...program,
    highlights: program.highlights ?? [],
    careerPaths: program.careerPaths ?? [],
  }));

  programs = basePrograms;

  return programs;
}

/** Programas en español, tal como están en data/programs.json. */
let basePrograms = [];

/**
 * Superpone una traducción ({ [id]: { title, summary, … } }) al catálogo.
 * Sin traducción (null) se vuelve al español. Lo que no esté traducido
 * se queda en español.
 */
export function setProgramTranslations(translations = null) {
  programs = translations
    ? basePrograms
        .map((program) =>
          translations[program.id] ? { ...program, ...translations[program.id] } : program
        )
        // Una traducción con hidden:true retira el programa de esa versión del idioma.
        .filter((program) => !program.hidden)
    : basePrograms;

  return programs;
}

/** Categorías que tienen al menos un programa en el idioma actual. */
export function getAvailableCategories() {
  return new Set(programs.map((program) => program.category));
}

/** Cambia las etiquetas de categoría al idioma pedido (por claves de i18n). */
export function setCategoryLabels(translate) {
  categories.forEach((category) => {
    category.label = translate(`category.${category.id}`);
  });
}



/* ---------------------------------------------------------
   Consultas
   --------------------------------------------------------- */
const normalizeText = (value) => String(value).trim().toLocaleLowerCase("es");

// Texto buscable de cada programa, calculado una sola vez.
const searchIndex = new WeakMap();

function getSearchText(program) {
  if (!searchIndex.has(program)) {
    searchIndex.set(
      program,
      normalizeText(
        [
          program.id,
          program.title,
          program.area,
          program.summary,
          ...program.highlights,
          ...program.careerPaths,
        ].join(" ")
      )
    );
  }

  return searchIndex.get(program);
}

export function getProgram(programId) {
  return programs.find((program) => program.id === programId);
}

export function filterPrograms({ category = "all", query = "" } = {}) {
  const normalizedQuery = normalizeText(query);

  return programs.filter((program) => {
    const matchesCategory =
      category === "all" || program.category === category;

    const matchesQuery =
      !normalizedQuery || getSearchText(program).includes(normalizedQuery);

    return matchesCategory && matchesQuery;
  });
}

/* ---------------------------------------------------------
   Admisión: proceso, requisitos y documentación por categoría
   (el HTML de estos textos es de confianza: se inserta tal cual)
   --------------------------------------------------------- */


export const admissionsContent = {
  master: {
    steps: [
      "Solicitud de admisión",
      "Entrevista personal",
      "Entrega de documentación y carta de motivación",
      "Evaluación por el Comité de Admisiones",
      "Matriculación"
    ],
    access: [
      "<strong>Vía académica</strong>: titulación universitaria de Grado, Licenciatura, Ingeniería o equivalente.",
      "<strong>Vía profesional</strong>: experiencia demostrable en el sector gastronómico (recomendable mínimo 2 años).",
      "Dirigido a profesionales de cocina, pastelería, panadería, restauración y gestión gastronómica.",
      "Para obtener el título de Máster de Formación Permanente por la Universitat de Barcelona (UB), es imprescindible cumplir los requisitos académicos establecidos y disponer de titulación universitaria.",
      "Los profesionales que accedan por experiencia profesional podrán obtener un Diploma Superior, tras superar las evaluaciones del programa."
    ],

    documents: [
      "DNI, NIE o pasaporte en vigor.",
      "Currículum vitae actualizado.",
      "Título universitario o acreditación académica equivalente.",
      "Expediente académico, cuando corresponda.",
      "Carta de Motivos."
    ]
  },

  grado: {
    steps: [
      "Entrevista personal",
      "Solicitud de admisión y DNI",
      "Prueba de admisión",
      "Aprobación de plaza",
      "Matriculación"
    ],
    access: [
      {
        title: "NACIONAL",
        items: [
          "Bachillerato con PAU superada.",
          "Ciclo formativo de Grado Superior.",
          "Traslado de expediente desde otros estudios universitarios.",
          "Titulación universitaria nacional.",
          "Acceso para mayores de 25 años con prueba de acceso superada.",
          "Acceso para mayores de 40 años con experiencia laboral.",
          "Acceso para mayores de 45 años."
        ]
      },
      {
        title: "INTERNACIONAL",
        items: [
          "Bachillerato de otros países homologado.",
          "Titulación extranjera homologada al título de Técnico superior."
        ]
      }
    ],

    documents: [
            {
        title: "NACIONAL",
        items: [
          "DNI o pasaporte en vigor.",
          "Preinscripción universitaria de la Generalitat de Catalunya.",
          "Título de Bachillerato y acreditación de PAU.",
          "Título de Técnico superior, para acceso desde Formación Profesional.",
          "Expediente académico universitario, para traslado de expediente.",
          "Título universitario, cuando corresponda.",
          "Para mayores de 25, 40 o 45 años: acreditación correspondiente."
        ]
      },
      {
        title: "INTERNACIONAL",
        items: [
          "NIE o pasaporte en vigor.",
          "Preinscripción universitaria de la Generalitat de Catalunya.",
          "Homologación de estudios académicos.",
          "Credencial UNEDasiss: para sistemas educativos europeos."
        ]
      }
    ]
  },

  fp: {
    steps: [
      "Entrevista personal",
      "Solicitud de admisión y DNI",
      "Aprobación de plaza",
      "Matriculación"
    ],
    // "columns": cada grupo se pinta como columna (Grado Medio / Grado Superior)
    accessLayout: "columns",
    wrapLists: true,
    access: [
      {
        title: "GRADO MEDIO - <strong>Cocina y Gastronomía</strong>",
        items: [
          "Título de Graduado en Educación Secundaria Obligatoria (ESO) o equivalente.",
          "Otras vías de acceso previstas en la normativa vigente de Formación Profesional."
        ]
      },
      {
        title: "GRADO SUPERIOR - <strong>Dirección de Cocina</strong>",
        items: [
          "Título de Bachillerato.",
          "Título de Técnico de Formación Profesional.",
          "Titulación equivalente o acceso mediante otras vías contempladas en la normativa vigente."
        ]
      }
    ],

    documents: [
      "DNI, NIE o pasaporte en vigor.",
      "Título de ESO, para acceso a Grado Medio.",
      "Título de Bachillerato o de Técnico de Formación Profesional, para acceso a Grado Superior.",
      "Certificado académico de estudios, cuando corresponda.",
      "Acreditación de haber superado la prueba de acceso, si se utiliza esta vía.",
      "Para estudios extranjeros: documentación de homologación o convalidación correspondiente."
    ]
  }
};

/* ---------------------------------------------------------
   Ajustes del panel (data/content.json)
   Sustituye, categoría a categoría, los diplomas y los textos de
   admisión por los guardados desde admin/. Se modifica el objeto
   en su sitio: degrees.js y admissions.js lo leen al abrirse.
   --------------------------------------------------------- */
const pristine = JSON.parse(JSON.stringify({ degreesContent, admissionsContent }));

export function applyDataOverrides({ degrees, admissions } = {}) {
  const sources = [
    [degreesContent, pristine.degreesContent, degrees],
    [admissionsContent, pristine.admissionsContent, admissions]
  ];

  for (const [target, original, source] of sources) {
    // Siempre se parte del contenido por defecto: así se puede cambiar de idioma en vivo.
    for (const category of Object.keys(original)) {
      target[category] = JSON.parse(JSON.stringify(original[category]));
    }

    if (!source || typeof source !== "object") continue;

    for (const [category, value] of Object.entries(source)) {
      if (target[category] && value && typeof value === "object") {
        target[category] = { ...target[category], ...value };
      }
    }
  }
}
