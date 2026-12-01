# Arquitectura

## 1. Prototipo actual

```mermaid
flowchart LR
  subgraph Publico["Público (padres y aspirantes)"]
    F["Formulario web<br/>GitHub Pages<br/>index.html · app.js"]
  end
  subgraph Google["Google Workspace (cuenta de Servicios Escolares)"]
    AS["Apps Script /exec<br/>Codigo.gs · CitasYComprobante.gs<br/>PaqueteFormatos.gs · MatriculaPeriodo.gs<br/>ExportarSISEEMS.gs"]
    BD[("Google Sheets<br/>BD_SERVICIOS ESCOLARES")]
    DR[("Drive<br/>comprobantes, formatos,<br/>carpetas de expediente")]
    MO[("Matrícula oficial<br/>CBTIS190_AA_AA_N.xls")]
  end
  subgraph Interno["Personal (cuenta institucional)"]
    APP["App Servicios Escolares<br/>(artefacto en claude.ai)"]
    IDB[("Base interna de la app<br/>preinscripciones, expedientes,<br/>alumnos, movimientos…")]
  end
  SIS["SISEEMS<br/>(matrícula oficial DGETI)"]

  F -- "GET catalogos, documentos,<br/>disponibilidad, buscar" --> AS
  F -- "POST registro + cita<br/>(text/plain)" --> AS
  AS -- "lee/escribe por encabezado" --> BD
  AS -- "comprobante PDF" --> DR
  AS -- "importar matrícula de referencia" --> MO
  APP -- "Google Sheets (lee y escribe)" --> BD
  APP -- "Google Drive" --> DR
  APP <--> IDB
  APP -- ".xls layout TODOS" --> SIS
```

| Componente | Usuarios | Responsabilidad |
|---|---|---|
| Formulario web (GitHub Pages) | Padres, aspirantes, alumnos | Capturar todo lo necesario para el trámite (identificación, domicilio, datos SISEEMS, tutor, salud, consentimiento), apartar cita y descargar la ficha. Debe funcionar solo, para ahorrar trabajo en ventanilla. |
| Apps Script `/exec` | Formulario | API JSON: catálogos, lista de documentos (CONFIG_DOCUMENTOS/CONFIG_FORMATOS), disponibilidad de citas, guardar registro, comprobante PDF, alta en INSCRIPCIONES_PERIODO. Menú en la hoja para matrícula de referencia, cotejo y exportación SISEEMS. |
| Google Sheets | Todos (fuente de datos) | Base de datos del periodo de inscripciones. Cada pestaña es una tabla; las columnas se buscan por encabezado. |
| App Servicios Escolares | Jefatura, Control Escolar, Orientación, Psicopedagógico | Ventanilla (registro y corrección por CURP), Inscripciones (estatus, inscribir, expediente), Control Escolar (inscripción directa, bajas, estatus académico), expedientes compartidos, justificantes y documentos oficiales. |
| Base interna de la app | App | Datos de trabajo de las oficinas (expedientes, padrón, bajas, justificantes, casos). En el prototipo vive en el almacenamiento del artefacto; en el sistema final debe ser parte de la misma base relacional. |

### Fuente única por dato (prototipo)

| Dato | Fuente | Copias |
|---|---|---|
| Aspirante / alumno del periodo (identificación, domicilio, SISEEMS, tutor) | `ALUMNOS_EXPEDIENTE` | La app copia a `preinscripciones` para trabajar documentos; lo corregido en Ventanilla regresa a la hoja. |
| Trámite del periodo y su estatus | `INSCRIPCIONES_PERIODO` | — |
| Salud y emergencias | `SALUD_EMERGENCIAS` | La app solo la lee bajo demanda (no la guarda). |
| Matrícula oficial vigente | Archivo SISEEMS → `MATRICULA_REFERENCIA` (copia mínima) | Padrón de la app (`alumnos`). |
| Expediente del alumno inscrito | Base interna `expedientes` | Carpeta en Drive. |
| Documentos a entregar | `CONFIG_DOCUMENTOS`, `CONFIG_FORMATOS` | La app aún trae una lista propia para la casilla de documentos entregados (pendiente unificar). |

## 2. Arquitectura propuesta para el servidor de la escuela

```mermaid
flowchart LR
  subgraph DMZ["Internet"]
    WEB["Portal público<br/>(estático o SSR)"]
  end
  subgraph Servidor["Servidor de la escuela"]
    API["API REST<br/>autenticación + roles"]
    DB[("PostgreSQL")]
    FS[("Almacenamiento de archivos<br/>comprobantes, expedientes")]
    JOBS["Tareas programadas<br/>cotejo, exportación SISEEMS,<br/>respaldos"]
  end
  subgraph Intranet["Intranet / VPN"]
    ADM["App interna<br/>Ventanilla · Inscripciones ·<br/>Control Escolar · Expedientes"]
  end
  WEB -- "endpoints públicos mínimos" --> API
  ADM -- "endpoints internos (SSO institucional)" --> API
  API --> DB
  API --> FS
  JOBS --> DB
  JOBS -- ".xls SISEEMS" --> FS
```

Recomendaciones:

1. **Separar endpoints públicos e internos.** Los públicos solo: catálogos, documentos por trámite, disponibilidad, alta de trámite, consulta de ficha propia (por CURP + folio). Nunca devuelven salud ni la fila completa.
2. **Autenticación institucional** (Google Workspace o Microsoft 365 de la escuela) con roles: `JEFATURA`, `CONTROL_ESCOLAR`, `ORIENTACION`, `PSICOPEDAGOGICO`, `CONSULTA`. Permisos por sección del expediente (ver APP_SERVICIOS_ESCOLARES.md).
3. **Bitácora** de cada cambio de estatus y de cada corrección hecha en ventanilla (quién, cuándo, valor anterior y nuevo).
4. **Cifrado** en reposo de la tabla de salud y respaldo diario fuera del servidor.
5. **Migración**: cada pestaña de la hoja corresponde a una tabla del esquema propuesto; los encabezados son los nombres de columna (ver BASE_DE_DATOS.md §3).
