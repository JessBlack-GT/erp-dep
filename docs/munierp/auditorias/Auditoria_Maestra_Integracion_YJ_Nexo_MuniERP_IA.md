# Auditoría Maestra de Arquitectura e Integración — YJ Nexo ERP y MuniERP IA

| Campo | Valor |
|---|---|
| Repositorio | `JessBlack-GT/erp-dep` |
| Rama auditada | `feature/munierp-standalone` |
| Commit auditado | `2035e5d21cc4aac73258c8925713ad51a88ddf00` (coincide con el commit de referencia de Fase 1) |
| Ruta local | `..\erp-dep-munierp-standalone` |
| Fecha de la auditoría | 2026-11-30 |
| Alcance | Backend, frontend web, Android, CI, scripts de despliegue QA, documentación `docs/munierp/` |
| Tipo de revisión | Lectura de código, comparación de ramas (`main...HEAD` y `49d6e59..HEAD`) y pruebas locales seguras |
| Dictamen | **APTO CON CONDICIONES** |

<!-- pagebreak -->

## Índice

0. Resumen ejecutivo, alcance y método
1. Arquitectura actual comprobada
2. Arquitectura objetivo recomendada
3. Diagrama de integración YJ Nexo ERP → MuniERP IA
4. Componentes compartidos
5. Componentes exclusivos municipales
6. Estado de autenticación y permisos
7. Estado de aislamiento de datos municipales
8. Compatibilidad entre web y Android
9. Hallazgos y riesgos por prioridad (P0, P1, P2)
10. Mejoras que debemos conservar
11. Cambios necesarios para corregir la separación excesiva
12. Plan de implementación progresivo
13. Pruebas necesarias antes de desplegar y criterios de aceptación
14. Dictamen final

Anexo A. Archivos revisados ·
Anexo B. Pruebas ejecutadas y resultados ·
Anexo C. Aspectos pendientes de verificar ·
Anexo D. Glosario

<!-- pagebreak -->

# 0. Resumen ejecutivo, alcance y método

## 0.1 Resumen ejecutivo

Este informe responde a una pregunta: ¿MuniERP IA conserva su relación de extensión con YJ Nexo ERP, o la fase de independencia lo separó más de lo necesario?

El núcleo de MuniERP IA está bien diseñado como extensión del ERP. El dominio, las políticas de acceso, el aislamiento por municipio, el contrato OpenAPI y la reutilización de la identidad central están dentro del monolito del ERP. Sus fronteras están verificadas por pruebas. Ese núcleo debe conservarse íntegro.

La separación excesiva está en dos sitios concretos:

1. **Frontend y Android.** La fase standalone sustituyó archivos compartidos en lugar de añadir una segunda variante de compilación. Los archivos son `App.js`, `api-target.js`, `applicationId`, `strings.xml`, `app.json` y el HTML web. Desde la rama ya no se puede construir YJ Nexo. Tres pruebas de regresión del ERP fallan, y el pipeline de CI no las ejecuta.
2. **Entornos desplegados de QA.** El anfitrión QA sustituye la identidad real del ERP por un login sintético, un directorio de usuarios en memoria y secretos JWT aleatorios. La integración con la identidad de YJ Nexo está bien escrita en el código, pero nunca se ha ejercido en un entorno real.

La propuesta de crear un tercer servicio (`munierp-ia-standalone-qa`) no aporta aislamiento adicional y repite el problema de identidad sintética. **Se recomienda no crearlo.** La alternativa es evolucionar el QA existente hacia un *staging* del backend de YJ Nexo con el módulo municipal montado y con identidad real.

**Resultado:** 4 hallazgos P0, 6 hallazgos P1 y 7 hallazgos P2. Dictamen: **APTO CON CONDICIONES**. La arquitectura del núcleo es apta. Antes de cualquier merge a `main` o despliegue nuevo deben resolverse los P0.

## 0.2 Convenciones de este documento

Cada afirmación relevante lleva una de estas etiquetas:

- **[HECHO]**: comprobado directamente en el código, en Git o con una prueba ejecutada en esta auditoría.
- **[RIESGO]**: consecuencia probable que se deduce de hechos comprobados, aunque no se ha materializado o no se ha podido reproducir.
- **[PENDIENTE]**: aspecto que no se pudo verificar porque requiere credenciales, acceso a Render o Atlas, o un dispositivo físico.

Las rutas son relativas a la raíz del repositorio. La notación `archivo:línea` indica la línea exacta en el commit auditado.

## 0.3 Método

1. **Estado del repositorio.** Se comprobó la rama, el HEAD y el árbol de trabajo. Solo había cachés `.gradle` modificadas, previas a la auditoría.
2. **Comparación con `main`.** Se analizó `main...HEAD`: 186 archivos y unas 18 000 líneas añadidas.
3. **Aislamiento de la fase standalone.** Se revisó `49d6e59..HEAD` (31 archivos, 561 inserciones y 116 eliminaciones), que corresponde a los commits `419c8ae`, `4278119` y `2035e5d`.
4. **Lectura de código.** Se leyeron los módulos de identidad, autorización, política municipal, persistencia, anfitriones QA, cliente HTTP, navegación y compilación Android.
5. **Pruebas locales seguras.** Se ejecutaron sin credenciales, sin Atlas y sin red: backend municipal en memoria, frontend Jest municipal, comprobación estática standalone y compilación web. El resultado web se escribe en `apps/frontend/dist/`, ignorado por Git.
6. **Límites respetados.** No se modificó código, ramas, Render, Atlas, secretos ni el logotipo, y no se hizo ningún commit ni push.

<!-- pagebreak -->

# 1. Arquitectura actual comprobada

## 1.1 Estructura general

**[HECHO]** El repositorio es un *monorepo* con npm workspaces:

- `apps/backend`: Node.js, Express 4, Mongoose 7, `jsonwebtoken` 9.
- `apps/frontend`: React Native y React Native Web, con *bundle* web mediante esbuild (`scripts/web.cjs`) y Android nativo en `apps/frontend/android`.

MuniERP IA no es un repositorio ni un backend aparte. Es un módulo del backend y un *feature* del frontend.

## 1.2 Backend: módulo municipal integrado en el código

**[HECHO]** El módulo vive en `apps/backend/src/modules/municipal/` con arquitectura por capas:

| Capa | Archivos principales | Responsabilidad |
|---|---|---|
| Dominio | `domain/folio.js`, `request-state.js`, `validation.js`, `indicators.js`, `documents.js`, `receipt.js` | Reglas de negocio puras |
| Política | `policy/permissions.js`, `policy/access.js`, `policy/context.js` | Catálogo de 21 permisos y 7 roles municipales; alcance M/D/A/P/META/ALL |
| Aplicación | `application/municipal.service.js`, `presenters.js` | Casos de uso; autoriza cada operación |
| Persistencia | `persistence/repository-port.js`, `persistence/mongo/*`, `mocks/in-memory-store.js` | Puerto con dos adaptadores (memoria y MongoDB) |
| HTTP | `http/municipal.router.js`, `params.js`, `errors.js`, `erp-identity.js`, `isolated-app.js` | 24 operaciones del contrato `municipal-v1` |

**[HECHO]** El contrato OpenAPI está en `docs/munierp/contracts/municipal-v1.openapi.yaml` (1 104 líneas). La sincronía rutas↔contrato se verifica con `tests/municipal/contract.test.js` y `http-contract.test.js`.

**[HECHO]** La identidad reutiliza el núcleo del ERP:

- `http/erp-identity.js:15-19` devuelve `[authenticateToken, requireCurrentUser]`, importados de `src/middleware/authenticate.js` y `src/middleware/authorize.js`.
- `http/erp-identity.js:26-32` usa `security/rbac.resolveAccess` para validar usuarios al crear membresías.

**[HECHO]** El ERP de producción no monta el módulo:

- `src/app.js:27` acepta un `municipalRouter` opcional.
- `src/app.js:128` exporta `createApp()` sin argumentos, y `src/server.js:9` usa esa exportación.
- Por tanto, `yj-nexo-api` no sirve `/api/municipal/v1`.
- Es coherente con la salvaguarda de `municipal.router.js:192-193` y con los comentarios «NO MONTADO» de `modules/municipal/index.js:6`, `application/municipal.service.js:10` y `README.md:3`.

## 1.3 Backend: anfitrión QA con identidad sustituida

**[HECHO]** El único anfitrión que monta hoy el router municipal es `apps/backend/scripts/municipal-local-qa.cjs`. Se usa en local (memoria o Atlas QA con `--mongo`) y en Render QA (`--render`). Este proceso:

- Genera secretos JWT aleatorios en cada arranque (`municipal-local-qa.cjs:38-39`).
- Sustituye `rbac.resolveAccess` por un directorio sintético en memoria (`municipal-local-qa.cjs:71-73`).
- Expone un `/auth/login`, `/auth/refresh`, `/auth/me` y `/auth/logout` sintéticos (`municipal-local-qa.cjs:87-109`). En Render, las contraseñas se comparan con los resúmenes de `MUNICIPAL_QA_USERS_JSON` (`municipal-render-config.cjs:33-50`).
- Inyecta en el objeto de usuario las marcas `syntheticMunicipalDemo`, `syntheticMunicipalPersistence` y `syntheticMunicipalHosted` (`municipal-local-qa.cjs:67-69`).
- Monta el router municipal con `erpIdentityMiddlewares()`, es decir, los middlewares reales, pero alimentados por el directorio sustituido (`municipal-local-qa.cjs:138-141`).

**Consecuencia [HECHO]:** ningún entorno ejerce la cadena real login de YJ Nexo → JWT del ERP → `resolveAccess` contra la colección `users`.

## 1.4 Frontend web y Android

**[HECHO]** La integración que se conserva:

- `src/features/municipal/municipalApi.js:13-15` deriva `/api/municipal/v1` de la URL base del ERP.
- `municipalApi.js:27-38` usa el mismo `apiClient`, con el mismo token, interceptores y renovación.
- `src/services/api.js:48` evita que un 403 municipal dispare el evento global de permisos del ERP.
- `src/app/navigation/MainNavigator.js:15,38,162` y `src/components/layout/Sidebar.js:27,75-77` conservan la entrada «MuniERP IA» dentro del ERP, visible solo con membresía.

**[HECHO]** La sustitución introducida por la fase standalone:

| Archivo | Antes (`main`) | Ahora (rama) | Efecto |
|---|---|---|---|
| `apps/frontend/src/app/App.js:1-3` | Proveedores + `MainNavigator` + *linking* del ERP | Solo reexporta `MunicipalStandaloneApp` | El ERP es inalcanzable desde esta rama |
| `apps/frontend/src/constants/api-target.js:16-22` | Destino configurable (`__DEV__`, QA local, `EXPO_PUBLIC_API_BASE_URL`) | `dev:false`, `configuredUrl: undefined`, URL QA por defecto | Se pierden los destinos del ERP y el QA local |
| `apps/frontend/android/app/build.gradle:100` | `applicationId "com.erpsystem"` | `applicationId "com.munierp.ia.qa"` sin condición | No existe compilación Android del ERP |
| `android/app/src/main/res/values/strings.xml:2-3` | «YJ Nexo» / «YJ Nexo QA» | «MuniERP IA» / «MuniERP IA QA» | Nombre del ERP sobrescrito |
| `android/app/src/main/AndroidManifest.xml` | `@mipmap/ic_launcher` | `@drawable/munierp_brand` | Icono del ERP sobrescrito |
| `apps/frontend/app.json:3` | `"displayName": "YJ Nexo"` | `"displayName": "MuniERP IA"` | Nombre de registro sobrescrito |
| `apps/frontend/scripts/web.cjs:14-15` | Título «ERP · Clientes» | Título y favicon de MuniERP | HTML web sobrescrito |
| `apps/frontend/metro.config.js:30` | `cacheVersion` según el entorno QA | `cacheVersion` fijo | Se pierde la separación de caché |

**[HECHO]** La compilación web de la rama (`npm run build:web`) termina con éxito. El *bundle* contiene `munierp-standalone-shell` y no contiene las pantallas comerciales; esbuild las descarta al no estar referenciadas.

## 1.5 Despliegue y CI

**[HECHO]** Servicios conocidos y su relación con el código:

| Servicio | Rama | Anfitrión | Identidad |
|---|---|---|---|
| `yj-nexo-api` | `main` | `src/server.js` | Real (ERP) |
| `yj-nexo-munierp-qa` | `integration/munierp-atlas-qa` | `municipal-local-qa.cjs --render` | Sintética |
| `munierp-ia-standalone-qa` (propuesto) | `feature/munierp-standalone` | `municipal-local-qa.cjs --render` | Sintética |

El tercer servicio aún no está creado, pero su guardia de arranque ya está codificada en `municipal-render-config.cjs:15-32` y documentada en `docs/munierp/22-STANDALONE-FASE1.md`.

**[HECHO]** El workflow `.github/workflows/munierp-standalone-qa.yml` ejecuta:

- Solo 2 archivos de prueba del backend (línea 29).
- Un subconjunto filtrado de pruebas del frontend (línea 31, `--testPathPattern`).
- La compilación web.

No ejecuta la suite del ERP ni las pruebas municipales que hoy fallan.

**[PENDIENTE]** El estado real de los servicios de Render (variables configuradas, rama efectiva, auto-deploy) no se verificó porque requiere acceso a la consola de Render.

<!-- pagebreak -->

# 2. Arquitectura objetivo recomendada

La arquitectura objetivo no es nueva. Es la que ya establecían los ADR-01, ADR-02 y ADR-03 de `docs/munierp/03-ARQUITECTURA-CONECTADA.md`, de los que la fase standalone se desvió.

## 2.1 Principios

1. **YJ Nexo ERP es la plataforma.** Es dueño de la identidad, las cuentas, las sesiones, la infraestructura HTTP y los permisos generales.
2. **MuniERP IA es un módulo de dominio.** Es dueño de municipios, dependencias, membresías, roles municipales, ciudadanos, expedientes, folios, documentos, indicadores y auditoría municipal.
3. **Identidad compartida, pertenencia separada (ADR-03).** Un `User` del ERP obtiene acceso municipal solo con una membresía activa. El rol comercial no concede nada municipal (ADR-04).
4. **API versionada de forma independiente (ADR-02).** `/api/municipal/v1` evoluciona sin afectar `/api/v1`.
5. **Un código frontend, dos experiencias.** Dos puntos de entrada y dos variantes Android (*product flavors*), con identidad visual propia y los mismos servicios.
6. **Un backend.** El módulo municipal se monta en el backend del ERP detrás de un *flag* desactivado por defecto.

## 2.2 Decisiones técnicas recomendadas

| Aspecto | Decisión recomendada | Justificación |
|---|---|---|
| Backend | `yj-nexo-api` monta `/api/municipal/v1` con `MUNICIPAL_ENABLED` y `allowProduction:true` solo tras aprobar C-01 | La salvaguarda ya existe (`municipal.router.js:192-193`) |
| Identidad | `authenticateToken` + `requireCurrentUser` + `resolveAccess` reales en todos los entornos desplegados | Revocar en el ERP corta el acceso municipal al instante |
| Persistencia | Base dedicada (p. ej. `munierp`) en el mismo clúster, con usuario de mínimo privilegio y colecciones `municipal_*` | Aislamiento físico de datos personales; `userId` se valida con `resolveAccess`, sin *joins* entre bases |
| Frontend web | Entrada `src/web-munierp.jsx` y variable `APP_VARIANT` en `web.cjs` (título, favicon, entrada) | Coexisten la web del ERP y la de MuniERP |
| Android | `productFlavors { yjnexo; munierp }` con `applicationId`, `strings.xml` e icono por flavor | Instalación paralela sin sobrescribir el ERP |
| Destino API | `api-target.js` configurable; cada variante fija su URL en la compilación | Sin URLs QA fijas en código común |
| QA | El *staging* del ERP usa el mismo `server.js` con el módulo montado | La integración se prueba como se desplegará |

<!-- pagebreak -->

# 3. Diagrama de integración YJ Nexo ERP → MuniERP IA

## 3.1 Arquitectura actual comprobada

```diagram-actual
 ┌─ apps/frontend (rama feature/munierp-standalone) ─────────────────────┐
 │ App.js ──► MunicipalStandaloneApp  (MainNavigator del ERP inalcanzable)│
 │ api-target.js: web '/api/v1' · Android URL QA fija                     │
 │ Android: applicationId com.munierp.ia.qa (sin variante com.erpsystem)  │
 └───────────────┬───────────────────────────────────────────────────────┘
                 │ JWT sintético (secreto aleatorio por arranque)
 ┌───────────────▼─────────────────────────┐   ┌──────────────────────────┐
 │ yj-nexo-munierp-qa                      │   │ yj-nexo-api (producción) │
 │ municipal-local-qa.cjs --render         │   │ src/server.js            │
 │ /auth/* sintético                       │   │ /api/v1/* (ERP)          │
 │ resolveAccess sustituido (memoria)      │   │ SIN /api/municipal/v1    │
 │ /api/municipal/v1 (módulo real)         │   │ identidad real           │
 └───────────────┬─────────────────────────┘   └────────────┬─────────────┘
                 │                                          │
        Atlas: munierp_qa (sintético)              BD del ERP (users…)
   (sin conexión entre la identidad real del ERP y el módulo municipal)
```

## 3.2 Arquitectura objetivo recomendada

```diagram-objetivo
 ┌─ apps/frontend (un solo código) ──────────────────────────────────────┐
 │ variante yjnexo : App.js → MainNavigator (+ entrada Municipal)         │
 │ variante munierp: MunicipalStandaloneApp → Login + Shell MuniERP       │
 │ ambas: AuthContext + apiClient (mismo JWT, mismo refresco)             │
 └───────────┬─────────────────────────────────────┬─────────────────────┘
             │ /api/v1/auth/* (identidad)          │ /api/municipal/v1/*
 ┌───────────▼─────────────────────────────────────▼─────────────────────┐
 │ yj-nexo-api (y su staging QA con el mismo server.js)                   │
 │ helmet · CORS · rate-limit · logger (compartidos)                      │
 │ auth/users/roles ─► rbac.resolveAccess ◄── erp-identity.js             │
 │ módulo municipal (flag): contexto ← membresía → política → servicio    │
 └───────────┬─────────────────────────────────────┬─────────────────────┘
       BD del ERP (users, roles…)           BD munierp (municipal_*, GridFS)
```

## 3.3 Flujo de una petición municipal (objetivo)

1. El usuario inicia sesión en la variante MuniERP con su cuenta de YJ Nexo (`POST /api/v1/auth/login`).
2. El cliente guarda el JWT del ERP y llama a `GET /api/municipal/v1/me/memberships`.
3. `authenticateToken` valida el JWT. `requireCurrentUser` invoca `resolveAccess`, que comprueba que el usuario existe, está activo y tiene un `sessionVersion` vigente.
4. El router construye el contexto municipal solo con `req.user.id`, más las membresías y concesiones leídas del almacén (`municipal.router.js:198-214`).
5. El servicio autoriza la operación con `authorize` y su alcance (`policy/access.js:45-52`), filtra por municipio y proyecta el resultado según el rol.

<!-- pagebreak -->

# 4. Componentes compartidos

Estos componentes son responsabilidad de YJ Nexo ERP y MuniERP IA debe reutilizarlos.

| Componente | Ubicación | Estado actual | Seguro de reutilizar | Observaciones |
|---|---|---|---|---|
| Autenticación JWT | `apps/backend/src/middleware/authenticate.js:11-57` | Reutilizado por `erp-identity.js` | Sí | Endurecimiento opcional en P2-03 |
| Usuario vigente y sesión | `apps/backend/src/middleware/authorize.js:35`; `security/rbac.js:80-120` | Reutilizado; en QA sustituido | Sí | Comprueba `status`, rol activo y `sessionVersion`; falla cerrada con 503 |
| Administración de cuentas | `apps/backend/src/modules/users`, `modules/roles` | No consumido por MuniERP | Sí | Falta un contrato de búsqueda de usuarios (P1-03) |
| Seguridad HTTP | `apps/backend/src/app.js:39-83` (helmet, CORS, *rate limit*) | Compartida cuando el router se monta en `createApp` | Sí | CORS municipal añade `Idempotency-Key`, `If-Match` y `ETag` (`app.js:49-57`) |
| Manejo de errores y logger | `middleware/errorHandler.js`, `requestLogger.js` | Compartidos; el router municipal tiene su propio traductor de errores | Sí | El traductor municipal es correcto por contrato |
| Conexión a base de datos | `config/database.js` | No usada por el módulo (cliente inyectado solo para QA) | Parcial | Para producción, un cliente dedicado a la BD `munierp` |
| Cliente HTTP | `apps/frontend/src/services/api.js` | Reutilizado por `municipalApi.js` | Sí | 403 municipal aislado (`api.js:48`) |
| Contexto de sesión | `apps/frontend/src/context/AuthContext.js` | Reutilizado por login y shell de MuniERP | Sí | Renovación de sesión compartida |
| Componentes UI y tema | `apps/frontend/src/components/common`, `src/theme` | Reutilizados | Sí | Corrección de accesibilidad en `Input.js` beneficia a ambos |
| CI | `.github/workflows/` | Duplicado (workflow propio filtrado) | — | Unificar (P0-04) |

<!-- pagebreak -->

# 5. Componentes exclusivos municipales

## 5.1 Comparativa de responsabilidades

| Funcionalidad | Dueño | Estado | Evidencia |
|---|---|---|---|
| Administración de municipios | MuniERP | **Parcial [HECHO]**: lectura por código; alta inicial mediante semilla o script, sin endpoint de alta | `persistence/mongo/collections.js:13-23`; `scripts/municipal-atlas-qa.cjs:64-86` |
| Dependencias municipales | MuniERP | Implementado | `municipal.router.js:55-66`; `components/DependencyAdmin.js` |
| Membresías y roles municipales | MuniERP | Implementado; alta por `userId` | `municipal.router.js:67-78`; `policy/permissions.js` (7 roles, 21 permisos) |
| Registro de ciudadanos | MuniERP | Implementado (alta y búsqueda) | `municipal.router.js:80-86` |
| Solicitudes y expedientes | MuniERP | Implementado, con idempotencia, ETag y control de versión | `municipal.router.js:88-122` |
| Folios y acuses | MuniERP | Implementado | `domain/folio.js`, `domain/receipt.js`; `router:139-143,168-172` |
| Historial y seguimiento | MuniERP | Implementado | `router:134-138`; pruebas RQ02 |
| Concesiones por expediente | MuniERP | Implementado | `router:123-133`; `policy/access.js:55-74` |
| Indicadores | MuniERP | Implementado | `domain/indicators.js`; `router:161-167`; pruebas RQ04 |
| Auditoría municipal | MuniERP | Implementado (solo lectura vía API) | `router:173-177`; `components/AuditLog.js` |
| Documentos privados | MuniERP | Web: implementado. Android: **no disponible** | `domain/documents.js`; `municipalApi.js:95-102` |
| Inteligencia artificial | MuniERP | **No implementado [HECHO]** | Sin código de IA en `modules/municipal` ni en `features/municipal` |
| Persistencia productiva | MuniERP | **No implementada [HECHO]** | `persistence/mongo/index.js:18-21` exige `munierp_qa` |

## 5.2 Funciones que deben permanecer aisladas por seguridad

- **Catálogo y matriz de permisos municipales** (`policy/permissions.js`). Nunca deben derivarse de `rbac.js` del ERP; así ningún `admin`/`superadmin` comercial obtiene datos ciudadanos (ADR-04).
- **Membresías** (`municipal_memberships`). La pertenencia al municipio no se guarda en `User` (ADR-03).
- **Documentos privados y su almacenamiento** (GridFS `municipal_files`). No pasan por el exportador comercial (C-21, `municipalApi.js:90-94`).
- **Bitácora de auditoría municipal.** El usuario de aplicación no puede modificarla; esto se verifica en `municipal-atlas-qa.cjs:43-45`.
- **Base de datos municipal.** Debe ser una base distinta, con credenciales propias (`qa-guard.js` impide compartir autorización con otros módulos).

<!-- pagebreak -->

# 6. Estado de autenticación y permisos

## 6.1 Respuestas a las preguntas de integración

| N.º | Pregunta | Respuesta | Clasificación |
|---|---|---|---|
| 1 | ¿Cómo se autentican hoy los usuarios? | En código, con el JWT del ERP (`erp-identity.js:15-19`). En todos los entornos desplegados, con un login sintético (`municipal-local-qa.cjs:87-94`) | [HECHO] |
| 2 | ¿MuniERP reutiliza la identidad de YJ Nexo? | En el diseño, sí; en la operación, no. El QA sustituye `resolveAccess` (`municipal-local-qa.cjs:73`) | [HECHO] |
| 3 | ¿Cómo se obtienen y validan los permisos municipales? | Desde el almacén, nunca del cliente: membresía + concesiones (`router:198-214`), autorización por operación y alcance (`access.js:45-52`) | [HECHO] |
| 4 | ¿Cómo se identifica el municipio del usuario? | Por el código `{mun}` de la ruta + `GET /me/memberships`; el municipio del cuerpo nunca se usa para autorizar (`access.js:42`) | [HECHO] |
| 5 | ¿Cómo se evita acceder a otro municipio? | La membresía debe coincidir con el municipio de la ruta (`access.js:47`); filtro Mongo con `municipalityId` obligatorio (`access.js:148`; `persistence/scope.js:8-11`) | [HECHO] |
| 6 | ¿Cómo se comparten los servicios comunes? | Middlewares importados de forma diferida desde un único archivo frontera (`erp-identity.js`); `apiClient` en el cliente | [HECHO] |
| 7 | ¿Qué debe permanecer aislado? | Ver §5.2 | Recomendación |
| 8 | ¿Qué está duplicado innecesariamente? | Anfitrión QA con identidad propia; guardia y servicio Render standalone; workflow de CI filtrado; archivos de marca sobrescritos en lugar de variantes | [HECHO] |
| 9 | ¿Qué dependencias faltan? | Montaje en el ERP (C-01); persistencia productiva (C-05); búsqueda de usuarios del ERP (X-01); variantes de compilación; QA con identidad real | [HECHO] |
| 10 | ¿Cómo evolucionar sin romper compatibilidad? | Versionado `/api/municipal/vN`; flags de montaje; variantes de compilación; CI que construya y pruebe ambas variantes | Recomendación |

## 6.2 Detalle de la cadena de identidad

**[HECHO]** `authenticateToken` (`middleware/authenticate.js:11-57`):

- Valida la firma con `config.jwtSecret`.
- Rechaza tokens cuyo `kind` sea distinto de `access` (línea 25).
- Fija `req.user` a partir de los *claims*.

**[HECHO]** `requireCurrentUser` (`authorize.js:35`) usa `resolveAccess` (`security/rbac.js:80-120`):

- Exige un ObjectId válido, un usuario `active` y un rol activo.
- Recalcula los permisos desde la base, no desde el token.

**[HECHO]** El router municipal:

- Exige la identidad como parámetro obligatorio (`municipal.router.js:190`).
- Se niega a arrancar en producción sin `allowProduction:true` (`municipal.router.js:192-193`).

**[HECHO]** El contexto municipal usa solo `erpAccess.id` (`policy/context.js:15-24`, línea 20). El rol y los permisos comerciales se ignoran deliberadamente.

**[HECHO]** Al crear una membresía, el servicio consulta la identidad central (`municipal.service.js:392-394`). Si no está disponible, responde 503 `AUTHORIZATION_UNAVAILABLE` y falla de forma cerrada.

## 6.3 Matriz de roles municipales

**[HECHO]** Roles: `ADMIN_MUNICIPAL`, `SUPERVISOR_MUNICIPAL`, `TITULAR_DEPENDENCIA`, `OPERADOR_DEPENDENCIA`, `VENTANILLA`, `AUDITOR_MUNICIPAL` y `CONSULTA` (`policy/permissions.js`). La matriz está documentada en `docs/munierp/04-ROLES-PERMISOS.md` y congelada por `tests/municipal/permissions-structure.test.js`.

**[HECHO]** `ADMIN_MUNICIPAL` administra la estructura (dependencias y membresías), pero no lee expedientes. Es una separación de funciones correcta.

## 6.4 Riesgos de autenticación

- **[RIESGO]** Mientras QA use identidad sintética, defectos de integración reales pueden llegar sin detectar a la primera activación en producción. Ejemplos: `userId` en formato distinto, usuarios inactivos o efectos de la renovación de sesión.
- **[RIESGO]** Los secretos JWT aleatorios por arranque (`municipal-local-qa.cjs:38-39`) invalidan todas las sesiones en cada reinicio o redespliegue de Render.
- **[RIESGO]** El cierre de sesión en QA incrementa `sessionVersion` solo en memoria (`municipal-local-qa.cjs:106-109`). La revocación no sobrevive a un reinicio, aunque el reinicio también invalida los tokens.

<!-- pagebreak -->

# 7. Estado de aislamiento de datos municipales

## 7.1 Controles comprobados

| Control | Evidencia | Estado |
|---|---|---|
| Municipio inexistente indistinguible de municipio sin membresía (no se puede enumerar) | `municipal.router.js:203-204` | [HECHO] Correcto |
| Membresía activa, vigente y del municipio de la ruta | `policy/access.js:31-36,45-52` | [HECHO] Correcto |
| Filtro Mongo con `municipalityId` obligatorio en `$and` | `policy/access.js:129-149` (línea 148) | [HECHO] Correcto |
| El puerto rechaza consultas sin municipio | `persistence/scope.js:8-11` | [HECHO] Correcto |
| Equivalencia exacta filtro ↔ regla de lectura | Prueba de invariante en `tests/municipal/` («el filtro Mongo selecciona exactamente lo que permite canReadRequest») | [HECHO] Prueba aprobada |
| Confidencialidad por expediente y documento; el documento nunca es menos restrictivo | `policy/access.js:100-105,173-187` | [HECHO] Correcto |
| Proyección META para el auditor (sin asunto, descripción ni ciudadano) | `policy/access.js:189-201` | [HECHO] Correcto |
| Expedientes cerrados o cancelados sin escrituras | `policy/access.js:16,156-165` | [HECHO] Correcto |
| Descargas solo vía servidor y registradas en bitácora | `municipal.router.js:154-160`; pruebas RQ05 (MT-85 a MT-88) | [HECHO] Correcto |
| Base QA exclusiva, usuario de aplicación sin privilegios fuera de `munierp_qa` | `persistence/qa-guard.js:16,32-34`; `scripts/municipal-atlas-qa.cjs:28-48` | [HECHO] en código; [PENDIENTE] en Atlas |
| Producción bloqueada en persistencia y router | `qa-guard.js:32`; `municipal.router.js:192-193` | [HECHO] Correcto |

## 7.2 Debilidades

- **[RIESGO] P2-02.** `policy/context.js:22` conserva las concesiones sin `municipalityId` (`!g.municipalityId || …`). Hoy está mitigado porque el router solo carga concesiones del municipio (`municipal.router.js:208`). Si otro anfitrión cargara concesiones globales, podría ampliar el alcance.
- **[PENDIENTE]** Los privilegios efectivos del usuario `munierp_qa_app` en Atlas y las reglas de acceso por IP no se verificaron porque requieren credenciales de Atlas.

<!-- pagebreak -->

# 8. Compatibilidad entre web y Android

| Aspecto | Web | Android | Clasificación |
|---|---|---|---|
| Punto de entrada | `src/web.jsx` → `App.js` → `MunicipalStandaloneApp` | `index.js` → `App.js` → `MunicipalStandaloneApp` | [HECHO] Ambos solo MuniERP |
| Destino API | `/api/v1` relativo, mismo origen (`api-target.js:18`) | `MUNIERP_STANDALONE_API_BASE_URL` o URL QA fija (`api-target.js:19`) | [HECHO] |
| Inyección de la URL | esbuild | Plugin de Babel (`babel.config.js`) + input de Gradle que invalida el *bundle* (`build.gradle:17-21`) | [HECHO] Correcto |
| Claves de sesión | Prefijo `munierp-atlas-qa:` (`api-target.js:5`; `constants/index.js:12-16`) | Igual | [HECHO] Aísla sesiones respecto del ERP |
| Identificador de app | — | `com.munierp.ia.qa` fijo (`build.gradle:100`) | [HECHO] Sin variante del ERP |
| Firma | — | Release firmado con `debug.keystore` salvo en modo QA original (`build.gradle:107-131`) | [HECHO] Solo apto para QA |
| `versionCode` | — | Fijo en 1 fuera del modo QA original (`build.gradle:103`) | [HECHO] |
| Documentos privados | Implementado | No disponible (`municipalApi.js:96`) | [HECHO] |
| Logotipo aprobado | `munierp-horizontal-approved.png/.svg`, favicon | `drawable-nodpi/munierp_brand.png` | [HECHO] Sin alterar |
| Dependencias JS | `node_modules` es un enlace (*junction*) a `erp-dep-munierp/node_modules` | Igual (motivo del cambio de `realpath` en `metro.config.js:8-23`) | [HECHO] Entorno local |

**[RIESGO]** La web depende del mismo origen (`/api/v1`). Un frontend dedicado alojado en otro dominio (sitio estático) necesitará una URL configurable y el origen autorizado en CORS.

**[RIESGO]** Con firma debug y `versionCode` fijo, un APK compilado en otra máquina no puede actualizar uno ya instalado (firma distinta). Esto impide una distribución QA reproducible.

**[PENDIENTE]** La instalación y actualización en un dispositivo físico no se probaron en esta auditoría.

<!-- pagebreak -->

# 9. Hallazgos y riesgos por prioridad

**Criterios de prioridad:**

- **P0**: bloquea cualquier merge a `main` o despliegue nuevo; afecta a YJ Nexo o invalida la integración.
- **P1**: debe resolverse antes de habilitar MuniERP con datos reales o en producción.
- **P2**: mejora de robustez, mantenimiento o documentación.

**Resumen:** P0 = 4 · P1 = 6 · P2 = 7 · Total = 17.

## 9.1 Hallazgos P0

### P0-01 — La identidad real de YJ Nexo no se ejerce en ningún entorno desplegado

- **Tipo:** [HECHO]
- **Evidencia:**
  - `apps/backend/scripts/municipal-local-qa.cjs:38-39`: secretos JWT aleatorios.
  - `:71-73`: `rbac.resolveAccess` sustituido por un directorio en memoria.
  - `:87-109`: `/auth/*` sintéticos.
  - `apps/backend/src/app.js:128`: el ERP no monta el módulo.
- **Impacto:** la integración (JWT del ERP → `resolveAccess` → membresía) solo está probada con dobles. Los defectos reales aparecerían en la primera activación productiva. Las sesiones QA mueren en cada reinicio.
- **Corrección:** crear un anfitrión *staging* que use el `server.js` del ERP con el módulo montado por flag, una base ERP de QA, secretos estables gestionados en Render y usuarios QA reales del ERP. El login sintético queda solo para la demo local en memoria.

### P0-02 — La rama no puede construir YJ Nexo ERP: archivos compartidos sobrescritos

- **Tipo:** [HECHO]
- **Evidencia:**
  - `apps/frontend/src/app/App.js:1-3` y `apps/frontend/src/constants/api-target.js:16-22`.
  - `apps/frontend/android/app/build.gradle:100`.
  - `android/app/src/main/res/values/strings.xml:2-3`, `AndroidManifest.xml` (icono) y `apps/frontend/app.json:3`.
  - `apps/frontend/scripts/web.cjs:14-15`.
- **Impacto:** un merge a `main` sustituiría la app web y Android de YJ Nexo por MuniERP. Mientras tanto, la rama diverge de forma irreconciliable del ERP.
- **Corrección:** restaurar los archivos compartidos del ERP. Añadir el punto de entrada MuniERP (`index.munierp.js`, `src/web-munierp.jsx`), la variable `APP_VARIANT` en `web.cjs` y `productFlavors` en Gradle con recursos por flavor. El logotipo aprobado se usa sin modificarlo.

### P0-03 — Tres pruebas de regresión del ERP fallan

- **Tipo:** [HECHO] (ejecutado en esta auditoría)
- **Evidencia:**
  - `apps/frontend/tests/municipal.android-launch.test.js:21`: espera «YJ Nexo» y recibe «MuniERP IA».
  - `apps/frontend/tests/municipal.android-target.test.js:9`: las claves QA deben diferir de las normales y ahora coinciden.
  - `apps/frontend/tests/municipal.android-target.test.js:18`: espera un prefijo de sesión vacío y recibe `munierp-atlas-qa:`.
- **Impacto:** las pruebas que protegían el comportamiento por defecto del ERP (nombre, destino API y claves de sesión) detectan la regresión de P0-02.
- **Corrección:** se resuelve con P0-02. Las pruebas no deben modificarse para que pasen; deben volver a pasar sin cambios.

### P0-04 — El CI oculta la regresión

- **Tipo:** [HECHO]
- **Evidencia:** `.github/workflows/munierp-standalone-qa.yml:29` (solo 2 pruebas backend) y `:31` (`--testPathPattern` filtrado que excluye `android-launch` y `android-target`).
- **Impacto:** el pipeline aparece en verde con pruebas fallidas y sin ejecutar la suite del ERP.
- **Corrección:** ejecutar `npm test` completo de backend y frontend, compilar ambas variantes web y verificar la presencia del ERP en su *bundle*.

## 9.2 Hallazgos P1

### P1-01 — Propuesta de un tercer servicio Render ya codificada

- **Tipo:** [HECHO]
- **Evidencia:**
  - `apps/backend/scripts/municipal-render-config.cjs:15-32` (modo `standalone`, rama y subdominio obligatorios).
  - `apps/backend/tests/municipal/standalone-render-guard.test.js`.
  - `docs/munierp/22-STANDALONE-FASE1.md`.
  - `apps/frontend/scripts/build-munierp-standalone-qa.ps1:3`.
- **Impacto:** duplica infraestructura, secretos y coste, y repite la identidad sintética de P0-01, sin aislamiento adicional.
- **Corrección:** no crear el servicio. Retirar el modo `standalone` cuando exista el *staging* integrado (ver §11.3).

### P1-02 — Módulo no montado en `yj-nexo-api` y sin persistencia productiva

- **Tipo:** [HECHO]
- **Evidencia:** `apps/backend/src/app.js:128`; `persistence/mongo/index.js:18-21`; `persistence/qa-guard.js:16,32`.
- **Impacto:** no existe un camino a producción. Es la dependencia C-01/C-05 documentada.
- **Corrección:** montaje con flag desactivado, base `munierp` con usuario dedicado y guardia de producción equivalente a la de QA, todo previa aprobación.

### P1-03 — Alta de membresías por ObjectId, sin directorio del ERP

- **Tipo:** [HECHO]
- **Evidencia:** `apps/frontend/src/features/municipal/components/MembershipAdmin.js:13,29`; `municipal.service.js:392-394`.
- **Impacto:** el administrador municipal debe conocer el identificador interno del usuario. Esto produce errores operativos y riesgo de asignar al usuario equivocado.
- **Corrección:** contrato X-01, un endpoint del ERP de búsqueda restringida por correo que devuelva solo `id` y nombre visible, con permiso dedicado y auditoría.

### P1-04 — Marcas de QA sintético dentro del código del producto

- **Tipo:** [HECHO]
- **Evidencia:** `apps/frontend/src/features/municipal/MunicipalAccess.js:11-13` lee `syntheticMunicipal*`, que inyecta `municipal-local-qa.cjs:67-69`.
- **Impacto:** el cliente productivo depende de *claims* de demostración y mezcla responsabilidades.
- **Corrección:** mover la detección de modo QA a `apps/frontend/qa/` o a la variante de compilación.

### P1-05 — Firma Android y `versionCode` no aptos para una distribución controlada

- **Tipo:** [HECHO]
- **Evidencia:**
  - `apps/frontend/android/app/build.gradle:103` (`versionCode` 1) y `:107-131` (release con `debug.keystore`).
  - `apps/frontend/scripts/build-munierp-standalone-qa.ps1:18-24` borra `YJ_NEXO_ATLAS_QA_ANDROID_RELEASE`.
- **Impacto:** los APK no se pueden actualizar entre máquinas y no son publicables.
- **Corrección:** keystore QA y keystore productivo propios del flavor `munierp`, guardados fuera del repositorio, y `versionCode` incremental obligatorio.

### P1-06 — Documentos privados no disponibles en Android

- **Tipo:** [HECHO]
- **Evidencia:** `apps/frontend/src/features/municipal/municipalApi.js:96`.
- **Impacto:** paridad funcional incompleta entre web y Android.
- **Corrección:** lector nativo privado que no escriba en almacenamiento compartido y que valide tipo, firma y tamaño, igual que `privateDocument.js`.

## 9.3 Hallazgos P2

### P2-01 — `cacheVersion` de Metro fijo

- **Tipo:** [HECHO] / [RIESGO]
- **Evidencia:** `apps/frontend/metro.config.js:30`.
- **Impacto:** el servidor de desarrollo puede servir un *bundle* con un destino de API anterior. Los release Android están protegidos por el input de Gradle.
- **Corrección:** incluir la variante y el destino en `cacheVersion`, y conservar la resolución con `realpath`.

### P2-02 — Concesiones sin `municipalityId` aceptadas en el contexto

- **Tipo:** [HECHO] / [RIESGO]
- **Evidencia:** `apps/backend/src/modules/municipal/policy/context.js:22`.
- **Impacto:** está mitigado hoy (`municipal.router.js:208`), pero es una defensa en profundidad incompleta.
- **Corrección:** exigir `g.municipalityId === municipalityId`.

### P2-03 — Endurecimiento del middleware de identidad del ERP (preexistente)

- **Tipo:** [HECHO]
- **Evidencia:** `apps/backend/src/middleware/authenticate.js:24-25`. Se aceptan tokens sin `kind` y no se fija `algorithms` en `jwt.verify`.
- **Impacto:** bajo, porque los tokens de refresco usan otro secreto y `jsonwebtoken` 9 rechaza `none`. Al ser compartido, beneficia a ambos sistemas.
- **Corrección:** exigir `kind === 'access'` y `algorithms: ['HS256']`, tras verificar la compatibilidad con los tokens emitidos.

### P2-04 — La funcionalidad de IA no existe

- **Tipo:** [HECHO]
- **Evidencia:** no hay código de IA en `apps/backend/src/modules/municipal` ni en `apps/frontend/src/features/municipal`.
- **Impacto:** riesgo de expectativas o comunicación incorrecta.
- **Corrección:** definir los casos de uso, la base legal y la política de datos antes de implementar o anunciar.

### P2-05 — Documentación contradictoria

- **Tipo:** [HECHO]
- **Evidencia:**
  - `docs/munierp/21-STANDALONE.md` y `docs/munierp/22-STANDALONE-FASE1.md` describen independencia, frente a ADR-01 en `docs/munierp/03-ARQUITECTURA-CONECTADA.md`.
  - `apps/frontend/src/app/App.js:1` dice «El ERP comercial permanece en su propia rama».
- **Impacto:** las decisiones futuras pueden basarse en un modelo descartado.
- **Corrección:** un ADR de variantes de compilación que sustituya las secciones de independencia.

### P2-06 — La web depende del mismo origen

- **Tipo:** [HECHO] / [RIESGO]
- **Evidencia:** `apps/frontend/src/constants/api-target.js:18`; `apps/backend/src/app.js:96-106` (la web la sirve el anfitrión QA).
- **Impacto:** el frontend dedicado queda acoplado al backend que lo sirve.
- **Corrección:** URL configurable por variante y CORS por lista de orígenes.

### P2-07 — Dependencias enlazadas a otro *worktree*

- **Tipo:** [HECHO]
- **Evidencia:** `node_modules` es un enlace (*junction*) a `..\erp-dep-munierp\node_modules`.
- **Impacto:** las pruebas y compilaciones locales usan dependencias de otra copia del repositorio. Si sus versiones difieren, los resultados pueden ser engañosos. El CI no se ve afectado porque usa `npm ci`.
- **Corrección:** instalar las dependencias propias del *worktree* antes de una verificación formal.

<!-- pagebreak -->

# 10. Mejoras que debemos conservar

Clasificación de los elementos de la Fase 1:

- **CONSERVAR**: correcto para la arquitectura integrada.
- **ADAPTAR**: funciona, pero debe integrarse mejor con YJ Nexo.
- **RETIRAR POSTERIORMENTE**: introduce una separación innecesaria y puede sustituirse de forma segura.

| Elemento | Archivos | Clasificación | Motivo |
|---|---|---|---|
| Módulo municipal backend (dominio, política, servicio, puerto, contrato) | `apps/backend/src/modules/municipal/**`; `docs/munierp/contracts/municipal-v1.openapi.yaml` | **CONSERVAR** | Es exactamente la arquitectura de extensión |
| Frontera de identidad con el ERP | `http/erp-identity.js` | **CONSERVAR** | Reutiliza los middlewares reales; único punto de importación del núcleo |
| Salvaguarda de producción del router | `municipal.router.js:192-193` | **CONSERVAR** | Base del flag de montaje |
| Guardia de persistencia QA y comprobaciones de Atlas | `persistence/qa-guard.js`; `persistence/mongo/preflight.js`; `scripts/municipal-atlas-qa.cjs` | **CONSERVAR** | Protección de datos ejemplar |
| Suites de prueba municipales (295 backend, 105 frontend) | `apps/backend/tests/municipal/**`; `apps/frontend/tests/municipal.*` | **CONSERVAR** | Cobertura amplia de reglas, contrato e invariantes |
| Pantallas y componentes municipales | `apps/frontend/src/features/municipal/**` | **CONSERVAR** | Reutilizan `apiClient` y la sesión del ERP |
| Entrada municipal dentro del ERP | `MainNavigator.js:15,38,162`; `Sidebar.js:27,75-77` | **CONSERVAR** | Acceso integrado para usuarios del ERP con membresía |
| Login, shell y navegador propios de MuniERP | `src/app/MunicipalStandaloneApp.js`; `src/app/municipal/*`; `src/app/navigation/MunicipalStandaloneNavigator.js` | **CONSERVAR** | Experiencia propia legítima, como segundo punto de entrada |
| Logotipo aprobado en Figma | `src/assets/munierp-*-approved.png`; `assets/munierp-*.svg`; `drawable-nodpi/munierp_brand.png` | **CONSERVAR** sin cambios | Solo se reubica en los recursos del flavor `munierp` |
| Accesibilidad de `Input.js` (sin `role="search"`) | `src/components/common/Input.js` | **CONSERVAR** | Corrección general que beneficia también al ERP |
| `debug.keystore` ignorado | `.gitignore` | **CONSERVAR** | Higiene de secretos |
| Inyección de la URL en el *bundle* e input de Gradle | `babel.config.js`; `build.gradle:17-21` | **CONSERVAR** | Se parametriza por flavor |
| Verificación del APK (paquete, nombre, firma, URL) | `scripts/build-munierp-standalone-qa.ps1:42-59` | **CONSERVAR** | Se parametriza por flavor |
| Resolución de Metro con `realpath` | `metro.config.js:8-23,33-38` | **CONSERVAR** | Necesaria con enlaces de dependencias |
| Punto de entrada `App.js` sustituido | `src/app/App.js` | **ADAPTAR** | Restaurar el ERP y crear una entrada MuniERP separada |
| Destino API fijo | `src/constants/api-target.js:16-22` | **ADAPTAR** | Volver a la versión configurable y elegir el destino por variante |
| `applicationId`, nombre, icono, `displayName`, HTML | `build.gradle:100`; `strings.xml`; `AndroidManifest.xml`; `app.json`; `web.cjs` | **ADAPTAR** | Pasar a `productFlavors` y `APP_VARIANT` |
| `cacheVersion` fijo | `metro.config.js:30` | **ADAPTAR** | Incluir variante y destino |
| Workflow de CI filtrado | `.github/workflows/munierp-standalone-qa.yml` | **ADAPTAR** | Suite completa de ambas variantes |
| Comprobación estática y pruebas `standalone*` | `scripts/check-munierp-standalone.cjs`; `tests/municipal.standalone*.test.js` | **ADAPTAR** | Verificar la variante MuniERP y la presencia del ERP |
| Marcas `syntheticMunicipal*` en el cliente | `MunicipalAccess.js:11-13` | **ADAPTAR** | Aislar en `qa/` |
| Modo `standalone` de la guardia Render y su prueba | `municipal-render-config.cjs:15-32`; `tests/municipal/standalone-render-guard.test.js` | **RETIRAR POSTERIORMENTE** | Solo existe para el tercer servicio |
| URL por defecto y mensajes del tercer servicio | `build-munierp-standalone-qa.ps1:3,63-66` | **RETIRAR POSTERIORMENTE** | Sustituir por el destino del flavor |
| Login sintético y sustitución de `resolveAccess` en Render | `municipal-local-qa.cjs:71-109` (modo `--render`) | **RETIRAR POSTERIORMENTE** del entorno desplegado | Mantener solo para la demo local |
| Secciones de independencia en la documentación | `docs/munierp/21-STANDALONE.md`; `22-STANDALONE-FASE1.md` | **RETIRAR POSTERIORMENTE** | Sustituir por un ADR de variantes |

<!-- pagebreak -->

# 11. Cambios necesarios para corregir la separación excesiva

## 11.1 Frontend y Android: de «sustitución» a «variante»

1. Restaurar `apps/frontend/src/app/App.js` a la versión del ERP: `MainNavigator` y *linking*, con la entrada Municipal conservada.
2. Crear `apps/frontend/index.munierp.js` y `apps/frontend/src/web-munierp.jsx`, que registren `MunicipalStandaloneApp`.
3. En `scripts/web.cjs`, seleccionar la entrada, el título y el favicon con `APP_VARIANT=yjnexo|munierp`.
4. Restaurar `api-target.js` configurable: `__DEV__`, QA local y URL de compilación. Cada variante fija su URL al compilar, y la URL QA deja de estar como valor por defecto en el código común.
5. En `build.gradle`, definir `productFlavors`:
   - `yjnexo`: `com.erpsystem`, recursos actuales del ERP.
   - `munierp`: `com.munierp.ia` con sufijo `.qa` para QA, `src/munierp/res` con `strings.xml` e icono `munierp_brand`.
6. Restaurar `strings.xml`, `AndroidManifest.xml` (icono), `app.json` y el HTML del ERP en sus valores de `main`.
7. Conservar los archivos del logotipo aprobado, solo reubicados o referenciados desde el flavor, sin alterarlos.

## 11.2 Backend: de «QA con identidad propia» a «staging del ERP»

1. Añadir a `src/server.js` el montaje condicional: si `MUNICIPAL_ENABLED=1`, construir el servicio y el router con `erpIdentityMiddlewares()` y pasar `municipalRouter` a `createApp`.
2. En producción, exigir además `allowProduction:true`, que se activa solo con la aprobación C-01.
3. Generalizar el adaptador Mongo para recibir el nombre de base desde la configuración, con una guardia de producción equivalente a `qa-guard`: base exclusiva, usuario exclusivo y confirmación explícita (C-05).
4. Mantener `municipal-local-qa.cjs` solo para la demo local en memoria y retirar el modo `--render`.

## 11.3 Despliegue: reevaluación de `munierp-ia-standalone-qa`

| Criterio | Tercer servicio standalone | Staging integrado (recomendado) |
|---|---|---|
| Identidad | Sintética (repite P0-01) | Real del ERP |
| Fidelidad respecto a producción | Baja: otro anfitrión, otro login | Alta: mismo `server.js` |
| Aislamiento de datos | Base `munierp_qa` | Igual: base `munierp_qa` + base ERP de QA |
| Coste y operación | Un servicio y un conjunto de secretos más | Reutiliza `yj-nexo-munierp-qa`, reconfigurado |
| Riesgo para producción | Nulo | Nulo: servicio y bases distintos de `yj-nexo-api` |
| Frontend dedicado | Servido por el backend | Sitio estático de la variante `munierp`, o servido por el *staging* |

**Conclusión técnica.** Un backend separado no aporta ventaja real: el aislamiento lo dan la política por municipio y la base dedicada, no el número de servicios. Un frontend dedicado sí es necesario, como variante de compilación.

**Estrategia de ambientes:**

- Producción: `yj-nexo-api` sin cambios hasta C-01.
- QA: `yj-nexo-munierp-qa`, evolucionado a *staging* integrado cuando se apruebe, sin modificarlo antes de esa decisión.
- Desarrollo: la rama `feature/munierp-standalone`, que debería renombrarse más adelante, por ejemplo a `feature/munierp-extension`.

<!-- pagebreak -->

# 12. Plan de implementación progresivo

Cada fase es independiente y reversible, y no modifica servicios de producción.

| Fase | Objetivo | Tareas | Hallazgos que cierra | Criterio de aceptación |
|---|---|---|---|---|
| **F0 — Restituir el ERP** | La rama vuelve a construir YJ Nexo sin perder MuniERP | §11.1 completo; CI completo | P0-02, P0-03, P0-04, P2-01, P2-05 | Las 105 pruebas municipales del frontend y toda la suite del ERP pasan sin modificar las pruebas de regresión. El *bundle* `yjnexo` contiene `MainNavigator` y `yj-nexo-api`. El *bundle* `munierp` contiene `munierp-standalone-shell`. APK `com.erpsystem` y `com.munierp.ia.qa` compilan. |
| **F1 — Identidad real en QA** | Ejercer la cadena real de identidad | §11.2 pasos 1 y 4; *staging* con base ERP de QA, secretos estables y usuarios QA del ERP; retirar las marcas sintéticas del cliente | P0-01, P1-04, P2-06 | Login con una cuenta QA del ERP muestra las membresías. Desactivar la cuenta en el ERP produce 401 municipal en la siguiente petición. Un admin del ERP sin membresía recibe 403. Reiniciar el servicio no invalida las sesiones. |
| **F2 — Contrato de integración** | Administración municipal sin identificadores internos | Endpoint X-01 de búsqueda de usuarios; endurecer concesiones; `requireMunicipal(permission)` o `security/municipal-rbac.js` | P1-03, P2-02, P2-03 | Alta de membresía por correo; la búsqueda solo devuelve `id` y nombre visible; queda auditada; las pruebas de concesiones cruzadas devuelven 403. |
| **F3 — Retirar duplicaciones** | Eliminar la infraestructura standalone innecesaria | Retirar el modo `standalone` de la guardia Render, su prueba y la URL por defecto del script APK | P1-01 | Ninguna referencia a `munierp-ia-standalone-qa` en código ni documentación vigente; el CI sigue en verde. |
| **F4 — Montaje en producción (C-01/C-05)** | Habilitar MuniERP en `yj-nexo-api` | Flag desactivado por defecto; base `munierp` con usuario dedicado; revisión de seguridad y privacidad | P1-02 | Con el flag apagado, `/api/municipal/v1` → 404 y sin regresión. Con el flag encendido en *staging*, el contrato completo pasa contra Mongo real. Aprobación documentada. |
| **F5 — Android productivo** | Distribución controlada | Keystores propios del flavor `munierp`; `versionCode` incremental; lector nativo de documentos privados | P1-05, P1-06 | Actualización in situ verificada; firma productiva fuera del repositorio; descarga privada en Android sin escribir en almacenamiento compartido. |
| **F6 — IA** | Funcionalidades de IA autorizadas | Definición de casos de uso, base legal y política de datos | P2-04 | Documento de alcance aprobado antes de escribir código. |

<!-- pagebreak -->

# 13. Pruebas necesarias antes de desplegar y criterios de aceptación

## 13.1 Pruebas automatizadas obligatorias

| N.º | Prueba | Criterio de aceptación | Estado actual |
|---|---|---|---|
| T-01 | Suite completa del backend (`npm test --workspace apps/backend`) | 0 fallos | Municipal + `app.test.js`: 295 aprobadas, 22 pendientes. [PENDIENTE] suite completa del ERP |
| T-02 | Suite completa del frontend (`npm test --workspace apps/frontend`) | 0 fallos, sin filtros | Municipal: 102 aprobadas, **3 fallidas** |
| T-03 | Compilación web de ambas variantes | Las dos terminan; contenido verificado por variante | Solo existe la variante MuniERP |
| T-04 | Compilación Android de ambos flavors | `com.erpsystem` y `com.munierp.ia[.qa]`; nombres e iconos correctos | Solo existe MuniERP. [PENDIENTE] Android SDK no ejecutado |
| T-05 | Contrato de repositorio contra Mongo real (las 22 pendientes) | 0 fallos en `munierp_qa` | [PENDIENTE] requiere credenciales Atlas |
| T-06 | Sincronía rutas ↔ OpenAPI | 24 de 24 | Aprobada |
| T-07 | Invariante filtro ↔ regla de lectura | Aprobada | Aprobada |

## 13.2 Pruebas de integración y extremo a extremo (*staging*)

| N.º | Escenario | Resultado esperado |
|---|---|---|
| E-01 | Login con cuenta QA del ERP en la variante MuniERP | 200; membresías visibles |
| E-02 | Desactivar la cuenta en el ERP | Siguiente petición municipal → 401 |
| E-03 | Incrementar `sessionVersion` (cerrar sesión en todos los dispositivos) | Token anterior → 401 |
| E-04 | Admin o superadmin del ERP sin membresía | 403 `MUNICIPAL_MEMBERSHIP_REQUIRED` |
| E-05 | Usuario de SJH contra el municipio ZZZ | 403; municipio inexistente → mismo 403 |
| E-06 | Operador de otra dependencia descarga un documento | 404/403, registrado en bitácora |
| E-07 | Auditor consulta un expediente | Solo campos META |
| E-08 | Reinicio del servicio | Las sesiones vigentes siguen siendo válidas |
| E-09 | `yj-nexo-api` sin flag | `/api/municipal/v1` → 404; `/api/v1` sin cambios |
| E-10 | Instalación paralela y actualización de APK | Ambos paquetes conviven; la actualización conserva los datos |

## 13.3 Criterios de aceptación globales para merge a `main`

1. Los cuatro P0 están cerrados con evidencia.
2. CI completo en verde para las dos variantes.
3. Ningún cambio de comportamiento en YJ Nexo: mismas URL, claves de sesión, nombre, `applicationId` e icono.
4. El módulo municipal permanece desactivado en producción hasta la aprobación de C-01 y C-05.
5. Ningún secreto, contraseña o cadena de conexión en el repositorio ni en la documentación.
6. El logotipo aprobado no se ha alterado.

<!-- pagebreak -->

# 14. Dictamen final

**Dictamen: APTO CON CONDICIONES.**

**Fundamentos:**

1. **[HECHO]** La arquitectura del núcleo de MuniERP IA es una extensión correcta de YJ Nexo ERP:
   - Módulo de dominio dentro del monolito.
   - Identidad del ERP reutilizada mediante una frontera única.
   - Catálogo de permisos municipal independiente.
   - Aislamiento de datos por municipio, dependencia, expediente y confidencialidad, verificado por pruebas.
   - Contrato versionado.
2. **[HECHO]** La separación excesiva se concentra en el frontend y Android (sustitución en lugar de variante) y en los entornos QA (identidad sintética). Ambas se corrigen sin reconstruir MuniERP ni descartar funcionalidades.
3. **[HECHO]** No se justifica un tercer backend (`munierp-ia-standalone-qa`). Sí se justifica un frontend dedicado como variante de compilación.

**Condiciones para pasar a APTO:**

- Cerrar P0-01, P0-02, P0-03 y P0-04 antes de cualquier merge a `main` o despliegue nuevo.
- Cerrar P1-01 a P1-06 antes de habilitar MuniERP con datos reales o en producción.
- Mantener el módulo desactivado en `yj-nexo-api` hasta la aprobación formal de C-01 y C-05.

**Prioridad.** Conservar YJ Nexo ERP como plataforma principal y consolidar MuniERP IA como su extensión municipal integrada, reutilizable y profesional.

<!-- pagebreak -->

# Anexo A. Archivos revisados

| Área | Archivos |
|---|---|
| Backend: núcleo ERP | `apps/backend/src/app.js`; `src/server.js`; `src/middleware/authenticate.js`; `src/middleware/authorize.js`; `src/security/rbac.js`; `src/routes/index.js`; `package.json` |
| Backend: módulo municipal | `src/modules/municipal/index.js`; `README.md`; `http/municipal.router.js`; `http/erp-identity.js`; `http/isolated-app.js`; `policy/access.js`; `policy/context.js`; `policy/permissions.js`; `application/municipal.service.js`; `persistence/scope.js`; `persistence/qa-guard.js`; `persistence/mongo/index.js`; `persistence/mongo/collections.js` |
| Backend: scripts QA | `scripts/municipal-local-qa.cjs`; `scripts/municipal-render-config.cjs`; `scripts/municipal-atlas-qa.cjs`; `scripts/start-munierp-atlas-qa.ps1` |
| Backend: pruebas | `tests/municipal/**` (22 entradas); `tests/municipal/standalone-render-guard.test.js`; `src/tests/app.test.js` |
| Frontend: aplicación | `src/app/App.js`; `src/app/MunicipalStandaloneApp.js`; `src/app/municipal/MunicipalStandaloneLogin.js`; `src/app/municipal/MunicipalStandaloneShell.js`; `src/app/navigation/MunicipalStandaloneNavigator.js`; `src/app/navigation/MainNavigator.js`; `src/components/layout/Sidebar.js`; `src/components/common/Input.js` |
| Frontend: servicios | `src/constants/api-target.js`; `src/constants/index.js`; `src/services/api.js`; `src/context/AuthContext.js`; `src/features/municipal/municipalApi.js`; `src/features/municipal/MunicipalAccess.js`; `src/features/municipal/MunicipalScreen.js`; `src/features/municipal/components/MembershipAdmin.js` |
| Frontend: compilación | `babel.config.js`; `metro.config.js`; `app.json`; `scripts/web.cjs`; `scripts/build-munierp-standalone-qa.ps1`; `scripts/check-munierp-standalone.cjs` |
| Android | `android/app/build.gradle`; `android/app/src/main/AndroidManifest.xml`; `android/app/src/main/res/values/strings.xml`; `res/drawable-nodpi/munierp_brand.png` |
| Frontend: pruebas | `tests/municipal.*.test.js` (16 archivos), en especial `municipal.android-launch`, `municipal.android-target`, `municipal.standalone`, `municipal.standalone-phase1` e `municipal.integration` |
| CI | `.github/workflows/munierp-standalone-qa.yml`; `.gitignore` |
| Documentación | `docs/munierp/03-ARQUITECTURA-CONECTADA.md`; `21-STANDALONE.md`; `22-STANDALONE-FASE1.md`; `contracts/municipal-v1.openapi.yaml` |

# Anexo B. Pruebas ejecutadas y resultados

| Comando | Resultado |
|---|---|
| `npm exec --workspace apps/backend -- mocha --timeout 10000 "tests/municipal/**/*.test.js" "src/tests/app.test.js"` (sin `MONGODB_URI` ni `MUNICIPAL_QA_URI`) | **295 aprobadas, 22 pendientes, 0 fallidas**. Las pendientes requieren Mongo real. |
| `node apps/frontend/scripts/check-munierp-standalone.cjs` | Correcto |
| `npm test --workspace apps/frontend -- --testPathPattern=municipal` | **15 suites: 13 aprobadas, 2 fallidas. 105 pruebas: 102 aprobadas, 3 fallidas** (P0-03). Avisos `act(...)` no bloqueantes en `municipal.admin` y `municipal.frontend`. |
| `EXPO_PUBLIC_API_BASE_URL=/api/v1 npm run build:web --workspace apps/frontend` | Correcto. El *bundle* contiene `munierp-standalone-shell` y no contiene las pantallas comerciales. Salida en `apps/frontend/dist/`, ignorada por Git. |
| `git diff --stat main...HEAD` / `49d6e59..HEAD` | 186 archivos (`main...HEAD`); 31 archivos de la fase standalone |

No se ejecutaron por falta de credenciales o herramientas: la suite completa del ERP, la compilación Android con Gradle, las pruebas Mongo reales y el E2E Playwright.

# Anexo C. Aspectos pendientes de verificar

| N.º | Aspecto | Motivo | Cómo verificar |
|---|---|---|---|
| PV-01 | Configuración real de `yj-nexo-api` y `yj-nexo-munierp-qa` en Render (rama, variables, auto-deploy) | Requiere acceso a Render | Revisión en la consola, sin modificar nada |
| PV-02 | Privilegios efectivos de `munierp_qa_app` y acceso por IP en Atlas | Requiere credenciales Atlas | Ejecutar el preflight de solo lectura |
| PV-03 | Contrato de repositorio contra Mongo real (22 pruebas) | Requiere credenciales Atlas | `repository-contract.mongo.test.js` en `munierp_qa` |
| PV-04 | Suite completa del backend y frontend del ERP | Fuera del alcance de tiempo; puede requerir servicios | `npm test` en ambos *workspaces* |
| PV-05 | Compilación y firma Android, instalación y actualización en dispositivo | Requiere Android SDK y dispositivo autorizado | `gradlew assembleRelease` + `apksigner verify` |
| PV-06 | Formato de los tokens de refresco del ERP (presencia de `kind`) | Requiere revisar `modules/auth` en detalle | Prueba unitaria de emisión y verificación |
| PV-07 | Coincidencia de versiones del `node_modules` enlazado con el `package-lock.json` de esta rama | Dependencias de otro *worktree* | `npm ci` en un *worktree* limpio |

# Anexo D. Glosario

| Término | Significado |
|---|---|
| ADR | *Architecture Decision Record*, registro de una decisión arquitectónica |
| C-01 / C-05 | Dependencias documentadas: montaje del router en el ERP (C-01) y persistencia autorizada (C-05) |
| X-01 | Propuesta de contrato del ERP para resolver usuarios sin exponer datos personales |
| Flavor | Variante de compilación Android con identificador y recursos propios |
| Membresía | Relación usuario–municipio con rol y dependencias, propia de MuniERP |
| META | Alcance de solo metadatos (auditor) |
| *Staging* | Entorno previo a producción que ejecuta el mismo código que producción |
| `resolveAccess` | Función del ERP que valida usuario activo, rol y sesión vigente |
