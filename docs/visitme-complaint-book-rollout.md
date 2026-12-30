# Libro de reclamos — integración móvil, web y Supabase

## Cambios preparados
- RN: entrada «Libro de reclamos», historial paginado por usuario/comunidad, folio, categorías, unidad explícita, adjunto opcional, confirmación reutilizable por UUID ante errores de red, detalle y seguimiento.
- BO y web residente: parche `docs/visitme-complaint-book-bo.patch`, con listado que filtra por comunidad, búsqueda por folio/mensaje, filtros de tipo/estado, detalle, respuesta de administración, avance de estado, historial residente y notificación push de cambio de estado.
- Supabase: `supabase/migrations/20261230135344_complaint_book_security.sql` (misma migración incluida en el parche BO); no se elimina ni transforma el mensaje de registros preexistentes. Se agrega categoría y folio, se limitan permisos por propietario/unidad/rol y se hace privado el bucket. La resolución queda sellada con actor y hora en la base.
- Annie: restringe historial al autor y acceso comunitario a conserjería/administración, porque su cliente privilegiado podría saltar RLS. El comité no recibe acceso a los reclamos privados por defecto.
- Push: el endpoint autenticado del BO guarda bajo RLS, deriva el destinatario desde el registro persistido y verifica membresía/consentimiento antes de notificar. No incluye mensaje ni evidencia en la notificación. El clic lleva al libro de la comunidad activa; si es otra, solicita cambiar de comunidad. Los fallos de entrega se informan después de guardar; no hay cola persistente de reintentos ni garantía de entrega.

## Aplicación del parche (el repositorio APP es de solo lectura en esta sesión)
Desde el proyecto RN:

```sh
PATCH="$PWD/docs/visitme-complaint-book-bo.patch"
git -C ../../APP apply --check "$PATCH"
git -C ../../APP apply "$PATCH"
```

No se deben sobrescribir los cambios locales ajenos en APP ni regenerar el lockfile por este módulo. La migración tiene el mismo ID en ambos repos; **aplicarla una sola vez** desde el dueño de las migraciones compartidas (APP). No ejecutar `db push` sin revisar el historial y las otras migraciones pendientes.

## Verificación local previa a producción

- En un PostgreSQL aislado, vacío y de prueba (15 o superior), ejecutar las assertions de propietario, vecino, staff de la comunidad y staff ajeno, RPC heredada, mutaciones y archivos. Nunca ejecutar esta fixture sobre el proyecto Visitme real.

```sh
createdb visitme_feedback_test
psql -X -v ON_ERROR_STOP=1 -d visitme_feedback_test -f scripts/test-complaint-book.sql
```

- En Supabase de desarrollo, aplicar la migración y regenerar tipos de ambos repos; revisar advisors y las políticas efectivas.
- Probar con cuentas y comunidades de QA: crear reclamo/sugerencia con y sin foto, unidad múltiple, reintento con respuesta ambigua, historial vacío, carga y error, acceso cruzado, inicio de revisión, guardar respuesta, resolver, notificación con permiso habilitado/deshabilitado y cambio de comunidad.
- Verificar subida real de Storage: el servidor debe poblar `owner_id` del objeto al subir con el JWT del residente. Inspeccionar los archivos históricos con dueño nulo; el acceso del staff y autor al adjunto enlazado se determina por el reclamo, no solo por dueño del objeto.
- Probar Android/iOS en dispositivo: teclado, scroll de hoja, cierre y reapertura del borrador, selector de foto, notificaciones y modo oscuro.
- Probar el flujo web con usuario residente y administrador.

## Compatibilidad y decisiones
- El cliente anterior de `insert_feedback` seguirá operando para un residente con una sola unidad activa; rechazará los casos ambiguos para no registrar el reclamo en otra comunidad/unidad.
- Las imágenes del libro ya no deberían enlazarse directamente al bucket público. El BO y los dos clientes actualizados utilizan URLs firmadas temporales. Los links históricos públicos en correos y clientes antiguos dejarán de funcionar después de privatizar el bucket. Coordinar la publicación para evitar esta incompatibilidad.
- El formulario web anterior efectuaba una llamada a una ruta genérica de notificación de creación; el nuevo flujo muestra una confirmación persistida y no envía fotografías ni mensajes de reclamos por email. La confirmación por email no se ha reimplementado.
- El formulario móvil nativo usa el selector de imagen ya instalado en el proyecto. En Expo web no muestra selector de evidencia; para web se usa el proyecto APP.
- No se ha aplicado DDL, enviado push ni realizado despliegue a producción.

## Cierre: avisos sin leer y notificaciones (30-12-2026)

- El estado de lectura vive en Supabase. La migración `20261230160000_complaint_book_read_receipts.sql` versiona cada respuesta o cambio de estado y permite al autor confirmar exactamente la revisión que consultó. Las respuestas históricas aparecen inicialmente sin leer.
- RN consulta novedades en primer plano cada 15 segundos y las integra al mensaje principal del dashboard. Se agregó además el acceso directo y el contador del perfil.
- El parche `docs/visitme-complaint-book-bo-final.patch` incorpora protección contra sobrescritura de respuestas concurrentes, notificación también al editar notas sin cambiar estado, clasificación de envíos parciales y limpieza de suscripciones inválidas del usuario destinatario. Añade indicador y confirmación de lectura en el portal web residente.
- Por defecto el endpoint del libro solo envía push en un despliegue Vercel production con Supabase HTTPS. Para otro despliegue de confianza se requiere `FEEDBACK_PUSH_ENABLED=true`; no habilitarlo en local con credenciales de producción. `false` deshabilita expresamente. Esto no cambia los demás módulos de notificación.
- El fallo de OneSignal no revierte un cambio ya guardado. “Sent” significa aceptado por el proveedor, no confirmación de recepción en el teléfono.
- Se corrigió la fecha de reserva en RN conservando el día de calendario de Supabase y usando America/Santiago para determinar “Hoy”; no requiere DDL.

### Pruebas de cierre

En APP, aplicar primero el parche de recibos de lectura si aún no está aplicado y después el parche final. Desde APP:

```sh
git apply --check ../app-rn/visitme-app/docs/visitme-complaint-book-bo-final.patch
git apply ../app-rn/visitme-app/docs/visitme-complaint-book-bo-final.patch
yarn vitest run lib/assistant/assistant.test.ts lib/feedback-notification.test.ts
```

Ejecutar `scripts/test-complaint-book-read-receipts.sql` en una instancia PostgreSQL desechable y vacía llamada `visitme_feedback_test`. Incluye las pruebas de seguridad originales y la segunda migración. No ejecutarlo contra Supabase local con datos ni producción.

En RN:

```sh
node --test scripts/test-reservation-dates.cjs
```

Antes de publicar: crear un reclamo con evidencia en Android/iOS; responder sin cambiar estado y después resolver; verificar el aviso en web y RN, marcarlo leído en uno y comprobar que se limpia en el otro; probar con una cuenta QA y una suscripción OneSignal activa configurada para el entorno de pruebas. Verificar la compatibilidad de clientes antiguos con el bucket privado y coordinar los despliegues de las dos apps con las migraciones. No se ha desplegado ni aplicado ninguna migración a producción por esta sesión.
