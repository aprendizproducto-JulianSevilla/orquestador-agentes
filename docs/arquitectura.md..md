# Arquitectura del Orquestador de Agentes

Este documento describe la arquitectura interna del backend, el flujo de clonado y análisis estático, la coordinación de agentes y la ejecución de pruebas del proyecto **orquestador-agentes**.

---

## 1. Visión general

El sistema está compuesto por un **frontend** (Vite, puerto `5173`) y un **backend** en Node.js (puerto `8080`) que ejecuta auditorías de calidad sobre repositorios de GitHub o carpetas locales.

Flujo de alto nivel de una auditoría:

1. El usuario envía la URL de un repositorio de GitHub (o ruta local) desde el chat.
2. El backend valida la URL (`githubUrl.js` / `sourceTarget.js`).
3. **`cloner.js`** realiza un clonado superficial seguro en un directorio temporal local.
4. **`auditScope.js`** y **`analyzer.js`** filtran los archivos relevantes y ejecutan el análisis estático.
5. Los agentes evalúan requisitos, proponen mejoras y verifican pruebas automatizadas (QA).
6. **`executiveFailures.js`**, **`dictamen.js`** y **`pdf.js`** consolidan el veredicto (`APROBADO/PASS` o `REPROBADO/FAIL`) y generan el informe ejecutivo en pantalla y PDF.
7. El directorio temporal del clon se elimina al finalizar la sesión.

---

## 2. Clonado seguro de repositorios (`backend/src/scans/cloner.js`)

Los agentes **no navegan por la web libremente**. Todo el código se obtiene primero de forma controlada en el servidor:

* **Motor:** Utiliza `isomorphic-git` sobre HTTPS (consultando `info/refs` y `git-upload-pack`), sin depender de comandos de consola externos.
* **Descarga superficial (`depth: 1`):** Solo descarga el último commit de la rama seleccionada para reducir tiempo y consumo de disco.
* **Resolución automática de rama:** Si el usuario no indica una rama explícita, el clonador consulta la rama por defecto del remoto (`getRemoteInfo2`) antes de clonar (detectando automáticamente `main`, `master`, etc.).
* **Verificación post-clonado:** Tras descargar el repositorio, lee la rama activa (`currentBranch`, equivalente a `git rev-parse --abbrev-ref HEAD`) para registrarla en la sesión.
* **Carpetas locales:** Si el origen es una ruta local, copia el contenido al directorio temporal de trabajo en lugar de clonar.

---

## 3. Alcance y análisis estático (`backend/src/quality/auditScope.js`)

`auditScope.js` centraliza las reglas que deciden qué archivos son código auditable, cuáles son pruebas automatizadas y cuáles deben ignorarse para evitar falsos positivos.

### Detección multi-lenguaje de pruebas (`isTestFile`)
Centraliza y exporta la detección de pruebas para los siguientes lenguajes y convenciones:
* **JS / TS:** `*.test.*`, `*.spec.*`
* **Python:** `test_*.py`, `*_test.py`, `conftest.py`
* **Go:** `*_test.go`
* **Java / Kotlin:** `*Test.java`, `*Test.kt`
* **C#:** `*Tests.cs`
* **Ruby:** `*_spec.rb`, `*_test.rb`
* **PHP:** `*Test.php`
* **Rust:** módulos/archivos de prueba estándar
* **Rutas estándar:** archivos bajo `test/`, `tests/`, `__tests__/`, `spec/`, `src/test/`.

También centraliza `hasTestPartner` para emparejar código fuente con su prueba correspondiente en múltiples lenguajes.

### Exclusiones para evitar falsos positivos
* **Archivos binarios y multimedia (`isBinaryOrMedia` / `BINARY_MEDIA_EXT`):** Excluidos de comentarios, tamaño, marcadores (`TODO`) y duplicación (`.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, `.ico`, `.svg`, `.pdf`, `.zip`, `.tar`, `.gz`, `.woff`, `.woff2`, `.ttf`, `.eot`, `.mp3`, `.mp4`, `.bin`, `.exe`, `.dll`, `.so`, `.dylib`).
* **YAML y CI/CD:** Archivos `.yml`, `.yaml` y `.github/workflows/` excluidos de las reglas de densidad de comentarios y marcadores.
* **Configuración sin comentarios (`CONFIG_NO_COMMENTS`):** Formatos como `.toml` (`pyproject.toml`, `Cargo.toml`), `.ini`, `.cfg` y `.conf` excluidos de la regla de comentarios.

---

## 4. Flujo de los 4 agentes y *skills*

Las instrucciones de cada rol viven en archivos Markdown dentro de `backend/skills/` y se orquestan bajo un orden estricto:

```text
Coordinador
   └── Analista  ──►  Developer  ──►  QA
```

1. **Coordinador (`coordinador.md`):** Orquesta la sesión, consolida el estado general y asegura que cada fase entregue evidencia verificable.
2. **Analista (`analista.md`):** Extrae los criterios del proyecto (por ejemplo, desde `README.md`) y evalúa su cumplimiento con evidencia en archivo y línea exacta, considerando buenas prácticas y seguridad (OWASP).
3. **Developer (`developer`):** A partir de los hallazgos de calidad, propone soluciones concretas y cambios técnicos.
4. **QA (`criteriaAuditor.js`, `projectVerifier.js`, `auditFormat.js`, `briefing.js`):** Usa `isTestFile` y `hasTestPartner` para inventariar las pruebas automatizadas existentes, identificar qué falta y emitir el estado `PASS/FAIL`.

---

## 5. Consolidación del informe ejecutivo

Para mantener coherencia entre la base de datos, el PDF descargable y la vista web:

* **`backend/src/reports/executiveFailures.js`:** Exporta `listExecutiveFailures()`, que unifica tanto los hallazgos del analizador estático (`H#`) como los criterios funcionales incumplidos (`C#`).
* **`backend/src/reports/dictamen.js`:** Genera la sección `### Fallos` usando `listExecutiveFailures()`. Solo muestra `«Ninguno.»` cuando no hay ni `H#` ni `C#` incumplidos.
* **`backend/src/reports/pdf.js`:** Renderiza el resumen de fallos del PDF usando la misma fuente; solo muestra `«No se encontraron fallos.»` cuando ambas listas están vacías.
* **`frontend/src/utils/informeEjecutivo.js`:** Alinea y deduplica los fallos por ID para mantener compatibilidad con dictámenes anteriores.

---

## 6. Estructura principal de carpetas

```text
orquestador-agentes/
├── backend/
│   ├── skills/              # Instrucciones Markdown de los agentes
│   ├── src/
│   │   ├── agents/          # Lógica de orquestación de agentes
│   │   ├── quality/         # auditScope.js, analyzer.js, criteriaAuditor.js
│   │   ├── reports/         # executiveFailures.js, dictamen.js, pdf.js
│   │   └── scans/           # cloner.js, githubUrl.js, sourceTarget.js
│   └── test/                # Pruebas unitarias y de integración (Vitest)
├── frontend/
│   └── src/utils/           # informeEjecutivo.js y utilidades de UI
└── docs/
    └── arquitectura.md      # Este documento
```

---

## 7. Ejecución de pruebas

Las pruebas se ejecutan con **Vitest**.

### Backend (suite completa)
```bash
cd backend
npm test
```
*(La suite completa incluye pruebas de integración que tardan algunos minutos en ejecutarse en secuencia).*

### Ejecución rápida de archivos específicos
```bash
# Backend
cd backend
npx vitest run test/auditScope.test.js test/skills.test.js test/criteriaAuditor.test.js

# Frontend
cd frontend
npx vitest run src/utils/informeEjecutivo.test.js
```

---

## 8. Variables de entorno y puertos

Asegúrate de configurar los archivos `.env` correspondientes (sin subir credenciales reales a Git). Valores habituales de desarrollo local:

| Variable | Servicio | Descripción | Valor típico local |
| :--- | :--- | :--- | :--- |
| `PORT` | Backend | Puerto HTTP del servidor API | `8080` |
| `NODE_ENV` | Backend | Entorno de ejecución | `development` |
| `DATABASE_URL` / conexión DB | Backend | Cadena de conexión a la base de datos | Según tu `.env` local |
| `JWT_SECRET` / sesión | Backend | Clave para firmar sesiones y tokens | Cadena aleatoria segura |
| `VITE_API_URL` | Frontend | URL base del backend (si no usa proxy de Vite) | `http://localhost:8080` |

### Arranque en desarrollo local
1. **Backend:** `cd backend && npm run dev` (o `npm start`), escuchando en `http://localhost:8080`.
2. **Frontend:** `cd frontend && npm run dev`, escuchando en `http://localhost:5173`.