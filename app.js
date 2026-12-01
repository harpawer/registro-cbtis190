const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxkudwSLSdjd8bLwRtnuv74i5w4v3HC4dGs1bc6UX9cDBTEpAWN1hr6dF0xXpCUh8MUOA/exec';

function normalizarTextoCURP(texto) {
  return String(texto || '')
    .trim()
    .toUpperCase()
    .replace(/Ñ/g, 'X')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z\s.]/g, '')
    .replace(/\s+/g, ' ');
}

function limpiarParticulasApellido(apellido) {
  const particulas = new Set([
    'DA', 'DAS', 'DE', 'DEL', 'DER', 'DI', 'DIE', 'DD',
    'EL', 'LA', 'LOS', 'LAS', 'LE', 'LES', 'MAC', 'MC', 'VAN', 'VON', 'Y'
  ]);
  const partes = normalizarTextoCURP(apellido).split(' ').filter(Boolean);
  for (let i = 0; i < partes.length; i++) {
    if (!particulas.has(partes[i])) return partes[i];
  }
  return partes[0] || '';
}

function obtenerDosLetrasPrimerApellido(apellidoPaterno) {
  const limpio = limpiarParticulasApellido(apellidoPaterno);
  if (!limpio) return '';
  const primeraLetra = limpio.charAt(0);
  const resto = limpio.slice(1);
  const matchVocal = resto.match(/[AEIOU]/);
  return primeraLetra + (matchVocal ? matchVocal[0] : 'X');
}

function obtenerLetraSegundoApellido(apellidoMaterno) {
  const limpio = limpiarParticulasApellido(apellidoMaterno);
  return limpio ? limpio.charAt(0) : 'X';
}

function obtenerInicialNombreCURP(nombres) {
  const ignorar = new Set(['MARIA', 'MA', 'MA.', 'JOSE', 'J', 'J.']);
  const partes = normalizarTextoCURP(nombres).split(' ').filter(Boolean);
  if (partes.length === 0) return '';
  if (partes.length > 1 && ignorar.has(partes[0])) {
    for (let i = 1; i < partes.length; i++) {
      if (!ignorar.has(partes[i])) return partes[i].charAt(0);
    }
  }
  return partes[0].charAt(0);
}

function evaluarConcordanciaCURP(curp, apellidoPaterno, apellidoMaterno, nombres) {
  const c = String(curp || '').trim().toUpperCase();
  if (c.length < 4 || (!apellidoPaterno && !nombres)) {
    return { estado: 'PENDIENTE', mostrar: false };
  }

  const curp4 = c.slice(0, 4);
  const curp2Pat = curp4.slice(0, 2);
  const curp1Mat = curp4.charAt(2);
  const curp1Nom = curp4.charAt(3);

  const pat2 = obtenerDosLetrasPrimerApellido(apellidoPaterno);
  const mat1 = obtenerLetraSegundoApellido(apellidoMaterno);
  const nom1 = obtenerInicialNombreCURP(nombres);
  const esperadoActual = pat2 + mat1 + nom1;

  const pat2Inv = obtenerDosLetrasPrimerApellido(apellidoMaterno);
  const mat1Inv = obtenerLetraSegundoApellido(apellidoPaterno);

  const partesNom = normalizarTextoCURP(nombres).split(' ').filter(Boolean);
  const nombresInv = partesNom.length >= 2
    ? [partesNom[1], partesNom[0], ...partesNom.slice(2)].join(' ')
    : '';
  const nom1Inv = nombresInv ? obtenerInicialNombreCURP(nombresInv) : nom1;

  const apellidosCoinciden = (curp2Pat === pat2) && (curp1Mat === mat1);
  const apellidosInvertidos = Boolean(apellidoMaterno) && (curp2Pat === pat2Inv) && (curp1Mat === mat1Inv);
  const nombreCoincide = (curp1Nom === nom1);
  const nombreInvertido = Boolean(nombresInv) && (curp1Nom === nom1Inv) && !nombreCoincide;

  if (apellidosCoinciden && nombreCoincide) {
    return { estado: 'CONCUERDA', mostrar: true, esOk: true, btnApellidos: false, btnNombres: false, mensaje: `Concordancia verificada (${curp4}).` };
  }
  if (apellidosInvertidos) {
    return { estado: 'APELLIDOS_INVERTIDOS', mostrar: true, esOk: false, btnApellidos: true, btnNombres: nombreInvertido, mensaje: `Los apellidos parecen invertidos respecto a la CURP ("${curp2Pat}${curp1Mat}"). Usa "Intercambiar Apellidos".` };
  }
  if (apellidosCoinciden && nombreInvertido) {
    return { estado: 'NOMBRES_INVERTIDOS', mostrar: true, esOk: false, btnApellidos: false, btnNombres: true, mensaje: `El orden de tus nombres no coincide con la 4ª letra de la CURP ("${curp1Nom}"). Usa "Invertir Nombres".` };
  }

  const hayDosApellidosDistintos =
    normalizarTextoCURP(apellidoPaterno) !== '' &&
    normalizarTextoCURP(apellidoMaterno) !== '' &&
    normalizarTextoCURP(apellidoPaterno) !== normalizarTextoCURP(apellidoMaterno);

  return {
    estado: 'NO_CONCUERDA',
    mostrar: true,
    esOk: false,
    btnApellidos: hayDosApellidosDistintos && !apellidosCoinciden,
    btnNombres: partesNom.length >= 2 && !nombreCoincide,
    mensaje: `La CURP inicia con "${curp4}", pero se esperaba "${esperadoActual}". Verifica apellidos y nombre(s).`
  };
}

/* ================== Estado y utilidades ================== */

const $ = (id) => document.getElementById(id);

const E = {
  tramite: '',
  carrera: '',
  semestres: [],
  tipoProcedencia: '',
  tieneBeca: '',
  estadoCivil: '',
  opcionesCarrera: [], // nuevo ingreso: hasta 3 especialidades en orden de preferencia
  estudioAqui: '',     // reingreso sin registro: SI / NO
  municipio: '',
  mismaDireccion: '',
  parentescoTutor: '',
  parentescoContacto2: '',
  parentescoContacto3: '',
  tipoSangre: '',
  institucionSalud: '',
  citaFecha: '',
  citaHorario: '',
  salud: {} // clave → { tiene: true/false, detalle: '' }
};

let catalogos = { carreras: [], secundarias: [], bachilleratos: [], becas: [], semestresReinscripcion: [], cargado: false };
let agenda = []; // [{fecha, etiqueta, horarios:[{horario, libres}]}]
let curpExisteEnBD = false;
let enMatricula = null; // datos mínimos de la matrícula oficial vigente (MATRICULA_REFERENCIA), si la CURP aparece

/** ¿El alumno ya es (o fue) de este plantel? Está en esta base o en la matrícula vigente. */
function esAlumnoConocido() { return curpExisteEnBD || Boolean(enMatricula); }
/** Solo un reingreso puede venir de otra escuela; la reinscripción es siempre de alumnos de aquí. */
function vieneDeOtraEscuela() { return E.tramite === 'REINGRESO' && !esAlumnoConocido() && E.estudioAqui === 'NO'; }
/** Especialidad de la matrícula, como aparece en el catálogo, o ''. */
function carreraDeMatricula() {
  if (!enMatricula || !enMatricula.CARRERA) return '';
  const k = normalizaTexto(enMatricula.CARRERA);
  return catalogos.carreras.find(c => normalizaTexto(c) === k) || '';
}
function normalizaTexto(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim(); }
let registroPrecargado = null;
let ultimaCurpBuscada = '';

const TRAMITES = [
  { valor: 'NUEVO_INGRESO', texto: 'Nuevo ingreso', sub: 'Entro a 1er semestre' },
  { valor: 'REINSCRIPCION', texto: 'Reinscripción', sub: 'Ya estudio aquí' },
  { valor: 'REINGRESO', texto: 'Reingreso', sub: 'Regreso después de una baja' }
];
const PROCEDENCIAS = [
  { valor: 'DGETI', texto: 'CBTis / CETis (DGETI)' },
  { valor: 'ESTATAL', texto: 'Escuela estatal' },
  { valor: 'OTRO_SUBSISTEMA', texto: 'Otro subsistema (CETMAR, CBTA…)' },
  { valor: 'CONALEP', texto: 'CONALEP' }
];
// CONALEP es un subsistema separado: sus alumnos entran por nuevo ingreso (lo valida también Codigo.gs).
const TEXTO_CONALEP = 'Los alumnos de CONALEP deben tramitar Nuevo ingreso.';
function vieneDeConalep() {
  if (!vieneDeOtraEscuela()) return false;
  return E.tipoProcedencia === 'CONALEP' || /CONALEP/.test(valorEscuela('bachilleratoSel', 'escuelaProcedencia'));
}
const PARENTESCOS = [
  { valor: 'MADRE', texto: 'Madre' },
  { valor: 'PADRE', texto: 'Padre' },
  { valor: 'TUTOR', texto: 'Tutor(a)' }
];
const PARENTESCOS_CONTACTO = [
  { valor: 'MADRE', texto: 'Madre' },
  { valor: 'PADRE', texto: 'Padre' },
  { valor: 'ABUELO(A)', texto: 'Abuelo(a)' },
  { valor: 'TIO(A)', texto: 'Tío(a)' },
  { valor: 'HERMANO(A)', texto: 'Hermano(a)' },
  { valor: 'OTRO FAMILIAR', texto: 'Otro familiar' },
  { valor: 'OTRO', texto: 'Otro adulto' }
];
const SANGRE = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(v => ({ valor: v, texto: v }))
  .concat([{ valor: 'DESCONOCIDO', texto: 'No sé' }]);
const INSTITUCIONES = [
  { valor: 'IMSS-BIENESTAR', texto: 'IMSS-Bienestar' },
  { valor: 'IMSS', texto: 'IMSS' },
  { valor: 'ISSSTE', texto: 'ISSSTE' },
  { valor: 'PEMEX / SEDENA / SEMAR', texto: 'PEMEX / SEDENA / SEMAR' },
  { valor: 'NINGUNA', texto: 'Ninguno' }
];
const PREGUNTAS_SALUD = [
  { clave: 'alergias', pregunta: '¿Tiene alguna alergia?', placeholder: '¿A qué?', ninguna: 'NINGUNA' },
  { clave: 'enfermedadesCronicas', pregunta: '¿Tiene alguna enfermedad crónica?', placeholder: '¿Cuál?', ninguna: 'NINGUNA' },
  { clave: 'medicamentosUsoRegular', pregunta: '¿Toma algún medicamento diario?', placeholder: '¿Cuál?', ninguna: 'NINGUNO' },
  { clave: 'restriccionesMedicas', pregunta: '¿Tiene alguna discapacidad o restricción médica?', placeholder: '¿Cuál?', ninguna: 'NINGUNA' }
];

const CURP_REGEX = /^[A-Z][AEIOUX][A-Z]{2}\d{6}[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z\d]\d$/;
const TEL_REGEX = /^\d{10}$/;
const CORREO_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function mayus(v) { return String(v || '').trim().replace(/\s+/g, ' ').toUpperCase(); }
function val(id) { return $(id).value.trim(); }
function mostrar(el, si) { el.classList.toggle('hidden', !si); }
function esReins() { return E.tramite === 'REINSCRIPCION' || E.tramite === 'REINGRESO'; }

/* ================== Botones de opción ================== */

/**
 * Dibuja un grupo de botones de opción. Los textos se insertan con textContent.
 * multiple=true permite elegir varios (se guarda un arreglo en E[grupo]).
 */
function dibujarOpciones(grupo, opciones, { multiple = false, alCambiar } = {}) {
  const cont = document.querySelector(`[data-grupo="${grupo}"]`);
  cont.replaceChildren();
  cont.setAttribute('role', multiple ? 'group' : 'radiogroup');
  opciones.forEach(op => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opcion';
    b.dataset.valor = op.valor;
    b.setAttribute('role', multiple ? 'checkbox' : 'radio');
    const t = document.createElement('span');
    t.className = 'opcion-texto';
    t.textContent = op.texto;
    b.appendChild(t);
    if (op.sub) {
      const s = document.createElement('span');
      s.className = 'opcion-sub';
      s.textContent = op.sub;
      b.appendChild(s);
    }
    b.addEventListener('click', () => {
      if (multiple) {
        const lista = new Set(E[grupo]);
        lista.has(op.valor) ? lista.delete(op.valor) : lista.add(op.valor);
        E[grupo] = opciones.map(o => o.valor).filter(v => lista.has(v));
      } else {
        E[grupo] = op.valor;
      }
      marcarOpciones(grupo);
      ocultarError();
      if (alCambiar) alCambiar(op.valor);
    });
    cont.appendChild(b);
  });
  marcarOpciones(grupo);
}

function marcarOpciones(grupo) {
  const actual = E[grupo];
  document.querySelectorAll(`[data-grupo="${grupo}"] .opcion`).forEach(b => {
    const sel = Array.isArray(actual) ? actual.includes(b.dataset.valor) : actual === b.dataset.valor;
    b.classList.toggle('activa', sel);
    b.setAttribute('aria-checked', sel ? 'true' : 'false');
  });
}

/* ================== Pasos ================== */

const PASOS = [
  { id: 'tramite', validar: () => E.tramite ? '' : 'Elige un trámite.' },
  { id: 'curp', validar: validarPasoCurp },
  { id: 'nombre', validar: validarPasoNombre },
  { id: 'escuela', validar: validarPasoEscuela },
  { id: 'contacto', validar: validarPasoContacto },
  { id: 'domicilio', validar: validarPasoDomicilio },
  { id: 'salud', validar: validarPasoSalud },
  { id: 'cita', visible: () => agenda.length > 0, validar: () => (E.citaFecha && E.citaHorario) ? '' : 'Elige día y horario.' },
  { id: 'revisar', validar: () => $('aceptoPrivacidad').checked ? '' : 'Marca la casilla del Aviso de Privacidad para enviar.' }
];

let pasoActual = 0;

function pasosVisibles() { return PASOS.filter(p => !p.visible || p.visible()); }

function irAPaso(indice) {
  const visibles = pasosVisibles();
  pasoActual = Math.max(0, Math.min(indice, visibles.length - 1));
  const paso = visibles[pasoActual];

  document.querySelectorAll('.paso').forEach(s => mostrar(s, s.dataset.paso === paso.id));
  ocultarError();
  mostrar($('btnAtras'), pasoActual > 0);
  $('btnSiguiente').textContent = paso.id === 'revisar' ? 'Enviar' : 'Siguiente';

  actualizarAvance();

  if (paso.id === 'escuela') {
    // Si ya se agotaron los reintentos, al volver a este paso se intenta otra vez.
    if (!catalogos.cargado && !cargandoCatalogos) { intentosCatalogos = 0; cargarCatalogos(); }
    prepararPasoEscuela();
  }
  if (paso.id === 'nombre') { actualizarValidacionCURP(); prepararMunicipioNacimiento(); }
  if (paso.id === 'domicilio' && E.municipio) prepararMunicipioVive();
  if (paso.id === 'contacto') actualizarTextoAutorizacion();
  if (paso.id === 'revisar') dibujarResumen();

  const seccion = document.querySelector(`.paso[data-paso="${paso.id}"]`);
  const primero = seccion.querySelector('input:not([type="checkbox"]), .opcion');
  if (primero && window.innerWidth > 700) primero.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function actualizarAvance() {
  const total = pasosVisibles().length;
  $('avanceTexto').textContent = `Paso ${pasoActual + 1} de ${total}`;
  $('avanceRelleno').style.width = `${Math.round(((pasoActual + 1) / total) * 100)}%`;
}

function mostrarError(texto) {
  const el = $('pasoError');
  el.textContent = texto;
  mostrar(el, true);
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

const TEXTO_FALLA = 'Ocurrió un error. Intenta de nuevo; si se repite, recarga la página.';
function ocultarError() { mostrar($('pasoError'), false); }

$('formExpediente').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const paso = pasosVisibles()[pasoActual];
    const error = await paso.validar();
    if (error) { mostrarError(error); return; }
    if (paso.id === 'revisar') { await enviar(); return; }
    irAPaso(pasoActual + 1);
  } catch (err) {
    console.error(err);
    mostrarError(TEXTO_FALLA); // la página nunca se queda quieta sin decir nada
  }
});

// Cualquier otra falla inesperada mientras se llena el formulario también se avisa.
window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  if (!$('formExpediente').classList.contains('hidden')) mostrarError(TEXTO_FALLA);
});

$('btnAtras').addEventListener('click', () => irAPaso(pasoActual - 1));

/* ================== Paso: trámite ================== */

dibujarOpciones('tramite', TRAMITES, {
  alCambiar: () => {
    E.semestres = [];
    E.tipoProcedencia = '';
    setTimeout(() => irAPaso(1), 150); // una sola elección: avanza solo
  }
});

/* ================== Paso: CURP ================== */

/*
 * Fecha de nacimiento, sexo y entidad a partir de la CURP.
 * La misma lógica está en Codigo.gs (datosDeCurp_), que es la que se guarda en la hoja.
 * Si cambias una, cambia la otra.
 */
const ENTIDADES_CURP = {
  AS: 'AGUASCALIENTES', BC: 'BAJA CALIFORNIA', BS: 'BAJA CALIFORNIA SUR', CC: 'CAMPECHE', CL: 'COAHUILA',
  CM: 'COLIMA', CS: 'CHIAPAS', CH: 'CHIHUAHUA', DF: 'CIUDAD DE MÉXICO', DG: 'DURANGO', GT: 'GUANAJUATO',
  GR: 'GUERRERO', HG: 'HIDALGO', JC: 'JALISCO', MC: 'ESTADO DE MÉXICO', MN: 'MICHOACÁN', MS: 'MORELOS',
  NT: 'NAYARIT', NL: 'NUEVO LEÓN', OC: 'OAXACA', PL: 'PUEBLA', QT: 'QUERÉTARO', QR: 'QUINTANA ROO',
  SP: 'SAN LUIS POTOSÍ', SL: 'SINALOA', SR: 'SONORA', TC: 'TABASCO', TS: 'TAMAULIPAS', TL: 'TLAXCALA',
  VZ: 'VERACRUZ', YN: 'YUCATÁN', ZS: 'ZACATECAS', NE: 'NACIDO(A) EN EL EXTRANJERO'
};
const SEXOS_CURP = { H: 'HOMBRE', M: 'MUJER', X: 'NO BINARIO' };

function datosDeCurp(curp) {
  const c = String(curp || '').toUpperCase();
  if (!CURP_REGEX.test(c)) return null;
  const siglo = /\d/.test(c.charAt(16)) ? 1900 : 2000;
  const anio = siglo + Number(c.slice(4, 6));
  const mes = Number(c.slice(6, 8));
  const dia = Number(c.slice(8, 10));
  const fecha = new Date(anio, mes - 1, dia);
  if (fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) return null; // fecha imposible (31 de febrero, mes 13…)
  return {
    fecha: `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${anio}`,
    sexo: SEXOS_CURP[c.charAt(10)] || '',
    entidad: ENTIDADES_CURP[c.slice(11, 13)] || ''
  };
}

function capitalizar(t) {
  const menores = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'en', 'y']);
  return String(t || '').toLowerCase().split(' ')
    .map((w, i) => (i > 0 && menores.has(w)) ? w : w.replace(/^(\(?)(\p{L})/u, (m, a, b) => a + b.toUpperCase()))
    .join(' ');
}

function mostrarDatosCurp() {
  const el = $('curpDatos');
  const d = datosDeCurp(elCurp.value);
  if (!d) { mostrar(el, false); return; }
  el.textContent = `Nació el ${d.fecha} · ${capitalizar(d.sexo)} · ${capitalizar(d.entidad)}`;
  mostrar(el, true);
}

const elCurp = $('curp');
const elPat = $('apellidoPaterno');
const elMat = $('apellidoMaterno');
const elNom = $('nombres');

elCurp.addEventListener('input', () => {
  elCurp.value = elCurp.value.toUpperCase().replace(/[^A-Z0-9Ñ]/g, '').replace(/Ñ/g, 'X');
  ocultarError();
  const nota = $('curpEstado');
  mostrarDatosCurp();
  if (elCurp.value.length === 18) {
    if (!CURP_REGEX.test(elCurp.value) || !datosDeCurp(elCurp.value)) {
      nota.className = 'nota err';
      nota.textContent = 'Esta CURP no tiene el formato correcto. Revísala.';
    } else {
      buscarRegistro(elCurp.value);
    }
  } else {
    mostrar(nota, false);
  }
});

let busquedaEnCurso = Promise.resolve();

function buscarRegistro(curp) {
  if (curp !== ultimaCurpBuscada) {
    ultimaCurpBuscada = curp;
    busquedaEnCurso = consultarRegistro_(curp);
  }
  return busquedaEnCurso;
}

async function consultarRegistro_(curp) {
  const nota = $('curpEstado');
  nota.className = 'nota';
  nota.textContent = 'Buscando…';

  curpExisteEnBD = false;
  enMatricula = null;
  registroPrecargado = null;
  try {
    const resp = await fetch(`${APPS_SCRIPT_URL}?action=buscar&clave=${encodeURIComponent(curp)}`);
    const json = await resp.json();
    if (elCurp.value !== curp) return; // el usuario la cambió mientras tanto
    enMatricula = (json.ok && json.data && json.data.matricula) || null;
    if (json.ok && json.data && json.data.encontrado) {
      const d = json.data;
      curpExisteEnBD = true;
      // Solo datos de identificación. No se usan datos de salud ni de contacto aunque vengan.
      registroPrecargado = {
        ID_ALUMNO: d.ID_ALUMNO || '',
        MATRICULA_NO_CONTROL: d.MATRICULA_NO_CONTROL || '',
        NOMBRE_SECUNDARIA_CAPTURADO: d.NOMBRE_SECUNDARIA_CAPTURADO || '',
        CARRERA_ASIGNADA: d.CARRERA_ASIGNADA || '',
        ESTATUS: `${d.ESTATUS_VALIDACION || ''} ${d.ESTATUS_DOCUMENTACION || ''}`.toUpperCase(),
        MATERIAS_ADEUDADAS: Number(d.MATERIAS_ADEUDADAS || 0),
        NO_FICHA: String(d.NO_FICHA || '').trim(),
        PERIODO_ULTIMA_INSCRIPCION: String(d.PERIODO_ULTIMA_INSCRIPCION || '').trim()
      };
      elPat.value = d.APELLIDO_PATERNO || elPat.value;
      elMat.value = d.APELLIDO_MATERNO || elMat.value;
      elNom.value = d.NOMBRE_S || elNom.value;
      if (!E.carrera && registroPrecargado.CARRERA_ASIGNADA) {
        const c = catalogos.carreras.find(x => mayus(x) === mayus(registroPrecargado.CARRERA_ASIGNADA));
        if (c) E.carrera = c;
      }
      nota.className = 'nota ok';
      nota.textContent = '✓ Ya tenemos tu registro. Llenamos tu nombre.';
    } else if (enMatricula) {
      // Alumno de la matrícula vigente: se llena su nombre (solo identificación)
      elPat.value = enMatricula.APELLIDO_PATERNO || elPat.value;
      elMat.value = enMatricula.APELLIDO_MATERNO || elMat.value;
      elNom.value = enMatricula.NOMBRE_S || elNom.value;
      nota.className = 'nota ok';
      nota.textContent = '✓ Te encontramos en la matrícula. Llenamos tu nombre.';
    } else if (E.tramite === 'REINSCRIPCION') {
      nota.className = 'nota aviso';
      nota.textContent = 'No encontramos esta CURP en la matrícula actual. Revisa que esté bien escrita. Si es correcta, puedes continuar y Control Escolar lo revisará.';
    } else {
      nota.className = 'nota ok';
      nota.textContent = '✓ CURP correcta.';
    }
  } catch (err) {
    nota.className = 'nota';
    nota.textContent = '✓ CURP correcta.';
  }
  verificarControlEscolar();
}

/**
 * ¿La CURP ya hizo este trámite? Misma regla que yaTieneTramite_ en Codigo.gs:
 * nuevo ingreso → ya existe el registro; reinscripción/reingreso → ya se registró en el periodo vigente.
 */
function yaTieneTramite() {
  const r = registroPrecargado;
  if (!r) return false;
  if (E.tramite === 'NUEVO_INGRESO') return true;
  return Boolean(catalogos.periodoReinscripcion) && r.PERIODO_ULTIMA_INSCRIPCION === catalogos.periodoReinscripcion;
}

function textoYaRegistrado(ficha) {
  return (ficha ? `Ya tienes la ficha ${ficha}. ` : 'Ya tienes un registro en este periodo. ') +
    'Para cualquier cambio acude a la Ventanilla de Servicios Escolares.';
}

/**
 * Bloqueos del paso de CURP:
 *   - ya tiene ficha o registro en este periodo → ventanilla (no se sobrescribe desde el formulario);
 *   - reingreso con baja temporal o más de 4 materias en la BD → Control Escolar.
 */
function verificarControlEscolar() {
  const caja = $('alertaControlEscolar');
  const r = registroPrecargado;
  if (yaTieneTramite()) {
    caja.textContent = textoYaRegistrado(r.NO_FICHA);
    mostrar(caja, true);
    mostrar($('curpEstado'), false);
    return false;
  }
  const bloqueo = E.tramite === 'REINGRESO' && r &&
    (r.ESTATUS.includes('BAJA TEMPORAL') || r.ESTATUS.includes('BAJA_TEMPORAL') || r.MATERIAS_ADEUDADAS > 4);
  if (bloqueo) {
    caja.textContent = 'Tu reingreso se atiende en persona. Acude a la Oficina de Control Escolar con tu CURP.';
  }
  mostrar(caja, Boolean(bloqueo));
  return !bloqueo;
}

async function validarPasoCurp() {
  const c = elCurp.value;
  if (c.length !== 18) return 'La CURP lleva 18 letras y números.';
  if (!CURP_REGEX.test(c) || !datosDeCurp(c)) return 'Esta CURP no tiene el formato correcto. Revísala.';
  await buscarRegistro(c); // espera la búsqueda si sigue en curso
  if (!verificarControlEscolar()) return yaTieneTramite() ? 'No es posible continuar en línea.' : 'No es posible continuar en línea. Acude a Control Escolar.';
  return '';
}

/* ================== Paso: nombre y concordancia CURP ================== */

function actualizarValidacionCURP() {
  const res = evaluarConcordanciaCURP(elCurp.value, elPat.value, elMat.value, elNom.value);
  const box = $('alertaCurpBox');
  if (!res.mostrar || !elPat.value.trim() || !elNom.value.trim()) { mostrar(box, false); return; }

  const curp4 = elCurp.value.slice(0, 4);
  const textos = {
    CONCUERDA: '✓ El nombre coincide con la CURP.',
    APELLIDOS_INVERTIDOS: 'Parece que los apellidos están al revés.',
    NOMBRES_INVERTIDOS: 'Parece que los nombres están en otro orden.',
    NO_CONCUERDA: `La CURP empieza con ${curp4}. Revisa que el nombre esté igual que en la CURP.`
  };
  mostrar(box, true);
  box.classList.toggle('ok', Boolean(res.esOk));
  $('alertaCurpTexto').textContent = textos[res.estado] || res.mensaje;
  mostrar($('btnIntercambiarApellidos'), res.btnApellidos);
  mostrar($('btnIntercambiarNombres'), res.btnNombres);
}

[elPat, elMat, elNom].forEach(el => el.addEventListener('input', actualizarValidacionCURP));

$('btnIntercambiarApellidos').addEventListener('click', () => {
  const tmp = elPat.value;
  elPat.value = elMat.value;
  elMat.value = tmp;
  actualizarValidacionCURP();
});

$('btnIntercambiarNombres').addEventListener('click', () => {
  const partes = elNom.value.trim().split(/\s+/);
  if (partes.length >= 2) {
    elNom.value = [partes[1], partes[0], ...partes.slice(2)].join(' ');
    actualizarValidacionCURP();
  }
});

function validarPasoNombre() {
  if (!elPat.value.trim()) return 'Escribe el primer apellido.';
  if (!elNom.value.trim()) return 'Escribe el nombre o nombres.';
  if (!E.estadoCivil) return 'Elige el estado civil.';
  if (!$('bloqueMunNac').classList.contains('hidden') && !valorEscuela('munNacSel', 'munNacOtro')) return 'Elige el municipio donde nació.';
  return ''; // la concordancia con la CURP solo avisa, no bloquea
}

/* ================== Paso: especialidad, semestre y procedencia ================== */

/** Nuevo ingreso: botones de especialidad con el orden de preferencia (1.ª, 2.ª, 3.ª). */
function dibujarOpcionesCarrera() {
  E.opcionesCarrera = E.opcionesCarrera.filter(c => catalogos.carreras.includes(c));
  const cont = document.querySelector('[data-grupo="carrera"]');
  cont.replaceChildren();
  cont.setAttribute('role', 'group');
  catalogos.carreras.forEach(c => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opcion';
    b.dataset.valor = c;
    const orden = document.createElement('span');
    orden.className = 'opcion-orden';
    const t = document.createElement('span');
    t.className = 'opcion-texto';
    t.textContent = c;
    b.append(orden, t);
    b.addEventListener('click', () => {
      const i = E.opcionesCarrera.indexOf(c);
      if (i >= 0) E.opcionesCarrera.splice(i, 1);
      else if (E.opcionesCarrera.length < 3) E.opcionesCarrera.push(c);
      ocultarError();
      marcarCarreras();
    });
    cont.appendChild(b);
  });
  marcarCarreras();
}
function marcarCarreras() {
  E.carrera = E.opcionesCarrera[0] || '';
  document.querySelectorAll('[data-grupo="carrera"] .opcion').forEach(b => {
    const i = E.opcionesCarrera.indexOf(b.dataset.valor);
    b.classList.toggle('activa', i >= 0);
    b.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false');
    b.querySelector('.opcion-orden').textContent = i >= 0 ? `${i + 1}.ª` : '';
  });
}

function prepararPasoEscuela() {
  // Especialidades desde CAT_CARRERAS
  const nota = $('notaCarrera');
  mostrar(nota, false);
  if (catalogos.carreras.length) {
    const deMatricula = E.tramite !== 'NUEVO_INGRESO' ? carreraDeMatricula() : '';
    if (E.tramite === 'NUEVO_INGRESO') {
      $('tituloCarrera').textContent = 'Elige 3 especialidades, en orden de preferencia';
      nota.textContent = 'Toca primero la que más te interesa. Para quitar una, tócala otra vez.';
      mostrar(nota, true);
      dibujarOpcionesCarrera();
    } else if (deMatricula) {
      // La especialidad de la matrícula prevalece: no se elige otra
      $('tituloCarrera').textContent = 'Especialidad';
      nota.textContent = 'Es la especialidad que tienes registrada en la matrícula.';
      mostrar(nota, true);
      E.carrera = deMatricula;
      dibujarOpciones('carrera', [{ valor: deMatricula, texto: deMatricula }]);
    } else {
      $('tituloCarrera').textContent = 'Especialidad';
      dibujarOpciones('carrera', catalogos.carreras.map(c => ({ valor: c, texto: c })));
    }
    mostrar($('carrerasError'), false);
  } else {
    document.querySelector('[data-grupo="carrera"]').replaceChildren();
    const fallo = intentosCatalogos >= MAX_INTENTOS_CATALOGOS && !cargandoCatalogos;
    $('carrerasError').className = fallo ? 'nota err' : 'nota';
    $('carrerasError').textContent = fallo
      ? 'No se pudieron cargar las especialidades. Revisa tu conexión y recarga la página.'
      : 'Cargando especialidades…';
    mostrar($('carrerasError'), true);
  }

  // Semestre
  const bloqueSem = $('bloqueSemestre');
  const errSem = $('semestresError');
  mostrar(errSem, false);
  if (E.tramite === 'REINSCRIPCION') {
    const lista = catalogos.semestresReinscripcion.map(n => `${n}°`);
    $('tituloSemestre').textContent = '¿A qué semestre te reinscribes?';
    dibujarOpciones('semestres', lista.map(s => ({ valor: s, texto: `${s} semestre` })), {
      alCambiar: (v) => { E.semestres = [v]; marcarOpciones('semestres'); }
    });
    // Con la matrícula se propone el semestre siguiente al que cursa
    const actual = enMatricula ? parseInt(String(enMatricula.SEMESTRE).replace(/\D/g, ''), 10) : 0;
    if (!E.semestres.length && actual && lista.includes(`${actual + 1}°`)) { E.semestres = [`${actual + 1}°`]; marcarOpciones('semestres'); }
    if (!lista.length) {
      errSem.textContent = 'La reinscripción en línea no está abierta. Acude a Servicios Escolares.';
      mostrar(errSem, true);
    }
    mostrar(bloqueSem, true);
  } else if (E.tramite === 'REINGRESO') {
    $('tituloSemestre').textContent = '¿A qué semestre te inscribes?';
    dibujarOpciones('semestres', ['1°', '2°', '3°', '4°', '5°', '6°'].map(s => ({ valor: s, texto: s })), {
      alCambiar: (v) => { E.semestres = [v]; marcarOpciones('semestres'); }
    });
    mostrar(bloqueSem, true);
  } else {
    E.semestres = ['1°'];
    mostrar(bloqueSem, false);
  }

  // Secundaria (nuevo ingreso) o procedencia (reinscripción / reingreso sin registro)
  const pideSecundaria = E.tramite === 'NUEVO_INGRESO';
  mostrar($('bloqueSecundaria'), pideSecundaria);
  if (pideSecundaria) llenarSelectorEscuela('secundariaSel', 'secundariaOtra', catalogos.secundarias.map(s => s.nombre), 'Elige tu secundaria');

  // Reingreso de alguien que no está en la base ni en la matrícula: ¿estudió aquí antes?
  const preguntaEstudio = E.tramite === 'REINGRESO' && !esAlumnoConocido();
  mostrar($('bloqueEstudioAqui'), preguntaEstudio);
  if (preguntaEstudio) {
    dibujarOpciones('estudioAqui', [{ valor: 'SI', texto: 'Sí' }, { valor: 'NO', texto: 'No, vengo de otra escuela' }], { alCambiar: prepararPasoEscuela });
  } else {
    E.estudioAqui = '';
  }
  const pideProcedencia = vieneDeOtraEscuela();
  mostrar($('bloqueProcedencia'), pideProcedencia);
  mostrar($('avisoConalep'), pideProcedencia && vieneDeConalep());
  if (pideProcedencia) {
    dibujarOpciones('tipoProcedencia', PROCEDENCIAS, { alCambiar: prepararBachilleratos });
    prepararBachilleratos();
  }

  // Beca
  dibujarOpciones('tieneBeca', [{ valor: 'NO', texto: 'No' }, { valor: 'SI', texto: 'Sí' }], { alCambiar: prepararBeca });
  prepararBeca();

}

function prepararBeca() {
  if (E.tieneBeca !== 'SI') {
    mostrar($('becaSel'), false);
    mostrar($('becaOtra'), false);
    return;
  }
  const nivel = E.tramite === 'NUEVO_INGRESO' ? 'SECUNDARIA' : 'BACHILLERATO';
  const becas = catalogos.becas.filter(b => !b.nivel || b.nivel === nivel).map(b => b.nombre);
  llenarSelectorEscuela('becaSel', 'becaOtra', becas, 'Elige tu beca');
}

/* Lista de escuelas con la opción "Otra" al final; solo con "Otra" se escribe el nombre. */
const OTRA = '__OTRA__';

function llenarSelectorEscuela(selId, inputId, nombres, textoInicial) {
  const sel = $(selId);
  const input = $(inputId);
  const previo = sel.value;
  sel.replaceChildren();
  if (!nombres.length) { // sin catálogo: se escribe directamente
    mostrar(sel, false);
    mostrar(input, true);
    return;
  }
  const agregar = (valor, texto) => {
    const op = document.createElement('option');
    op.value = valor;
    op.textContent = texto;
    sel.appendChild(op);
  };
  agregar('', textoInicial);
  nombres.forEach(n => agregar(n, n));
  agregar(OTRA, 'Otra (no está en la lista)');
  sel.value = (previo === OTRA || nombres.includes(previo)) ? previo : '';
  mostrar(sel, true);
  mostrar(input, sel.value === OTRA);
}

function valorEscuela(selId, inputId) {
  const sel = $(selId);
  if (sel.classList.contains('hidden') || sel.value === OTRA) return mayus(val(inputId));
  return mayus(sel.value);
}

[['secundariaSel', 'secundariaOtra'], ['bachilleratoSel', 'escuelaProcedencia'], ['becaSel', 'becaOtra']].forEach(([selId, inputId]) => {
  $(selId).addEventListener('change', () => {
    ocultarError();
    const otra = $(selId).value === OTRA;
    mostrar($(inputId), otra);
    if (otra) $(inputId).focus();
  });
});

function avisarConalep() { mostrar($('avisoConalep'), vieneDeConalep()); }
$('escuelaProcedencia').addEventListener('input', avisarConalep);
$('bachilleratoSel').addEventListener('change', avisarConalep);

$('btnCambiarNuevoIngreso').addEventListener('click', () => {
  E.tramite = 'NUEVO_INGRESO';
  E.tipoProcedencia = '';
  E.semestres = [];
  $('escuelaProcedencia').value = '';
  $('bachilleratoSel').value = '';
  marcarOpciones('tramite');
  mostrar($('avisoConalep'), false);
  // Con el nuevo trámite se revisa otra vez la CURP (por ejemplo, si ya tiene ficha).
  const pasoCurp = pasosVisibles().findIndex(p => p.id === 'curp');
  const pasoEscuela = pasosVisibles().findIndex(p => p.id === 'escuela');
  irAPaso(verificarControlEscolar() ? pasoEscuela : pasoCurp);
});

function prepararBachilleratos() {
  avisarConalep();
  const sel = $('bachilleratoSel');
  if (E.tipoProcedencia === 'CONALEP') { // no hay lista: se le pide cambiar a nuevo ingreso
    mostrar(sel, false);
    mostrar($('escuelaProcedencia'), false);
    return;
  }
  if (!E.tipoProcedencia) { // primero se elige el subsistema
    mostrar(sel, false);
    mostrar($('escuelaProcedencia'), false);
    return;
  }
  if (sel.dataset.subsistema !== E.tipoProcedencia) sel.value = ''; // cambió el subsistema
  sel.dataset.subsistema = E.tipoProcedencia;
  const nombres = catalogos.bachilleratos.filter(b => b.subsistema === E.tipoProcedencia).map(b => b.nombre);
  llenarSelectorEscuela('bachilleratoSel', 'escuelaProcedencia', nombres, 'Elige tu escuela');
}

function validarPasoEscuela() {
  if (E.tramite === 'NUEVO_INGRESO') {
    const faltan = Math.min(3, catalogos.carreras.length) - E.opcionesCarrera.length;
    if (faltan > 0) return E.opcionesCarrera.length ? `Elige ${faltan === 1 ? 'una especialidad más' : `${faltan} especialidades más`} (son 3 en orden de preferencia).` : 'Elige tus 3 especialidades en orden de preferencia.';
  }
  if (!E.carrera) return 'Elige tu especialidad.';
  if (E.tramite === 'REINGRESO' && !esAlumnoConocido() && !E.estudioAqui) return 'Contesta si estudiaste antes en el CBTis 190.';
  if (esReins() && !E.semestres.length) return 'Elige el semestre.';
  if (E.tramite === 'NUEVO_INGRESO') {
    if ($('secundariaSel').value === '' && !$('secundariaSel').classList.contains('hidden')) return 'Elige tu secundaria.';
    if (!valorEscuela('secundariaSel', 'secundariaOtra')) return 'Escribe el nombre de tu secundaria.';
    if (promedio() === null) return 'Escribe tu promedio de secundaria, de 6.0 a 10.0.';
  }
  if (vieneDeOtraEscuela()) {
    if (!E.tipoProcedencia) return 'Elige de qué tipo de escuela vienes.';
    if (vieneDeConalep()) return TEXTO_CONALEP;
    if ($('bachilleratoSel').value === '' && !$('bachilleratoSel').classList.contains('hidden')) return 'Elige tu escuela de procedencia.';
    if (!valorEscuela('bachilleratoSel', 'escuelaProcedencia')) return 'Escribe el nombre de tu escuela de procedencia.';
  }
  if (!E.tieneBeca) return 'Contesta si tienes alguna beca.';
  if (E.tieneBeca === 'SI') {
    if ($('becaSel').value === '' && !$('becaSel').classList.contains('hidden')) return 'Elige tu beca.';
    if (!valorEscuela('becaSel', 'becaOtra')) return 'Escribe el nombre de tu beca.';
  }
  return '';
}

/** Promedio de secundaria como número de 6.0 a 10.0 con un decimal, o null si no es válido. */
function promedio() {
  const t = val('promedio').replace(',', '.');
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n >= 6 && n <= 10 ? Math.round(n * 100) / 100 : null;
}

$('promedio').addEventListener('input', () => {
  const el = $('promedio');
  el.value = el.value.replace(/[^\d.,]/g, '').slice(0, 4);
});

/* ================== Paso: domicilio ================== */

/*
 * Catálogo INEGI (pestañas CAT_MUNICIPIOS y CAT_LOCALIDADES, ver CatalogoInegi.gs).
 * Las claves se piden al servidor por estado o por municipio y se guardan en memoria.
 * Si el catálogo no está cargado, se escribe el nombre y se guarda sin clave.
 */
const ESTADOS_INEGI = Object.keys(ENTIDADES_CURP).filter(k => k !== 'NE')
  .map((k, i) => ({ clave: String(i + 1).padStart(2, '0'), curp: k, nombre: ENTIDADES_CURP[k] }));
const VERACRUZ = '30';
const cacheInegi = {};

async function pedirInegi(clave, query) {
  if (!cacheInegi[clave]) {
    cacheInegi[clave] = fetch(`${APPS_SCRIPT_URL}?${new URLSearchParams(query)}`)
      .then(r => r.json())
      .then(j => (j.ok && (j.municipios || j.localidades)) || [])
      .catch(() => { delete cacheInegi[clave]; return []; });
  }
  return cacheInegi[clave];
}
const municipiosDe = (estado) => pedirInegi(`m${estado}`, { action: 'municipios', estado });
const localidadesDe = (estado, municipio) => pedirInegi(`l${estado}${municipio}`, { action: 'localidades', estado, municipio });

const normaliza = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

/** Llena un <select> con [{clave, nombre}] y la opción "Otra" al final. Sin lista, muestra el campo de texto. */
function llenarSelectorClaves(selId, inputId, lista, textoInicial, conOtra = true) {
  const sel = $(selId);
  const previo = sel.value;
  sel.replaceChildren();
  if (!lista.length) {
    mostrar(sel, false);
    mostrar($(inputId), true);
    return;
  }
  const agregar = (valor, texto) => {
    const op = document.createElement('option');
    op.value = valor;
    op.textContent = texto;
    sel.appendChild(op);
  };
  agregar('', textoInicial);
  lista.forEach(x => agregar(x.clave, capitalizar(x.nombre)));
  if (conOtra) agregar(OTRA, 'Otra (no está en la lista)');
  sel.value = (previo === OTRA || lista.some(x => x.clave === previo)) ? previo : '';
  mostrar(sel, true);
  mostrar($(inputId), sel.value === OTRA);
}

/** Clave elegida en un selector, o '' si se eligió "Otra" o no hay lista. */
function claveDe(selId) {
  const sel = $(selId);
  return (sel.classList.contains('hidden') || sel.value === OTRA) ? '' : sel.value;
}
/** Nombre elegido: el texto de la opción, o lo escrito en el campo "Otra". */
function nombreDe(selId, inputId) {
  const sel = $(selId);
  if (sel.classList.contains('hidden') || sel.value === OTRA) return mayus(val(inputId));
  return sel.value ? mayus(sel.options[sel.selectedIndex].textContent) : '';
}

[['munNacSel', 'munNacOtro'], ['localidadSel', 'localidadOtra']].forEach(([selId, inputId]) => {
  $(selId).addEventListener('change', () => {
    ocultarError();
    const otra = $(selId).value === OTRA;
    mostrar($(inputId), otra);
    if (otra) $(inputId).focus();
  });
});

/* ---- Estado civil y municipio de nacimiento (paso del nombre) ---- */

dibujarOpciones('estadoCivil', [
  { valor: 'SOLTERO', texto: 'Soltero(a)' },
  { valor: 'CASADO', texto: 'Casado(a)' },
  { valor: 'UNION_LIBRE', texto: 'Unión libre' },
  { valor: 'OTRO', texto: 'Otro' }
]);

function estadoNacimiento() {
  const e = ESTADOS_INEGI.find(x => x.curp === elCurp.value.slice(11, 13));
  return e ? e.clave : ''; // vacío: nació en el extranjero
}

async function prepararMunicipioNacimiento() {
  const estado = estadoNacimiento();
  mostrar($('bloqueMunNac'), Boolean(estado));
  if (!estado) return;
  const sel = $('munNacSel');
  if (sel.dataset.estado !== estado) { sel.value = ''; $('munNacOtro').value = ''; }
  sel.dataset.estado = estado;
  llenarSelectorClaves('munNacSel', 'munNacOtro', await municipiosDe(estado), 'Elige el municipio');
}

/* ---- Domicilio: municipio y localidad ---- */

const MUNICIPIOS = ['BOCA DEL RÍO', 'VERACRUZ', 'MEDELLÍN DE BRAVO', 'ALVARADO']
  .map(m => ({ valor: m, texto: capitalizar(m) }))
  .concat([{ valor: 'OTRO', texto: 'Otro' }]);

(function llenarEstados() {
  const sel = $('estadoViveSel');
  ESTADOS_INEGI.forEach(e => {
    const op = document.createElement('option');
    op.value = e.clave;
    op.textContent = capitalizar(e.nombre);
    sel.appendChild(op);
  });
  sel.value = VERACRUZ;
})();

let catalogoInegiListo = true; // false si el servidor no tiene CAT_MUNICIPIOS: se escribe el municipio
let municipiosVeracruz = [];    // para resolver la clave de los botones de municipio

dibujarOpciones('municipio', MUNICIPIOS, { alCambiar: prepararMunicipioVive });
$('estadoViveSel').addEventListener('change', () => { $('municipioViveSel').value = ''; prepararMunicipioVive(); });
$('municipioViveSel').addEventListener('change', () => { ocultarError(); prepararLocalidad(); });
$('municipioOtro').addEventListener('input', () => prepararLocalidad()); // sin catálogo: la localidad se escribe

async function prepararMunicipioVive() {
  const otro = E.municipio === 'OTRO';
  const estado = otro ? $('estadoViveSel').value : VERACRUZ;
  const lista = await municipiosDe(estado);
  catalogoInegiListo = lista.length > 0;
  mostrar($('bloqueMunOtro'), otro && catalogoInegiListo);
  mostrar($('municipioOtro'), otro && !catalogoInegiListo);
  if (otro && catalogoInegiListo) {
    const sel = $('municipioViveSel');
    const previo = sel.value;
    sel.replaceChildren();
    [{ clave: '', nombre: 'Elige el municipio' }].concat(lista).forEach(m => {
      const op = document.createElement('option');
      op.value = m.clave;
      op.textContent = m.clave ? capitalizar(m.nombre) : m.nombre;
      sel.appendChild(op);
    });
    sel.value = lista.some(m => m.clave === previo) ? previo : '';
  }
  prepararLocalidad();
}

/** {estado, clave, nombre} del municipio donde vive; clave vacía si no hay catálogo. */
function municipioVive() {
  if (E.municipio === 'OTRO') {
    if (!catalogoInegiListo) return { estado: '', clave: '', nombre: mayus(val('municipioOtro')) };
    const sel = $('municipioViveSel');
    return { estado: $('estadoViveSel').value, clave: sel.value, nombre: sel.value ? mayus(sel.options[sel.selectedIndex].textContent) : '' };
  }
  if (!E.municipio) return { estado: '', clave: '', nombre: '' };
  const m = municipiosVeracruz.find(x => normaliza(x.nombre) === normaliza(E.municipio));
  return { estado: VERACRUZ, clave: m ? m.clave : '', nombre: E.municipio };
}

async function prepararLocalidad() {
  municipiosVeracruz = await municipiosDe(VERACRUZ);
  const m = municipioVive();
  const bloque = $('bloqueLocalidad');
  if (!m.nombre) { mostrar(bloque, false); return; }
  mostrar(bloque, true);
  const lista = m.clave ? await localidadesDe(m.estado, m.clave) : [];
  const sel = $('localidadSel');
  const clave = `${m.estado}${m.clave}`;
  if (sel.dataset.municipio !== clave) { sel.value = ''; $('localidadOtra').value = ''; }
  sel.dataset.municipio = clave;
  llenarSelectorClaves('localidadSel', 'localidadOtra', lista, 'Elige la localidad');
  if (lista.length === 1) { sel.value = lista[0].clave; mostrar($('localidadOtra'), false); } // una sola: se elige sola
}

dibujarOpciones('mismaDireccion', [{ valor: 'SI', texto: 'Sí' }, { valor: 'NO', texto: 'No' }], {
  alCambiar: (v) => {
    mostrar($('direccionTutor'), v === 'NO');
    if (v === 'NO') $('direccionTutor').focus();
  }
});

$('cp').addEventListener('input', () => { $('cp').value = $('cp').value.replace(/\D/g, '').slice(0, 5); });
$('nss').addEventListener('input', () => { $('nss').value = $('nss').value.replace(/\D/g, '').slice(0, 11); });

function municipioEstado() {
  const m = municipioVive();
  if (E.municipio === 'OTRO' && !catalogoInegiListo) return m.nombre;
  const estado = ESTADOS_INEGI.find(e => e.clave === m.estado);
  return [m.nombre, estado ? estado.nombre : ''].filter(Boolean).join(', ');
}

function validarPasoDomicilio() {
  if (!val('calle')) return 'Escribe la calle y el número.';
  if (!val('colonia')) return 'Escribe la colonia o fraccionamiento.';
  if (!/^\d{5}$/.test(val('cp'))) return 'El código postal lleva 5 dígitos.';
  if (!E.municipio) return 'Elige el municipio.';
  if (E.municipio === 'OTRO' && !catalogoInegiListo && !val('municipioOtro')) return 'Escribe el municipio y el estado.';
  if (E.municipio === 'OTRO' && catalogoInegiListo && !$('municipioViveSel').value) return 'Elige el municipio.';
  if (!nombreDe('localidadSel', 'localidadOtra')) return 'Elige la localidad.';
  if (!E.mismaDireccion) return 'Contesta si el tutor vive en el mismo domicilio.';
  if (E.mismaDireccion === 'NO' && !val('direccionTutor')) return 'Escribe el domicilio del tutor.';
  return '';
}

/* ================== Paso: contacto ================== */

dibujarOpciones('parentescoTutor', PARENTESCOS);
dibujarOpciones('parentescoContacto2', PARENTESCOS_CONTACTO);
dibujarOpciones('parentescoContacto3', PARENTESCOS_CONTACTO);

// La casilla de autorización lleva los nombres que se van escribiendo.
function actualizarTextoAutorizacion() {
  const tutor = mayus(val('nombreTutor')) || 'la madre, padre o tutor';
  const c2 = mayus(val('contactoEmerg2Nombre')) || 'el contacto 2';
  const c3 = mayus(val('contactoEmerg3Nombre')) || 'el contacto 3';
  $('textoAutorizaContactos').textContent = `Yo, ${tutor}, autorizo a ${c2} y a ${c3} para que el plantel les llame y puedan recoger al alumno. ` +
    'También autorizo que, en una emergencia, el plantel dé la atención necesaria y avise a estos contactos.';
}
// Si cambia un nombre, la autorización se vuelve a marcar con los nombres nuevos.
['nombreTutor', 'contactoEmerg2Nombre', 'contactoEmerg3Nombre'].forEach(id => $(id).addEventListener('input', () => {
  $('autorizaContactos').checked = false;
  actualizarTextoAutorizacion();
}));
actualizarTextoAutorizacion();

// Mismo nombre aunque cambie el orden o los acentos (ej. "PÉREZ LÓPEZ ANA" = "ANA PEREZ LOPEZ").
function mismaPersona(a, b) {
  const p = t => normalizaTexto(t).split(' ').filter(Boolean).sort().join(' ');
  return Boolean(p(a)) && p(a) === p(b);
}

document.querySelectorAll('input.tel').forEach(el => el.addEventListener('input', () => {
  el.value = el.value.replace(/\D/g, '').slice(0, 10);
}));

function validarPasoContacto() {
  if (!TEL_REGEX.test(val('telAlumno'))) return 'El celular del alumno lleva 10 dígitos.';
  if (val('telCasa') && !TEL_REGEX.test(val('telCasa'))) return 'El teléfono de casa lleva 10 dígitos.';
  if (!CORREO_REGEX.test(val('correoAlumno'))) return 'Revisa el correo del alumno.';
  if (!E.parentescoTutor) return 'Contacto 1: elige si es madre, padre o tutor.';
  if (!val('nombreTutor')) return 'Contacto 1: escribe el nombre de la madre, padre o tutor.';
  if (!TEL_REGEX.test(val('telTutor'))) return 'Contacto 1: el celular lleva 10 dígitos.';
  if (val('correoTutor') && !CORREO_REGEX.test(val('correoTutor'))) return 'Revisa el correo del tutor.';
  for (const n of [2, 3]) {
    if (!E['parentescoContacto' + n]) return `Contacto ${n}: elige el parentesco.`;
    if (!val(`contactoEmerg${n}Nombre`)) return `Contacto ${n}: escribe el nombre completo.`;
    if (!TEL_REGEX.test(val(`contactoEmerg${n}Tel`))) return `Contacto ${n}: el celular lleva 10 dígitos.`;
  }
  const alumno = [elPat.value, elMat.value, elNom.value].join(' ');
  const contactos = [
    { n: 1, nombre: val('nombreTutor'), tel: val('telTutor') },
    { n: 2, nombre: val('contactoEmerg2Nombre'), tel: val('contactoEmerg2Tel') },
    { n: 3, nombre: val('contactoEmerg3Nombre'), tel: val('contactoEmerg3Tel') }
  ];
  for (const c of contactos) {
    if (mismaPersona(c.nombre, alumno)) return `Contacto ${c.n}: no puede ser el mismo alumno. Escribe a un adulto responsable.`;
    if (c.tel === val('telAlumno')) return `Contacto ${c.n}: el celular no puede ser el mismo que el del alumno.`;
  }
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
    if (mismaPersona(contactos[i].nombre, contactos[j].nombre)) return `Los contactos ${i + 1} y ${j + 1} son la misma persona. Escribe 3 personas distintas.`;
    if (contactos[i].tel === contactos[j].tel) return `Los contactos ${i + 1} y ${j + 1} tienen el mismo celular. Cada contacto lleva su propio número.`;
  }
  if (!$('autorizaContactos').checked) return 'Marca la casilla para autorizar a los contactos 2 y 3.';
  return '';
}

/* ================== Paso: salud ================== */

dibujarOpciones('tipoSangre', SANGRE);
dibujarOpciones('institucionSalud', INSTITUCIONES);

(function dibujarPreguntasSalud() {
  const cont = $('preguntasSalud');
  PREGUNTAS_SALUD.forEach(p => {
    E.salud[p.clave] = { tiene: null, detalle: '' };
    const caja = document.createElement('div');
    caja.className = 'pregunta-si-no';

    const titulo = document.createElement('h3');
    titulo.textContent = p.pregunta;

    const grupo = document.createElement('div');
    grupo.className = 'opciones opciones-chicas';
    grupo.dataset.grupo = `salud_${p.clave}`;

    const detalle = document.createElement('input');
    detalle.type = 'text';
    detalle.className = 'mayus espacio-arriba hidden';
    detalle.placeholder = p.placeholder;
    detalle.autocomplete = 'off';
    detalle.addEventListener('input', () => { E.salud[p.clave].detalle = detalle.value; });

    caja.append(titulo, grupo, detalle);
    cont.appendChild(caja);

    E[`salud_${p.clave}`] = '';
    dibujarOpciones(`salud_${p.clave}`, [{ valor: 'NO', texto: 'No' }, { valor: 'SI', texto: 'Sí' }], {
      alCambiar: (v) => {
        E.salud[p.clave].tiene = v === 'SI';
        mostrar(detalle, v === 'SI');
        if (v === 'SI') detalle.focus();
      }
    });
  });
})();

function validarPasoSalud() {
  if (!E.tipoSangre) return 'Elige el tipo de sangre (o "No sé").';
  if (!E.institucionSalud) return 'Elige el servicio médico.';
  for (const p of PREGUNTAS_SALUD) {
    const r = E.salud[p.clave];
    if (r.tiene === null) return `Contesta: ${p.pregunta}`;
    if (r.tiene && !r.detalle.trim()) return `Escribe cuál: ${p.pregunta}`;
  }
  if (val('nss') && !/^\d{11}$/.test(val('nss'))) return 'El NSS lleva 11 dígitos.';
  return '';
}

function valorSalud(p) {
  const r = E.salud[p.clave];
  return r.tiene ? mayus(r.detalle) : p.ninguna;
}

/* ================== Paso: cita ================== */

function dibujarAgenda() {
  dibujarOpciones('citaFecha', agenda.map(d => ({ valor: d.fecha, texto: d.etiqueta || d.fecha })), {
    alCambiar: (fecha) => {
      E.citaHorario = '';
      const dia = agenda.find(d => d.fecha === fecha);
      dibujarOpciones('citaHorario', (dia ? dia.horarios : []).map(h => ({
        valor: h.horario,
        texto: h.horario,
        sub: `${h.libres} ${h.libres === 1 ? 'lugar' : 'lugares'}`
      })));
      mostrar($('bloqueHorario'), true);
    }
  });
}

/* ================== Paso: revisar ================== */

function textoDe(lista, valor) {
  const o = lista.find(x => x.valor === valor);
  return o ? o.texto : valor;
}

function dibujarResumen() {
  const filas = [
    ['Trámite', textoDe(TRAMITES, E.tramite)],
    ['CURP', elCurp.value],
    ['Alumno', mayus([elPat.value, elMat.value, elNom.value].filter(Boolean).join(' '))],
    ...(E.tramite === 'NUEVO_INGRESO'
      ? [['Especialidades', E.opcionesCarrera.map((c, i) => `${i + 1}.ª ${c}`).join(' · ')]]
      : [['Especialidad', E.carrera]]),
    ['Semestre', E.semestres.join(', ')],
    ...(E.tramite === 'NUEVO_INGRESO' ? [['Promedio', String(promedio() ?? '')]] : []),
    ['Beca', E.tieneBeca === 'SI' ? valorEscuela('becaSel', 'becaOtra') : 'No'],
    ['Contacto 1 (tutor)', `${mayus(val('nombreTutor'))} · ${val('telTutor')}`],
    ['Contacto 2', `${mayus(val('contactoEmerg2Nombre'))} · ${val('contactoEmerg2Tel')}`],
    ['Contacto 3', `${mayus(val('contactoEmerg3Nombre'))} · ${val('contactoEmerg3Tel')}`],
    ['Domicilio', [mayus(val('calle')), mayus(val('colonia')), val('cp'), nombreDe('localidadSel', 'localidadOtra'), municipioEstado()].filter(Boolean).join(', ')],
    ['Tipo de sangre', textoDe(SANGRE, E.tipoSangre)]
  ];
  if (E.citaFecha) {
    const dia = agenda.find(d => d.fecha === E.citaFecha);
    filas.push(['Cita', `${dia ? dia.etiqueta : E.citaFecha}, ${E.citaHorario}`]);
  }
  const dl = $('resumen');
  dl.replaceChildren();
  filas.forEach(([k, v]) => {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v || '—';
    dl.append(dt, dd);
  });
}

/* ================== Envío ================== */

function construirPayload() {
  const procedencia = E.tramite === 'NUEVO_INGRESO'
    ? valorEscuela('secundariaSel', 'secundariaOtra')
    : vieneDeOtraEscuela()
      ? valorEscuela('bachilleratoSel', 'escuelaProcedencia')
      : (registroPrecargado ? registroPrecargado.NOMBRE_SECUNDARIA_CAPTURADO || '' : '');

  const payload = {
    tramite: E.tramite,
    etapaProceso: E.tramite === 'NUEVO_INGRESO' ? 'Preinscrito / Ficha' : 'Inscrito',
    matricula: registroPrecargado ? String(registroPrecargado.MATRICULA_NO_CONTROL || '').toUpperCase() : '',
    curp: elCurp.value,
    semestresDestino: E.semestres,
    semestreDestino: E.semestres.join(', '),
    // materiasAdeudadas y bajaTemporal no se envían: el servidor usa el dato de la BD.
    escuelaProcedencia: procedencia,
    tipoProcedencia: vieneDeOtraEscuela() ? E.tipoProcedencia : '',
    estudioAqui: E.tramite === 'REINGRESO' ? (esAlumnoConocido() || E.estudioAqui === 'SI') : null,
    idSecundaria: E.tramite === 'NUEVO_INGRESO'
      ? ((catalogos.secundarias.find(s => s.nombre === $('secundariaSel').value) || {}).id || '')
      : '',
    promedioSecundaria: E.tramite === 'NUEVO_INGRESO' ? promedio() : '',
    calleNumero: mayus(val('calle')),
    coloniaFracc: mayus(val('colonia')),
    cpMunicipioEstado: `${val('cp')}, ${municipioEstado()}`,
    // Datos para SISEEMS (claves INEGI; el servidor las valida contra su catálogo)
    estadoCivil: E.estadoCivil,
    claveMunicipioNac: estadoNacimiento() ? claveDe('munNacSel') : '',
    municipioNacimiento: estadoNacimiento() ? nombreDe('munNacSel', 'munNacOtro') : '',
    claveEstadoVive: municipioVive().estado,
    claveMunicipioVive: municipioVive().clave,
    municipioVive: municipioVive().nombre,
    claveLocalidadVive: claveDe('localidadSel'),
    localidadVive: nombreDe('localidadSel', 'localidadOtra'),
    cp: val('cp'),
    telCasa: val('telCasa'),
    nss: val('nss'),
    mismaDireccionTutor: E.mismaDireccion === 'SI',
    direccionTutor: E.mismaDireccion === 'NO' ? mayus(val('direccionTutor')) : '',
    tieneBeca: E.tieneBeca === 'SI',
    nombreBeca: E.tieneBeca === 'SI' ? valorEscuela('becaSel', 'becaOtra') : '',
    carreraAsignada: E.tramite === 'NUEVO_INGRESO' ? '' : E.carrera, // nuevo ingreso: la asigna Control Escolar
    opcionCarrera1: E.carrera,
    opcionCarrera2: E.tramite === 'NUEVO_INGRESO' ? (E.opcionesCarrera[1] || '') : '',
    opcionCarrera3: E.tramite === 'NUEVO_INGRESO' ? (E.opcionesCarrera[2] || '') : '',
    matricula: enMatricula ? String(enMatricula.MATRICULA || '') : (registroPrecargado ? String(registroPrecargado.MATRICULA_NO_CONTROL || '').toUpperCase() : ''),
    apellidoPaterno: mayus(elPat.value),
    apellidoMaterno: mayus(elMat.value),
    nombres: mayus(elNom.value),
    correoAlumno: val('correoAlumno').toLowerCase(),
    telAlumno: val('telAlumno'),
    nombreTutor: mayus(val('nombreTutor')),
    parentescoTutor: E.parentescoTutor,
    telTutor: val('telTutor'),
    correoTutor: val('correoTutor').toLowerCase(),
    contactoEmerg2Nombre: mayus(val('contactoEmerg2Nombre')),
    contactoEmerg2Parentesco: E.parentescoContacto2,
    contactoEmerg2Tel: val('contactoEmerg2Tel'),
    contactoEmerg3Nombre: mayus(val('contactoEmerg3Nombre')),
    contactoEmerg3Parentesco: E.parentescoContacto3,
    contactoEmerg3Tel: val('contactoEmerg3Tel'),
    // Lo que marcó el tutor: autoriza a los contactos 2 y 3 y la atención de emergencia
    autorizaContactos: { marcada: $('autorizaContactos').checked, texto: $('textoAutorizaContactos').textContent, fechaHora: new Date().toISOString() },
    tipoSangre: E.tipoSangre,
    institucionSalud: E.institucionSalud,
    noAfiliacion: mayus(val('noAfiliacion')) || val('nss') || 'NO TIENE',
    hospitalAlterno: mayus(val('hospitalAlterno')) || 'NINGUNO',
    // Lo que realmente marcó el usuario (pendiente de guardarse en el servidor, bloque A.4)
    consentimiento: { privacidad: $('aceptoPrivacidad').checked, fechaHora: new Date().toISOString() }
  };
  PREGUNTAS_SALUD.forEach(p => { payload[p.clave] = valorSalud(p); });
  if (E.citaFecha && E.citaHorario) payload.cita = { fecha: E.citaFecha, horario: E.citaHorario };
  return payload;
}

const ESPERA_MAXIMA_MS = 120000; // el comprobante en PDF tarda entre 20 y 60 segundos

async function enviar() {
  const btn = $('btnSiguiente');
  const aviso = $('enviandoAviso');
  btn.disabled = true;
  btn.textContent = 'Enviando…';
  mostrar($('btnAtras'), false);
  ocultarError();
  aviso.textContent = 'Guardando tu registro y preparando tu comprobante. Puede tardar hasta un minuto. No cierres esta página.';
  mostrar(aviso, true);
  aviso.scrollIntoView({ block: 'center', behavior: 'smooth' });

  const control = new AbortController();
  const limite = setTimeout(() => control.abort(), ESPERA_MAXIMA_MS);
  try {
    let res;
    try {
      const resp = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // evita la verificación previa de CORS
        body: JSON.stringify(construirPayload()),
        signal: control.signal
      });
      res = await resp.json();
    } catch (err) {
      // Sin respuesta: puede que el registro sí se haya guardado. Se revisa antes de pedir que reenvíe.
      const ficha = await fichaGuardada();
      if (ficha !== null) {
        await mostrarFinal({ ok: true, noFicha: ficha, comprobante: { error: 'sin respuesta' } });
        return;
      }
      mostrarError(control.signal.aborted
        ? 'El servidor tardó demasiado en responder. Intenta de nuevo en unos minutos.'
        : 'Sin conexión. Revisa tu internet e intenta de nuevo.');
      return;
    }
    if (res.ok) {
      await mostrarFinal(res);
    } else {
      mostrarError(res.mensaje || 'No se pudo guardar. Intenta de nuevo.');
    }
  } catch (err) {
    console.error(err);
    mostrarError(TEXTO_FALLA);
  } finally {
    clearTimeout(limite);
    mostrar(aviso, false);
    btn.disabled = false;
    btn.textContent = 'Enviar';
    mostrar($('btnAtras'), !$('formExpediente').classList.contains('hidden'));
  }
}

/**
 * Después de un envío sin respuesta: ¿quedó guardado? Regresa el número de ficha ('' si no tiene)
 * o null si no hay registro de este trámite. Solo se usa NO_FICHA y el periodo de la respuesta.
 */
async function fichaGuardada() {
  try {
    const resp = await fetch(`${APPS_SCRIPT_URL}?action=buscar&clave=${encodeURIComponent(elCurp.value)}`);
    const json = await resp.json();
    const d = json.ok && json.data;
    if (!d || !d.encontrado) return null;
    const periodo = String(d.PERIODO_ULTIMA_INSCRIPCION || '').trim();
    const guardado = E.tramite === 'NUEVO_INGRESO'
      ? !curpExisteEnBD // antes de enviar no existía y ahora sí
      : Boolean(catalogos.periodoReinscripcion) && periodo === catalogos.periodoReinscripcion;
    return guardado ? String(d.NO_FICHA || '').trim() : null;
  } catch (err) {
    return null;
  }
}

async function mostrarFinal(res) {
  const comp = res.comprobante || {};
  $('noFicha').textContent = res.noFicha || comp.folio || res.idAlumno || '';

  const mensajes = [];
  if (comp.enviadoA) mensajes.push(`También lo enviamos a ${comp.enviadoA}.`);
  if (res.avisoCita) mensajes.push(`No se pudo apartar la cita: ${res.avisoCita}`);
  if (comp.error === 'sin respuesta') mensajes.push('Tu registro sí quedó guardado, pero no pudimos descargar el comprobante en PDF. Imprime esta página o pídelo en ventanilla.');
  else if (comp.error) mensajes.push('El comprobante en PDF no está listo; puedes imprimir esta página.');
  $('mensajeFinal').textContent = mensajes.join(' ');
  mostrar($('mensajeFinal'), mensajes.length > 0);

  const cita = comp.cita || res.cita;
  if (cita) {
    const dia = agenda.find(d => d.fecha === cita.fecha);
    $('citaFinal').textContent = `Tu cita: ${cita.etiqueta || (dia && dia.etiqueta) || cita.fecha}, ${cita.horario}.`;
  }
  mostrar($('citaFinal'), Boolean(cita));

  const btnPdf = $('btnPdf');
  let pdfListo = false;
  if (comp.pdfBase64) {
    try {
      const bytes = Uint8Array.from(atob(comp.pdfBase64), c => c.charCodeAt(0));
      btnPdf.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      btnPdf.download = comp.nombreArchivo || `Comprobante_${$('noFicha').textContent}.pdf`;
      pdfListo = true;
    } catch (err) {
      console.error(err);
      $('mensajeFinal').textContent = 'El comprobante en PDF no se pudo abrir; puedes imprimir esta página.';
      mostrar($('mensajeFinal'), true);
    }
  }
  mostrar(btnPdf, pdfListo);

  let docs = Array.isArray(res.documentos) ? res.documentos : [];
  if (!docs.length) docs = await pedirDocumentos();
  dibujarDocumentos(docs);

  mostrar($('formExpediente'), false);
  mostrar($('avance'), false);
  mostrar($('panelFinal'), true);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function pedirDocumentos() {
  const q = new URLSearchParams({
    action: 'documentos',
    tramite: E.tramite,
    carrera: E.carrera,
    tipoProcedencia: E.tipoProcedencia,
    otraEscuela: String(vieneDeOtraEscuela())
  });
  try {
    const json = await (await fetch(`${APPS_SCRIPT_URL}?${q}`)).json();
    return json.ok && Array.isArray(json.documentos) ? json.documentos : [];
  } catch (err) {
    return [];
  }
}

function dibujarDocumentos(docs) {
  const cont = $('listaDocumentos');
  cont.replaceChildren();
  if (!docs.length) {
    const p = document.createElement('p');
    p.className = 'nota';
    p.textContent = 'Consulta la lista de documentos en la Ventanilla de Servicios Escolares.';
    cont.appendChild(p);
    return;
  }
  docs.forEach(d => {
    const item = document.createElement('div');
    item.className = 'doc-item';

    const top = document.createElement('div');
    top.className = 'doc-item-top';
    const nombre = document.createElement(d.enlace ? 'a' : 'span');
    nombre.textContent = d.documento || '';
    if (d.enlace && /^https:\/\//i.test(d.enlace)) {
      nombre.href = d.enlace;
      nombre.target = '_blank';
      nombre.rel = 'noopener';
    }
    const meta = document.createElement('span');
    meta.className = 'doc-meta';
    const original = /^s[ií]/i.test(String(d.original || '')) ? 'Original y ' : '';
    meta.textContent = `${original}${d.copias || '0'} copia(s)`;
    top.append(nombre, meta);
    item.appendChild(top);

    if (d.especificaciones) {
      const esp = document.createElement('div');
      esp.className = 'doc-esp';
      esp.textContent = d.especificaciones;
      item.appendChild(esp);
    }
    cont.appendChild(item);
  });
}

$('btnImprimir').addEventListener('click', () => window.print());

/* ================== Arranque: catálogos y agenda ================== */

document.querySelectorAll('input').forEach(el => el.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); $('btnSiguiente').click(); }
}));

// Columna ACTIVO o ACTIVA: solo se ocultan las filas marcadas con NO.
const activo = (fila) => !/^no$/i.test(String(fila.ACTIVO || fila.ACTIVA || '').trim());

function nombreSecundaria(s) {
  return String(s.NOMBRE_OFICIAL_SECUNDARIA || s.NOMBRE_SECUNDARIA || s.NOMBRE || '').trim();
}

// La fila "OTRA" de CAT_SECUNDARIAS no se lista: la página ya agrega su propia opción "Otra".
const noEsOtra = (s) => String(s.CCT || '').trim().toUpperCase() !== 'OTRA' && !/^OTRA\b/i.test(nombreSecundaria(s));

// Si la carga de catálogos falla (por ejemplo, el servidor tarda en despertar), se reintenta sola.
const MAX_INTENTOS_CATALOGOS = 4;
let intentosCatalogos = 0;
let cargandoCatalogos = null;
function cargarCatalogos() {
  if (!cargandoCatalogos) {
    intentosCatalogos++;
    cargandoCatalogos = cargarCatalogos_().finally(() => {
      cargandoCatalogos = null;
      if (catalogos.cargado) return;
      if (intentosCatalogos < MAX_INTENTOS_CATALOGOS) setTimeout(cargarCatalogos, 2000 * intentosCatalogos);
      else if (pasosVisibles()[pasoActual].id === 'escuela') prepararPasoEscuela(); // muestra el aviso de falla
    });
  }
  return cargandoCatalogos;
}

async function cargarCatalogos_() {
  try {
    const json = await (await fetch(`${APPS_SCRIPT_URL}?action=catalogos`)).json();
    if (!json.ok) return;
    catalogos.carreras = (json.carreras || [])
      .filter(activo)
      .map(c => String(c.NOMBRE_CARRERA || '').trim().toUpperCase())
      .filter(Boolean);
    catalogos.semestresReinscripcion = Array.isArray(json.semestresReinscripcion) ? json.semestresReinscripcion : [];
    catalogos.secundarias = (json.secundarias || []).filter(activo).filter(noEsOtra)
      .map(s => ({ id: String(s.ID_SECUNDARIA || '').trim(), nombre: nombreSecundaria(s) }))
      .filter(s => s.nombre)
      .sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
    // NIVEL: SECUNDARIA (nuevo ingreso), BACHILLERATO (reinscripción y reingreso) o vacío (ambos)
    catalogos.becas = (json.becas || []).filter(activo)
      .map(b => ({ nombre: String(b.NOMBRE_BECA || '').trim(), nivel: String(b.NIVEL || '').trim().toUpperCase() }))
      .filter(b => b.nombre && !/^OTRA\b/i.test(b.nombre))
      .sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
    catalogos.bachilleratos = (json.bachilleratos || []).filter(activo).map(b => ({
      nombre: String(b.NOMBRE_ESCUELA || '').trim(),
      subsistema: String(b.SUBSISTEMA || '').trim().toUpperCase()
    })).filter(b => b.nombre).sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
    catalogos.periodoReinscripcion = String((json.periodos && json.periodos.reinscripcion && json.periodos.reinscripcion.periodo) || '').trim();
    catalogos.cargado = true;
    if (pasosVisibles()[pasoActual].id === 'escuela') prepararPasoEscuela();
  } catch (err) {
    /* se muestra el aviso en el paso de especialidad */
  }
}

async function cargarAgenda() {
  try {
    const json = await (await fetch(`${APPS_SCRIPT_URL}?action=disponibilidad`)).json();
    agenda = json.ok && Array.isArray(json.dias) ? json.dias.filter(d => d.horarios && d.horarios.length) : [];
  } catch (err) {
    agenda = [];
  }
  dibujarAgenda();
  actualizarAvance(); // el total de pasos cambia si hay o no agenda
}

irAPaso(0);
cargarCatalogos();
municipiosDe(VERACRUZ); // se adelanta la lista del domicilio
cargarAgenda();
