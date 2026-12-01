# Pendientes de la auditoría inicial (28/11/2026)

Orden de trabajo sugerido: bloque A → B → C → D.

## A. Privacidad (bloquea la publicación)
1. `doGet?action=buscar` regresa la fila completa del expediente y los datos de salud con solo una CURP. Debe regresar únicamente lo mínimo para precargar el formulario, sin datos de salud.
2. `doPost` sobrescribe un expediente existente con solo conocer la CURP. Opción elegida: _pendiente de decidir (A: solicitud pendiente de revisión / B: código por correo)_.
3. `guardarOActualizarAlumno_` reinicia `ESTATUS_VALIDACION` y `ESTATUS_DOCUMENTACION` cada vez que alguien reenvía el formulario, lo que borra la baja temporal capturada por el personal.
4. Los consentimientos se guardan como `'SÍ'` fijo. Hay que registrar lo que realmente envió el formulario, con fecha y versión del aviso. Además, falta la casilla de atención de emergencias.
5. `descargarComprobante` y `descargarFormatos` buscan solo por CURP o matrícula. Si se exponen a la página pública, aplica el mismo riesgo que en el punto 1. Se debe pedir CURP + número de ficha, o un token.

## B. Errores que rompen funciones
_Los puntos 6 a 10 se resolvieron en la rama `fix/bloque-b-integracion-gs`. Ahora también se valida en el servidor que la especialidad sea obligatoria y exista en `CAT_CARRERAS`._

6. **`siguienteSemestre_` no existe** en ningún archivo, por lo que `pf_datos_` falla en reinscripción y `descargarFormatos` no funciona. Debe usar la regla de semestres por periodo del CLAUDE.md.
7. **Las interfaces no coinciden.** `PaqueteFormatos.gs` usa `P.reins`, `P.nuevo` y `P.cicloNuevo`, pero `periodosVigentes_()` (en Codigo.gs) regresa `{nuevoIngreso:{periodo,ciclo}, reinscripcion:{…}}`. Por eso los formatos salen sin periodo ni ciclo.
8. **Citas y comprobante no están conectados a la API.** `getDisponibilidad`, `reservarCita` y `generarComprobante` se escribieron para `google.script.run` (llamadas desde una página servida por Apps Script). Con GitHub Pages hay que exponerlos como acciones de `doGet`/`doPost`. El comentario menciona `guardarPreinscripcion`, que ya no existe.
9. **Folio vs. número de ficha.** Codigo.gs usa `ID_ALUMNO` como folio y nunca genera `NO_FICHA`, pero el comprobante y los formatos usan `NO_FICHA`, así que el comprobante sale sin número. Hay que definir uno solo.
10. En `construirListaDocumentos_`, los formatos no se filtran por `CARRERAS`, así que el Acuerdo de Enfermería le aparece a todos. Además, la lógica de filtrado por carrera es distinta en Codigo.gs (subcadena) y en CitasYComprobante.gs (lista exacta). Hay que unificar con `cyc_documentosDe_` y `pf_plantillasDe_`.
11. `reservarCita` marca como "Cancelada" cualquier cita previa que ocupe lugar, incluidas las de estado `atendida`. Se pierde el historial de atención.
12. `PERIODO_ULTIMA_INSCRIPCION` siempre toma el periodo de reinscripción, incluso en nuevo ingreso.
13. Los IDs `ALU-` y `SAL-` se calculan por número de filas. Deben usar máximo + 1, como ya lo hace `CIT-`.
14. Regularidad en reingreso: el valor declarado por el alumno (siempre llega 0) prevalece sobre el de la BD. Debe prevalecer la BD.
15. `crearPlantillas()` borra todas las filas de `CONFIG_FORMATOS` y solo reescribe las 6 de origen. Cualquier formato agregado a mano se pierde si se vuelve a ejecutar.

## C. Robustez y seguridad técnica
_Los puntos 21 y 22 se resolvieron en el rediseño del formulario por pasos (rama `claude/project-thread-mw6o6i`). `action=catalogos` ahora regresa también `semestresReinscripcion`._

16. Sanear las entradas contra inyección de fórmulas (`= + - @`).
17. Validar en el servidor: formato de CURP, teléfonos de 10 dígitos, correos, lista cerrada de trámites y longitud máxima de los campos.
18. Escribir cada fila con un solo `setValues`, no celda por celda, para no rebasar el tiempo del bloqueo en temporada alta.
19. `generarComprobante` crea un Doc y un PDF nuevos en cada descarga. Hay que reutilizar el PDF existente si no cambiaron los datos.
20. Cuota de MailApp: una cuenta gmail.com tiene un límite diario bajo (alrededor de 100 destinatarios), y Workspace uno mayor. El error se ignora en silencio. Hay que registrar los envíos fallidos en la hoja.
21. Frontend: cambiar `innerHTML` con datos del usuario por `textContent` o escape.
22. Hay lógica duplicada: la lista de documentos está fija en `app.js` y las carreras en `index.html`. Deben cargarse con `action=documentos` y `action=catalogos`.

## D. Mejoras
_Los puntos 23 y 24 se resolvieron: el servidor deriva fecha de nacimiento, edad, sexo y entidad de la CURP (`datosDeCurp_`), y el formulario pide domicilio del alumno y del tutor y el promedio de secundaria._

23. Derivar fecha de nacimiento, sexo y entidad de nacimiento a partir de la CURP: las usan los formatos, pero el formulario no las captura.
24. Domicilio del alumno y del tutor, y promedio de secundaria: los formatos los usan, pero el formulario no los pide.
25. Usar `INSCRIPCIONES_PERIODO` para el semestre al que se inscribe, en lugar de `SEMESTRE_ACTUAL`. _Avance (01/12/2026): cada trámite ya se registra en `INSCRIPCIONES_PERIODO` (ver `MatriculaPeriodo.gs`); falta que los formatos tomen el semestre de ahí._
28. Exportar los nuevos ingresos `INSCRITO` al layout de SISEEMS (22 columnas: CCT, nombre, fecha de nacimiento, CURP, estado civil, claves INEGI de nacimiento y domicilio, colonia, calle, CP, teléfonos, correo, 3 opciones de carrera con clave SISEEMS y NSS). Requiere los campos nuevos del formulario y la columna `CLAVE_SISEEMS` en `CAT_CARRERAS`. _Avance (01/12/2026): hecho en `ExportarSISEEMS.gs`. Falta llenar `CLAVE_SISEEMS` y confirmar los códigos de estado civil distintos de SOLTERO = 1._
26. Mover `PF_CARPETA_PADRE` (ID de la carpeta de Drive) a `CONFIG_GENERAL`.
27. Revisar que la regla de "más de 4 materias adeudadas" en reingreso se presente como **atención presencial** y no como negativa de reinscripción. Los formatos citan la NCE 3.1, según la cual tener asignaturas por acreditar no impide reinscribirse. Validar el criterio con Control Escolar.

## Nota sobre el repositorio
El `index.html` que ya estaba en el repositorio (versión de un solo archivo, colores azul y verde, `?action=buscar&curp=`) es **anterior** a la versión de tres archivos (`index.html`, `styles.css`, `app.js`, que usa `clave=`). La base de trabajo es la versión de tres archivos; la anterior queda en el historial de git.
