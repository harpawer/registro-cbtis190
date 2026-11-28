const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxm0W_lNP1fyDmFTKxpNKuZxxU1z7ucfEnVakoqu9V-P597MuCNiZJwSYlKc4aSBHfR/exec';

let curpExisteEnBD = false;
let registroPrecargado = null;
let ultimoComprobante = null;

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

const elTramite = document.getElementById('tramite');
const elCurp = document.getElementById('curp');
const elPat = document.getElementById('apellidoPaterno');
const elMat = document.getElementById('apellidoMaterno');
const elNom = document.getElementById('nombres');
const elTipoProc = document.getElementById('tipoProcedencia');
const elEscProc = document.getElementById('escuelaProcedencia');
const elCarrera = document.getElementById('carreraAsignada');

function obtenerSemestresSeleccionados() {
  const t = elTramite.value;
  if (t === 'REINGRESO') {
    return Array.from(document.querySelectorAll('input[name="semReingreso"]:checked')).map(c => c.value);
  }
  if (t === 'REINSCRIPCION') {
    return ['2°'];
  }
  return ['1°'];
}

function verificarRegularidadReingresoUI() {
  const alertaCE = document.getElementById('alertaControlEscolar');
  if (elTramite.value !== 'REINGRESO') {
    alertaCE.classList.add('hidden');
    alertaCE.textContent = '';
    return true;
  }

  const materias = Number(document.getElementById('materiasAdeudadas').value || 0);
  const bajaTemp = document.getElementById('bajaTemporal').value === 'SI';

  const estatusPrevio = registroPrecargado
    ? `${registroPrecargado.ESTATUS_VALIDACION || ''} ${registroPrecargado.ESTATUS_DOCUMENTACION || ''}`.toUpperCase()
    : '';
  const bajaEnBD = estatusPrevio.includes('BAJA TEMPORAL');

  if (bajaTemp || bajaEnBD || materias > 4) {
    const razones = [];
    if (bajaTemp || bajaEnBD) razones.push('baja temporal');
    if (materias > 4) razones.push(`${materias} materias adeudadas (máximo 4)`);

    alertaCE.textContent = `Atención: tu situación (${razones.join(' y ')}) requiere trámite presencial en la Oficina de Control Escolar. Acude directamente a Control Escolar para revisión de tu expediente.`;
    alertaCE.classList.remove('hidden');
    return false;
  }

  alertaCE.classList.add('hidden');
  alertaCE.textContent = '';
  return true;
}

function actualizarReglasTramiteYDocumentos() {
  const t = elTramite.value;
  const bloqueReing = document.getElementById('bloqueSemestreReingreso');
  const bloqueReinsc = document.getElementById('bloqueSemestreReinscripcion');
  const bloqueProc = document.getElementById('bloqueProcedencia');
  const notaExistente = document.getElementById('notaCurpExistente');

  bloqueReing.classList.toggle('hidden', t !== 'REINGRESO');
  bloqueReinsc.classList.toggle('hidden', t !== 'REINSCRIPCION');

  const esReinscOReing = (t === 'REINSCRIPCION' || t === 'REINGRESO');
  bloqueProc.classList.toggle('hidden', !esReinscOReing);

  if (esReinscOReing) {
    if (curpExisteEnBD) {
      elEscProc.disabled = true;
      elEscProc.required = false;
      notaExistente.classList.remove('hidden');
    } else {
      elEscProc.disabled = false;
      elEscProc.required = true;
      notaExistente.classList.add('hidden');
    }
  } else {
    elEscProc.disabled = false;
    elEscProc.required = false;
    notaExistente.classList.add('hidden');
  }

  verificarRegularidadReingresoUI();
  renderizarDocumentosLocales();
}

function obtenerDocumentosCalculados() {
  const t = elTramite.value;
  const tipoProc = elTipoProc.value;
  const carrera = elCarrera.value;

  const docs = [
    { documento: 'Acta de nacimiento', original: 'Sí', copias: '2', especificaciones: 'Legible y sin tachaduras.' },
    { documento: 'CURP actualizada', original: 'No', copias: '2', especificaciones: 'Impresión reciente.' },
    { documento: 'Comprobante de domicilio', original: 'No', copias: '1', especificaciones: 'No mayor a 3 meses.' },
    { documento: 'Fotografías tamaño infantil', original: 'Sí', copias: '4', especificaciones: 'Recientes, de frente, fondo blanco.' },
    { documento: 'INE del padre, madre o tutor', original: 'No', copias: '2', especificaciones: 'Por ambos lados en una sola hoja.' },
    { documento: 'Constancia NSS (IMSS)', original: 'No', copias: '2', especificaciones: 'Número de Seguridad Social vigente.' },
    { documento: 'Certificado médico', original: 'Sí', copias: '0', especificaciones: 'Expedido por institución de salud con tipo de sangre.' }
  ];

  if (t === 'NUEVO_INGRESO') {
    docs.splice(2, 0, {
      documento: 'Certificado de secundaria o constancia de terminación con calificaciones',
      original: 'Sí',
      copias: '2',
      especificaciones: 'Requisito de conclusión de secundaria.'
    });
  }

  if (t === 'REINGRESO') {
    docs.unshift({
      documento: 'Historial académico original',
      original: 'Sí',
      copias: '1',
      especificaciones: 'Obligatorio para reingreso.'
    });
  }

  if ((t === 'REINSCRIPCION' || t === 'REINGRESO') && !curpExisteEnBD && (tipoProc === 'ESTATAL' || tipoProc === 'OTRO_SUBSISTEMA')) {
    docs.unshift({
      documento: 'Convalidación de estudios',
      original: 'Sí',
      copias: '1',
      especificaciones: 'Obligatoria al provenir de escuela estatal o de otro subsistema.'
    });
  }

  if (carrera === 'ENFERMERÍA GENERAL') {
    docs.push({
      documento: 'Acuerdo general de la especialidad de Enfermería',
      original: 'Sí',
      copias: '1',
      especificaciones: 'Formato firmado de la especialidad.'
    });
  }

  return docs;
}

function renderizarDocumentosLocales(listaDesdeServidor) {
  const docs = Array.isArray(listaDesdeServidor) && listaDesdeServidor.length ? listaDesdeServidor : obtenerDocumentosCalculados();
  const cont = document.getElementById('listaDocumentos');
  cont.innerHTML = docs.map(d => `
    <div class="doc-item">
      <div class="doc-item-top">
        <span>${d.documento}</span>
        <span class="doc-meta">Original: ${d.original || 'No'} · Copias: ${d.copias || '0'}</span>
      </div>
      ${d.especificaciones ? `<div class="doc-esp">${d.especificaciones}</div>` : ''}
    </div>
  `).join('');
}

function actualizarFichaResumen(datosExtra) {
  const nombreOficial = [elPat.value, elMat.value, elNom.value].filter(Boolean).join(' ').trim().toUpperCase() || 'SIN CAPTURAR';
  const semestres = obtenerSemestresSeleccionados().join(', ') || 'No especificado';
  const info = {
    Folio: (datosExtra && datosExtra.folio) || 'PENDIENTE DE GUARDAR',
    CURP: elCurp.value.trim().toUpperCase() || 'SIN CAPTURAR',
    Alumno: nombreOficial,
    Trámite: elTramite.options[elTramite.selectedIndex].text,
    Semestre: semestres,
    Especialidad: elCarrera.value,
    Procedencia: curpExisteEnBD ? 'Registrado en BD del plantel' : (elEscProc.value.trim().toUpperCase() || 'No aplica'),
    'Tipo de sangre': document.getElementById('tipoSangre').value,
    Alergias: document.getElementById('alergias').value.trim().toUpperCase() || 'NINGUNA',
    Tutor: `${document.getElementById('nombreTutor').value.trim().toUpperCase() || 'SIN CAPTURAR'} (${document.getElementById('telTutor').value.trim() || 'Sin tel.'})`
  };

  document.getElementById('resumenFicha').innerHTML = Object.entries(info)
    .map(([k, v]) => `<div><strong>${k}:</strong> ${v}</div>`)
    .join('');
}

function actualizarValidacionCURP() {
  elCurp.value = elCurp.value.toUpperCase().replace(/\s+/g, '');
  const res = evaluarConcordanciaCURP(elCurp.value, elPat.value, elMat.value, elNom.value);
  const box = document.getElementById('alertaCurpBox');
  const txt = document.getElementById('alertaCurpTexto');
  const btnAp = document.getElementById('btnIntercambiarApellidos');
  const btnNm = document.getElementById('btnIntercambiarNombres');

  if (!res.mostrar) {
    box.classList.add('hidden');
    return;
  }

  box.classList.remove('hidden');
  box.classList.toggle('ok', Boolean(res.esOk));
  txt.textContent = res.mensaje;
  btnAp.classList.toggle('hidden', !res.btnApellidos);
  btnNm.classList.toggle('hidden', !res.btnNombres);
}

[elCurp, elPat, elMat, elNom].forEach(el => el.addEventListener('input', () => {
  actualizarValidacionCURP();
  actualizarFichaResumen();
}));

[elTramite, elTipoProc, elCarrera, elEscProc].forEach(el => el.addEventListener('change', () => {
  actualizarReglasTramiteYDocumentos();
  actualizarFichaResumen();
}));

document.getElementById('materiasAdeudadas').addEventListener('input', verificarRegularidadReingresoUI);
document.getElementById('bajaTemporal').addEventListener('change', verificarRegularidadReingresoUI);

document.querySelectorAll('input[name="semReingreso"]').forEach(chk => {
  chk.addEventListener('change', actualizarFichaResumen);
});

document.getElementById('btnIntercambiarApellidos').addEventListener('click', () => {
  const tmp = elPat.value;
  elPat.value = elMat.value;
  elMat.value = tmp;
  actualizarValidacionCURP();
  actualizarFichaResumen();
});

document.getElementById('btnIntercambiarNombres').addEventListener('click', () => {
  const partes = elNom.value.trim().split(/\s+/);
  if (partes.length >= 2) {
    elNom.value = [partes[1], partes[0], ...partes.slice(2)].join(' ');
    actualizarValidacionCURP();
    actualizarFichaResumen();
  }
});

document.getElementById('btnBuscar').addEventListener('click', async () => {
  const clave = document.getElementById('busquedaClave').value.trim().toUpperCase();
  const box = document.getElementById('estadoBusqueda');
  if (!clave) return;

  box.className = 'status-box';
  box.textContent = 'Consultando registro...';
  box.classList.remove('hidden');

  try {
    const resp = await fetch(`${APPS_SCRIPT_URL}?action=buscar&clave=${encodeURIComponent(clave)}`);
    const json = await resp.json();

    if (json.ok && json.data && json.data.encontrado) {
      const d = json.data;
      curpExisteEnBD = true;
      registroPrecargado = d;

      elCurp.value = d.CURP || clave;
      document.getElementById('matricula').value = d.MATRICULA_NO_CONTROL || '';
      elPat.value = d.APELLIDO_PATERNO || '';
      elMat.value = d.APELLIDO_MATERNO || '';
      elNom.value = d.NOMBRE_S || '';
      document.getElementById('correoAlumno').value = d.CORREO_ALUMNO || '';
      document.getElementById('telAlumno').value = d.TEL_ALUMNO_10D || '';
      document.getElementById('nombreTutor').value = d.NOMBRE_TUTOR_1 || '';
      document.getElementById('telTutor').value = d.TEL_TUTOR_1_10D || '';
      document.getElementById('correoTutor').value = d.CORREO_TUTOR_1 || '';
      if (d.NOMBRE_SECUNDARIA_CAPTURADO) {
        elEscProc.value = d.NOMBRE_SECUNDARIA_CAPTURADO;
      }

      if (d.salud) {
        document.getElementById('tipoSangre').value = d.salud.TIPO_SANGRE || 'DESCONOCIDO';
        document.getElementById('institucionSalud').value = d.salud.INSTITUCION_AFILIACION || 'IMSS-BIENESTAR';
        document.getElementById('noAfiliacion').value = d.salud.NO_AFILIACION || 'NO TIENE';
        document.getElementById('alergias').value = d.salud.ALERGIAS || 'NINGUNA';
        document.getElementById('enfermedadesCronicas').value = d.salud.ENFERMEDADES_CRONICAS || 'NINGUNA';
        document.getElementById('medicamentosUsoRegular').value = d.salud.MEDICAMENTOS_USO_REGULAR || 'NINGUNO';
        document.getElementById('restriccionesMedicas').value = d.salud.RESTRICCIONES_MEDICAS || 'NINGUNA';
        document.getElementById('hospitalAlterno').value = d.salud.HOSPITAL_ATENCION_ALTERNA || 'NINGUNO';
      }

      actualizarValidacionCURP();
      actualizarReglasTramiteYDocumentos();
      actualizarFichaResumen({ folio: d.ID_ALUMNO });

      box.className = 'status-box ok';
      box.textContent = `Registro encontrado (${d.ID_ALUMNO}). Datos precargados.`;
    } else {
      curpExisteEnBD = false;
      registroPrecargado = null;
      actualizarReglasTramiteYDocumentos();
      box.className = 'status-box ok';
      box.textContent = 'No se encontró registro previo con esa clave. Puedes capturar el expediente.';
    }
  } catch (err) {
    box.className = 'status-box err';
    box.textContent = 'No fue posible consultar en este momento. Puedes continuar con el llenado.';
  }
});

document.getElementById('formExpediente').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('mensajeFinal');
  const btn = document.getElementById('btnGuardar');

  if (!verificarRegularidadReingresoUI()) {
    msg.className = 'status-box err';
    msg.textContent = 'No es posible continuar en línea por estatus académico; acude a la Oficina de Control Escolar.';
    msg.classList.remove('hidden');
    return;
  }

  if (!document.getElementById('aceptoPrivacidad').checked) {
    msg.className = 'status-box err';
    msg.textContent = 'Debes aceptar el Aviso de Privacidad para guardar.';
    msg.classList.remove('hidden');
    return;
  }

  const curpVal = elCurp.value.trim().toUpperCase();
  if (curpVal.length !== 18) {
    msg.className = 'status-box err';
    msg.textContent = 'La CURP debe tener exactamente 18 caracteres.';
    msg.classList.remove('hidden');
    return;
  }

  const semestresSel = obtenerSemestresSeleccionados();
  if (elTramite.value === 'REINGRESO' && semestresSel.length === 0) {
    msg.className = 'status-box err';
    msg.textContent = 'Selecciona al menos un semestre al que te vas a inscribir en reingreso.';
    msg.classList.remove('hidden');
    return;
  }

  const payload = {
    tramite: elTramite.value,
    etapaProceso: elTramite.value === 'NUEVO_INGRESO' ? 'Preinscrito / Ficha' : 'Inscrito',
    matricula: document.getElementById('matricula').value.trim().toUpperCase(),
    curp: curpVal,
    semestresDestino: semestresSel,
    semestreDestino: semestresSel.join(', '),
    materiasAdeudadas: Number(document.getElementById('materiasAdeudadas').value || 0),
    bajaTemporal: document.getElementById('bajaTemporal').value === 'SI',
    escuelaProcedencia: curpExisteEnBD ? (registroPrecargado.NOMBRE_SECUNDARIA_CAPTURADO || '') : elEscProc.value.trim().toUpperCase(),
    tipoProcedencia: elTipoProc.value,
    carreraAsignada: elCarrera.value,
    opcionCarrera1: elCarrera.value,
    apellidoPaterno: elPat.value.trim().toUpperCase(),
    apellidoMaterno: elMat.value.trim().toUpperCase(),
    nombres: elNom.value.trim().toUpperCase(),
    correoAlumno: document.getElementById('correoAlumno').value.trim().toLowerCase(),
    telAlumno: document.getElementById('telAlumno').value.trim(),
    nombreTutor: document.getElementById('nombreTutor').value.trim().toUpperCase(),
    parentescoTutor: document.getElementById('parentescoTutor').value,
    telTutor: document.getElementById('telTutor').value.trim(),
    correoTutor: document.getElementById('correoTutor').value.trim().toLowerCase(),
    contactoEmerg2Nombre: document.getElementById('contactoEmerg2Nombre').value.trim().toUpperCase(),
    contactoEmerg2Tel: document.getElementById('contactoEmerg2Tel').value.trim(),
    tipoSangre: document.getElementById('tipoSangre').value,
    institucionSalud: document.getElementById('institucionSalud').value,
    noAfiliacion: document.getElementById('noAfiliacion').value.trim().toUpperCase() || 'NO TIENE',
    alergias: document.getElementById('alergias').value.trim().toUpperCase() || 'NINGUNA',
    enfermedadesCronicas: document.getElementById('enfermedadesCronicas').value.trim().toUpperCase() || 'NINGUNA',
    medicamentosUsoRegular: document.getElementById('medicamentosUsoRegular').value.trim().toUpperCase() || 'NINGUNO',
    restriccionesMedicas: document.getElementById('restriccionesMedicas').value.trim().toUpperCase() || 'NINGUNA',
    hospitalAlterno: document.getElementById('hospitalAlterno').value.trim().toUpperCase() || 'NINGUNO'
  };

  btn.disabled = true;
  btn.textContent = 'Guardando...';
  msg.classList.add('hidden');

  try {
    const resp = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const res = await resp.json();

    if (res.ok) {
      ultimoComprobante = res.comprobante || null;
      msg.className = 'status-box ok';
      msg.textContent = res.mensaje || 'Registro guardado correctamente.';
      actualizarFichaResumen({ folio: res.noFicha || res.idAlumno });
      renderizarDocumentosLocales(res.documentos);
      document.getElementById('panelComprobante').scrollIntoView({ behavior: 'smooth' });
    } else {
      msg.className = 'status-box err';
      msg.textContent = res.mensaje || 'No se pudo completar el registro.';
    }
  } catch (err) {
    msg.className = 'status-box err';
    msg.textContent = 'Error de conexión al guardar. Intenta nuevamente.';
  } finally {
    msg.classList.remove('hidden');
    btn.disabled = false;
    btn.textContent = 'Guardar Expediente y Datos Médicos';
  }
});

document.getElementById('btnVerFichaPrevia').addEventListener('click', () => {
  actualizarFichaResumen({ folio: ultimoComprobante ? ultimoComprobante.folio : 'VISTA PREVIA' });
  renderizarDocumentosLocales();
  document.getElementById('panelComprobante').scrollIntoView({ behavior: 'smooth' });
});

document.getElementById('btnImprimirFicha').addEventListener('click', () => {
  actualizarFichaResumen({ folio: ultimoComprobante ? ultimoComprobante.folio : 'VISTA PREVIA' });
  renderizarDocumentosLocales();
  window.print();
});

actualizarReglasTramiteYDocumentos();
actualizarFichaResumen();