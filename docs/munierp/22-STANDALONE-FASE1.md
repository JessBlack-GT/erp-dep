# MuniERP IA — Mejoras fase 1: despliegue QA independiente

> **Nota F0 (2026-11-30):** sustituido por [`23-VARIANTES-F0.md`](23-VARIANTES-F0.md) en lo relativo al punto de entrada, al destino de API y a la identidad Android. MuniERP IA es una variante de compilación del mismo código que YJ Nexo ERP, no una sustitución. Este documento se conserva como historial.

**Estado:** preparado para pruebas. Este documento no autoriza datos reales, un deploy automático ni un merge a `main`.

## Contratos de aislamiento

- Render municipal previo `yj-nexo-munierp-qa`: rama `integration/munierp-atlas-qa`, sin `MUNICIPAL_QA_DEPLOYMENT`. **No modificar.**
- Render web standalone **nuevo**: rama `feature/munierp-standalone`, nombre `munierp-ia-standalone-qa` (Render puede añadir un sufijo a la URL), variable `MUNICIPAL_QA_DEPLOYMENT=standalone`.
- `NODE_ENV=test`, `MUNICIPAL_QA_RENDER_ENABLED=1`, `RENDER=true` asignado por Render, `PORT` asignado por Render. El arranque rechaza `main`, PR, modo producción y el hostname del servicio anterior.
- **Sin producción:** se conserva la guardia de Atlas `munierp_qa` y usuarios exclusivamente sintéticos. No introducir información ciudadana ni credenciales comerciales.
- No se debe desplegar la web desde `main` ni sustituir `yj-nexo-api` o `yj-nexo-munierp-qa`.

## Configuración manual del servicio nuevo (solo tras revisar las pruebas)

| Campo | Valor |
|---|---|
| Nombre | `munierp-ia-standalone-qa` |
| Repositorio | `JessBlack-GT/erp-dep` |
| Rama | `feature/munierp-standalone` |
| Runtime / región | Node / Virginia |
| Directorio raíz | vacío |
| Build Command | `npm ci --include=dev && EXPO_PUBLIC_API_BASE_URL=/api/v1 npm run build:web --workspace apps/frontend` |
| Start Command | `node apps/backend/scripts/municipal-local-qa.cjs --render` |
| Health Check | `/qa-ready` |
| Auto deploy | desactivado, durante QA |

Variables privadas del **nuevo** servicio: `NODE_ENV=test`, `MUNICIPAL_QA_DEPLOYMENT=standalone`, `MUNICIPAL_QA_RENDER_ENABLED=1`, `MUNICIPAL_QA_URI` (usuario de Atlas **exclusivo** del entorno municipal QA, database `munierp_qa`), `MUNICIPAL_QA_AUTHORIZED` (valor aprobado con formato `AAAA-MM-DD|responsable|munierp_qa`) y `MUNICIPAL_QA_USERS_JSON` (tres credenciales sintéticas, distintas y de 32 caracteres hexadecimales). **No** escribir valores privados en repositorio, consola compartida, screenshots o chat. Respetar filtros IP de Atlas.

**No crear el servicio con variables incompletas:** el backend rechazará arrancar o el preflight de Mongo fallará; verificar además el consumo permitido del plan de Render. No copiar una URI de producción.

## Criterios de validación

1. Probar localmente `npm exec --workspace apps/backend -- mocha --timeout 10000 tests/municipal/render-qa.test.js tests/municipal/standalone-render-guard.test.js` y tests Jest y build web.
2. Crear un servicio **nuevo**, separado de los dos existentes, sin auto-deploy y sin datos reales.
3. Solicitar `GET /qa-ready` → HTTP 200, `{"ok":true}`. Verificar HTML nuevo con logo aprobado; API no autorizada debe responder 401 y rutas inexistentes 404.
4. Verificar roles con usuarios sintéticos; pantalla, solicitudes, historial, permisos 401/403/404. Guardar evidencia sin credenciales.
5. Tras validar HTTPS y contrato, compilar el APK con el destino explícito: `pwsh -NoProfile -File apps/frontend/scripts/build-munierp-standalone-qa.ps1 -ApiBaseUrl https://munierp-ia-standalone-qa.onrender.com/api/v1`. Sustituir por URL exacta de Render si tiene sufijo.
6. El script del APK comprueba paquete, firma y **URL seleccionada**, y Gradle vuelve a crear el JS al cambiar el host. Probar una instalación/actualización Android en dispositivo autorizado.

**Rollback:** no se modifica el servicio original. Si el standalone nuevo falla, detener su despliegue, revisar los logs y seguir usando el QA antiguo; el APK anterior sigue apuntando al antiguo QA hasta que se recompila explícitamente.

## Pendientes fuera de la fase 1

Autenticación ciudadana real, firma productiva, lector privado nativo, integración E2E HTTPS + Atlas con capturas, paginación Mongo en servidor, separación de paquetes y auditoría legal/privacidad. No se declaran resueltos en esta fase.
