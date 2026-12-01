# Flujos

## 1. Estados

```mermaid
stateDiagram-v2
  [*] --> PREINSCRITO : formulario web o ventanilla
  PREINSCRITO --> INSCRITO : Control Escolar recibe documentos e inscribe
  PREINSCRITO --> CANCELADO : desiste / no aceptado / duplicado
  INSCRITO --> [*]
  CANCELADO --> [*]
```

Estatus del trámite (`INSCRIPCIONES_PERIODO.ESTATUS`): `PREINSCRITO`, `INSCRITO`, `CANCELADO`.
Etapa del aspirante (`ALUMNOS_EXPEDIENTE.ETAPA_PROCESO`), más detallada para la oficina: `Preinscrito / Ficha` → `Documentos completos` → `Presentó examen` → `Aceptado` → `Inscrito` (o `No aceptado`, `Desistió / baja`).

## 2. Nuevo ingreso en línea

```mermaid
sequenceDiagram
  actor P as Padre / aspirante
  participant F as Formulario web
  participant A as Apps Script
  participant H as Hoja
  P->>F: CURP, datos, tutor, salud, consentimiento
  F->>A: GET buscar?curp
  A->>H: ¿CURP con trámite en el periodo?
  alt Ya tiene ficha
    A-->>F: "Acude a ventanilla" (no se sobrescribe)
  else Nueva
    F->>A: GET disponibilidad
    P->>F: Elige cita
    F->>A: POST registro + cita (text/plain)
    A->>H: ALUMNOS_EXPEDIENTE + SALUD_EMERGENCIAS + CITAS_PREINSCRIPCION
    A->>H: INSCRIPCIONES_PERIODO (NUEVO_INGRESO, PREINSCRITO, FORMULARIO_WEB)
    A-->>F: Ficha + comprobante PDF + lista de documentos
  end
```

## 3. Reinscripción y reingreso en línea

```mermaid
flowchart TD
  A[CURP] --> B{¿Está en la matrícula de referencia?}
  B -- Sí --> C[Precarga mínima: nombre, semestre, carrera]
  B -- No --> D[Pide escuela de procedencia y subsistema]
  D --> E{Subsistema}
  E -- DGETI --> G
  E -- ESTATAL / OTRO --> F[Agrega 'Convalidación de estudios']
  E -- CONALEP --> X[Se remite a nuevo ingreso]
  F --> G{Trámite}
  C --> G
  G -- REINSCRIPCION --> H["Semestres según PERIODO_REINSCRIPCION<br/>-2: 2°, 4°, 6° · -1: 3°, 5°"]
  G -- REINGRESO --> I{"¿Baja temporal o >4 materias adeudadas (dato de la BD)?"}
  I -- Sí --> J[Bloqueo: acudir a Control Escolar]
  I -- No --> K[Un semestre 1°–6° + 'Historial académico original']
  H --> L[INSCRIPCIONES_PERIODO PREINSCRITO]
  K --> L
```

## 4. Ventanilla (app del personal)

Para quien no pudo sacar ficha en línea o necesita corregir su registro.

```mermaid
flowchart TD
  A[Personal escribe la CURP] --> B{¿Existe en la app?}
  B -- Sí --> R[Abre su registro]
  B -- No --> C{¿Existe en ALUMNOS_EXPEDIENTE?}
  C -- Sí --> D[Se trae a la app] --> R
  C -- No --> N["Registro nuevo: fecha de nacimiento, sexo y estado<br/>de nacimiento salen de la CURP"]
  N --> S[Guardar]
  R --> S
  S --> T{¿Ya tenía fila en la hoja?}
  T -- No --> U["Alta en ALUMNOS_EXPEDIENTE (ficha nueva,<br/>ESTATUS_VALIDACION = Capturado en ventanilla)<br/>+ INSCRIPCIONES_PERIODO PREINSCRITO, ORIGEN = VENTANILLA"]
  T -- Sí --> V[Correcciones regresan a la hoja al sincronizar]
```

## 5. Inscripción (Control Escolar)

```mermaid
sequenceDiagram
  actor CE as Control Escolar
  participant APP as App · Inscripciones / Ventanilla
  participant H as Hoja
  participant X as Expedientes (app + Drive)
  CE->>APP: Marca documentos entregados
  CE->>APP: Inscribir: número de control, grupo, turno, especialidad
  APP->>X: Crea expediente (datos personales, SISEEMS, tutor, documentos) y carpetas en Drive
  APP->>H: ALUMNOS_EXPEDIENTE: ETAPA_PROCESO = Inscrito, MATRICULA_NO_CONTROL, CARRERA_ASIGNADA, TURNO
  APP->>H: INSCRIPCIONES_PERIODO: ESTATUS = INSCRITO, FECHA_CONFIRMACION
  Note over X: Orientación, Psicopedagógico y Control Escolar<br/>ven el mismo expediente según sus permisos
```

Inscripción directa (portabilidad, reingreso, revalidación, repetidor): Control Escolar › Inscripción directa. Registra el movimiento, actualiza el padrón y escribe la fila `INSCRITO` en INSCRIPCIONES_PERIODO.

## 6. Exportación a SISEEMS

```mermaid
flowchart LR
  A["INSCRIPCIONES_PERIODO<br/>TIPO = NUEVO_INGRESO<br/>ESTATUS = INSCRITO<br/>PERIODO = PERIODO_NUEVO_INGRESO"] --> B[Une con ALUMNOS_EXPEDIENTE por CURP]
  B --> C[Carreras → CAT_CARRERAS.CLAVE_SISEEMS]
  C --> D{¿Obligatorios completos?}
  D -- Sí --> E["Archivo .xls, hoja TODOS, 22 columnas"]
  D -- No --> F["Lista 'Por completar'<br/>(REVISION_SISEEMS)"]
```

Disponible en dos lugares con las mismas reglas: menú *Servicios Escolares* de la hoja (`ExportarSISEEMS.gs`, deja .xlsx en Drive) y la pestaña *Exportar SISEEMS* de Inscripciones en la app (descarga .xls). Los reinscritos no se exportan: siguen en la matrícula oficial.
