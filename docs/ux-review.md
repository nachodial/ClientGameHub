# Relevamiento de UX de GameHub

Recorrí en Chromium el Inicio, el catálogo, el detalle de juego, la búsqueda de partidas, la creación de una sala privada, el ingreso a una sala pública, la espera, el tablero, la reconexión y las pantallas de cuenta. Usé anchos de 320, 375, 768 y 1280 px, temas claro y oscuro y datos de prueba para la API y los eventos en tiempo real. Las capturas locales están en `test-results/ux-review/`.

## Hallazgos y ajustes aplicados

| Área                   | Qué encontré                                                                                                                                                                                                                | Qué cambió                                                                                                                                                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Listado                | A 375 px, el primer botón «Unirse» terminaba en x = 857 px. La tabla desplazaba la acción principal fuera de la pantalla.                                                                                                   | En celular y tablet, cada fila se presenta como una ficha con su acción a la vista. Se puede ordenar y paginar. En escritorio, la tabla conserva sus columnas y ordenamiento. La disponibilidad y el ingreso usan la misma lógica en ambas vistas. |
| Búsqueda y filtros     | La búsqueda anunciaba códigos aunque la API solo consulta apodos. Algunos valores quedaban cortados y era difícil recuperar resultados tras una búsqueda vacía.                                                             | La búsqueda indica qué acepta. Los filtros tienen etiquetas asociadas y más espacio. La vista vacía ofrece restablecer la búsqueda. Una sala llena muestra el motivo como texto.                                                                   |
| Ficha de juego         | En celular, una ilustración grande repetía el nombre del juego y empujaba el listado hacia abajo. «Buscar partida» abría un segundo listado.                                                                                | El encabezado ocupa menos altura y «Buscar partida» abre la pestaña del propio juego.                                                                                                                                                              |
| Inicio y navegación    | Había botones «Jugar» y acciones sociales sin destino. «Amigos» y «Actividad» desde otras rutas apuntaban a fragmentos de la página actual. El encabezado también desbordaba a 768 px.                                      | Inicio ofrece accesos funcionales a Partidas y al catálogo. Los datos ilustrativos están identificados. Los enlaces sociales vuelven a su sección y la navegación se repliega a anchos intermedios.                                                |
| Formularios y mensajes | El diálogo de creación podía quedar alto para una pantalla corta. Algunos campos carecían de etiqueta asociada y el control de cierre se anunciaba en inglés. El catálogo aún anunciaba una función disponible como futura. | El diálogo se desplaza dentro de la pantalla y los campos tienen nombre accesible. El cierre y los estados de ingreso usan mensajes breves en español. El catálogo ya ofrece buscar partida.                                                       |

## Decisiones de producto acordadas

### 1. Qué debería hacer Inicio

La prioridad es la persona que vuelve a jugar. Crear una partida e invitar a alguien tiene precedencia sobre buscar una partida abierta. Inicio ofrece volver a la sala de espera o retomar la partida en juego, con prioridad para esta última. Si no hay una partida propia activa, muestra los juegos reales del catálogo con acceso a sus partidas. Amigos y Actividad se ocultan hasta que haya datos reales.

### 2. Dónde encontrar una partida propia

«Mis partidas» vive como pestaña de «Partidas» y da acceso a las partidas en espera, en juego, finalizadas y canceladas en las que participó la persona. Al volver de una sala de espera o de un tablero se recuperan los filtros y la posición del listado. El aviso flotante se reserva para un plazo de reconexión activo.

### 3. Qué promete un enlace de invitación

Un enlace de invitación muestra el juego, quién invita y si hay lugar. La persona elige «Unirse». Si ya participa, se la lleva a donde corresponda según el estado. Cuando la invitación no permite ingresar, se explica el motivo y se ofrece ver otras partidas del mismo juego, si se puede identificar.

### 4. Cómo termina una partida

Desde el listado, «Ver tablero final» abre el estado final y el resultado. La revancha queda en el backlog, vinculada al futuro sistema de notificaciones. La sala de espera conserva su flujo actual. El alcance sigue siendo la beta de sesiones, catálogo, partidas y juego en tiempo real.

Usamos el [glosario de GameHub](glosario.md) para nombrar cada paso del recorrido.
