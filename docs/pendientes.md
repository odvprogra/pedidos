# Pendientes

Lo que se sabe que falta o que quedó fuera a propósito. Lo que la rúbrica sí evalúa está en
[rubrica.md](rubrica.md).

## Decisiones por confirmar

Ninguna ADR está pendiente: las 0010 a 0015 se aceptaron el 2026-11-30.

El índice `orders_restaurant_id_status_idx` sobre `(restaurant_id, status)` está propuesto en
[modelo-de-datos.md](modelo-de-datos.md) y no se creó. La recomendación es no crearlo todavía: con
el volumen de un proyecto de curso, `orders_restaurant_id_idx` alcanza. Si se crea, entra en una
migración nueva y reemplaza al de una columna.

## Limitaciones conocidas

- **Sin envío ni pagos.** El alcance termina cuando el restaurante entrega el pedido en el local
  (COMPLETADO).
- **Las imágenes son direcciones web.** El dueño pega un enlace; la app no sube ni guarda archivos.
  Si el sitio ajeno borra la imagen, se muestra el placeholder de la marca
  ([ADR-0014](adr/0014-imagenes-como-direcciones-web.md)).
- **El carrito vive en el navegador.** Se guarda en `localStorage`, no en la base: no se comparte
  entre dispositivos. El total del carrito es una estimación; el que vale es el que calcula el
  backend al confirmar, con los precios de ese momento.
- **Un restaurante por dueño**, con una sola categoría de cocina elegida de una lista fija.
- **Un solo administrador**, que el backend crea al arrancar con `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
  No hay pantalla para crear otro ni para cambiar su contraseña.
- **Los estados cambian con una acción por paso** (`POST .../orders/{id}/accept`,
  `start-preparing`, `mark-ready`, `mark-picked-up`), no con el `PATCH /orders/{id}/status` que el
  enunciado da como ejemplo. Así cada paso tiene su permiso y su regla, y no se puede pedir un
  estado arbitrario. Detalle en [convenciones/api.md](convenciones/api.md).
- **Los nombres del código no son los del enunciado:** PENDIENTE es `PLACED` y COMPLETADO es
  `PICKED_UP`. La interfaz sí usa los del enunciado. La tabla completa está en
  [rubrica.md](rubrica.md#nombres-del-enunciado-y-nombres-del-código).
- **Los pedidos en vivo necesitan la pestaña abierta.** No hay notificaciones push, y las conexiones
  viven en la memoria de una sola instancia del backend
  ([ADR-0015](adr/0015-pedidos-en-vivo-con-server-sent-events.md)).
- **Una sola pestaña del panel del dueño por ventana.** Cada una abre dos conexiones en vivo y el
  navegador permite seis por servidor: con tres pestañas la app se queda esperando.
- **No se recupera una contraseña olvidada.** De la cuenta solo se edita el teléfono del cliente.
- **Los E2E corren solo en Chrome**, de a uno, y cada corrida tarda unos minutos porque levanta el
  backend y el frontend.
- **Las dependencias se instalan con `npm ci`**, que nunca cambia el `package-lock.json`. `npm install`
  en `frontend/` se corre solo para agregar o actualizar un paquete, con Node 24 y npm 11.19.1, las
  versiones de la CI: con otra, npm puede reescribir el lockfile y dejarlo distinto del que la CI
  espera.

## Mejoras futuras

Quedaron analizadas y sin aplicar porque la rúbrica no las evalúa. Van en dos pull requests.

### Anuncios y panel del administrador (`fix/anuncios-y-panel`, unas 400 líneas)

- **Anuncios.** Tres páginas todavía tienen su propio `<p aria-live>`: el menú del restaurante, el
  carrito y los pedidos del dueño. Pasan a una pieza `AnnouncementSlot` en `shared/ui/live-region`,
  con la misma forma que `NoticeSlot` (anuncia, retira y se retira sola al destruirse), como pide la
  [ADR-0012](adr/0012-region-fija-para-anunciar.md). Sus specs pasan a leer
  `TestBed.inject(Announcer).shown()`. `app-pagination` también tiene un `aria-live` y queda como
  está.
- **Una fila que ya no existe.** Si el admin actúa sobre una cuenta o un restaurante que
  desapareció (`404`), el panel hoy muestra el error genérico. Debería avisar "No encontramos ese
  restaurante. Actualizamos la lista.", recargar la misma página y llevar el foco al título.
- **Página vacía.** Si la página pedida quedó vacía y no es la primera, pedir la última.
- **Esqueleto.** Que el esqueleto de carga use las mismas columnas que la tabla
  (`md:grid-cols-accounts`, `md:grid-cols-restaurants`), con el encabezado en un `<ng-template>`.
- **Píldora del total.** Mostrarla solo cuando hay al menos un elemento.

### Contraste de los botones mientras trabajan (`fix/contraste-botones`, unas 130 líneas)

Mientras un botón espera la respuesta se muestra con opacidad, y el texto queda por debajo del
4,5:1 que pide WCAG AA. Medido:

| Botón                          | Hoy                                   | Propuesta                                          |
| ------------------------------ | ------------------------------------- | -------------------------------------------------- |
| Principal (blanco sobre marca) | 3,26:1 con `opacity-70`               | Sin opacidad mientras trabaja: 4,86:1              |
| Secundario                     | Neutro 4,25, peligro 2,76, éxito 2,88 | Sin opacidad mientras trabaja                      |
| "Cerrar sesión" del encabezado | 2,97:1                                | `aria-disabled:bg-brand-strong` (6,52:1) y spinner |

Ninguna opacidad sobre el color de marca llega a 4,5:1 (con 0,9 da 4,37). La propuesta separa dos
casos con un input `working` en el botón: trabajando (cursor de espera, sin sombra, sin opacidad) y
bloqueado (`opacity-70`, `cursor-not-allowed`).

### Después de la auditoría de UX (2026-11-28)

La auditoría de todas las pantallas se aplicó en las ramas `feat/tablero-del-dueno`,
`feat/menu-y-carrito`, `feat/busqueda` y `feat/filtros-del-admin`. Quedaron afuera:

- **Miniaturas en el carrito.** Habría que guardar `imageUrl` en el carrito de `localStorage`, que
  está descrito en [modelo-de-datos.md](modelo-de-datos.md#el-carrito) (regla 3).
- **Volver del menú a la lista con los mismos filtros.** "‹ Restaurantes" lleva a la lista sin
  filtros; el botón atrás del navegador sí los conserva.
- **El vacío equivocado por un instante.** Al quitar filtros, el vacío de "todavía no hay…" puede
  verse hasta que llega la respuesta nueva. Se arregla eligiendo el texto según los filtros con que
  se pidió el resultado que se ve.
- **Dos conexiones en vivo en el tablero del dueño.** El contador de pendientes del header y el
  tablero abren cada uno su `EventSource` al mismo canal. Lo prolijo es que compartan una. Con HTTP/2
  no importa.
- **Buscar también en los productos.** La búsqueda pública mira el nombre del local; buscar platos
  cruza `restaurant` y `catalog` y necesita el módulo de lectura del punto 6 de
  [hacia-produccion.md](hacia-produccion.md).

### Después de los datos de contacto (2026-11-29)

El punto 3 de [hacia-produccion.md](hacia-produccion.md) dejó afuera:

- **Verificar el teléfono.** Se valida el formato, pero no se manda un código por SMS como hacen
  PedidosYa o Rappi: un número mal escrito llega igual al local.
- **El teléfono en los pedidos terminados.** La interfaz lo muestra solo en el tablero "En curso",
  pero la API lo sigue devolviendo en los pedidos terminados y en la lista del admin. Lo prolijo
  sería que el backend lo quite una vez que el pedido termina.
- **Notas por producto.** Hay una sola nota por pedido; "sin cebolla" no dice en cuál plato.
- **"Cómo llegar" busca el texto de la dirección.** El local no guarda coordenadas, así que Google
  Maps interpreta la dirección como puede ("Calle Sucre 245" existe en varias ciudades).
- **Motivo "Otro" con texto libre.** La lista tiene tres motivos fijos.

### Después de la revisión de arquitectura (2026-11-30)

`architecture-reviewer` revisó todo lo que no estaba en `main` y se aplicó casi todo. Quedaron afuera:

- **Dobles de prueba en el árbol de la app.** `core/live/fake-event-sources.ts` y
  `shared/utils/fake-media-query-list.ts` están al lado de lo que simulan y solo los importan los
  specs, así que no entran en el build. Moverlos a una carpeta propia pide un alias y una regla nueva
  de ESLint.
- **La espera fija de los tests de bloqueo.** `OrderLockingTest`, `RestaurantLockingTest` y
  `AccountLockingTest` esperan medio segundo para comprobar que la segunda transacción está
  bloqueada. Es parte de las ADR-0010 y 0011.
- **Suspender una cuenta no corta su canal en vivo abierto.** Sigue recibiendo el id y el estado de
  sus pedidos hasta que la conexión termina (30 minutos como mucho); cualquier otra petición responde
  `401`.

### Otras

- Correr los E2E también en Firefox y WebKit.

Lo que hace falta para salir al mercado (subir imágenes, SEO, seguridad de las cuentas, despliegue y
lo que queda de la búsqueda) está analizado y ordenado en [hacia-produccion.md](hacia-produccion.md).
