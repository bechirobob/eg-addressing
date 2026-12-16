// Every string of the guided tour, in both languages. Step copy is keyed by the ids in
// src/components/tour/steps.ts; the type below fails to compile if either language misses one.
// Bodies use a small markup the tour card renders: a blank line starts a new paragraph,
// **words** are highlighted, and [[blue]] draws a swatch of that stage colour.
import type { TourSection, TourStepId } from "@/components/tour/steps";

export interface TourStepText {
  title: string;
  body: string;
}

export interface TourText {
  ui: {
    guide: string;
    stepOf: string;
    next: string;
    back: string;
    done: string;
    skip: string;
    close: string;
    resumed: string;
    startOver: string;
    loading: string;
  };
  sections: Record<TourSection, string>;
  steps: Record<TourStepId, TourStepText>;
}

export const tourText: Record<"en" | "es", TourText> = {
  en: {
    ui: {
      guide: "Guided tour",
      stepOf: "Step {n} of {total}",
      next: "Next",
      back: "Back",
      done: "Finish",
      skip: "Skip tour",
      close: "Close the tour",
      resumed: "Picked up where you left off",
      startOver: "Start over",
      loading: "Opening the next page",
    },
    sections: {
      shell: "The console",
      overview: "Overview",
      map: "Map",
      addresses: "Addresses",
      record: "Address record",
      places: "Places",
      requests: "Requests",
      field: "Field visits",
      review: "Evidence review",
      corrections: "Corrections and disputes",
      releases: "Releases",
      activity: "Activity log",
      system: "System status",
    },
    steps: {
      intro: {
        title: "Welcome to the register console",
        body: "This console follows Equatorial Guinea's **national address register** as it grows, from a resident's request to a published code.\n\nEverything here is **simulated**. No address, person or decision in it is real. Press Escape to pause the tour at any time.",
      },
      nav: {
        title: "Sections and their colours",
        body: "The sections follow the work in order: the register, then requests, field visits, evidence review and publication.\n\nEach stage keeps one colour on every page: [[blue]] blue for requests, [[teal]] teal for field visits, [[magenta]] magenta for evidence and [[green]] green for the register. [[red]] Red always means **someone has to act**.",
      },
      rail: {
        title: "Make room",
        body: "This button folds the sidebar to a strip of icons, and so does the **[** key. Tables then get the whole width. The console remembers your choice.",
      },
      tabs: {
        title: "Getting around",
        body: "The four busiest sections sit along the bottom: Overview, Map, Addresses and Requests. **More** opens every other section.\n\nEach stage keeps one colour on every page: [[blue]] blue for requests, [[teal]] teal for field visits, [[magenta]] magenta for evidence and [[green]] green for the register. [[red]] Red always means **someone has to act**.",
      },
      search: {
        title: "Find anything",
        body: "Type a **code**, a request number or a place name to jump straight to it.\n\nOn a computer, Command K or Control K opens search from any page.",
      },
      "overview-stats": {
        title: "The day in numbers",
        body: "Four counts for today: addresses added, requests received, field visits and evidence decisions. Each is compared with **the same time last week**.\n\nThe chart shows the chosen count day by day. The dashed line is the **7-day average**, and today's bar is pale because the day is not over yet.",
      },
      "overview-now": {
        title: "Right now",
        body: "The register's standing figures, refreshed every few seconds: addresses on the register, codes the public can look up, requests in progress and agents out in the field.\n\nThe last row is the one residents feel most: the **median days from request to address**. Select any row to open its page.",
      },
      "overview-gauges": {
        title: "How well the service is working",
        body: "Four meters, each a share out of 100. The lit bars show where it stands now and the black mark shows where it stood **30 days earlier**. The figure on the right says how fast it moved.\n\nWatch **field points within 5 m** most closely. A code's square is 5 m wide, so a looser GPS fix can name the neighbour's square.",
      },
      "overview-line": {
        title: "Where the register is heading",
        body: "The [[green]] green line is the register so far. The dashed line carries **today's national pace** forward to the ceiling of all mapped buildings.\n\nThe sentence under the chart names the month the country is covered and the province that will finish last.",
      },
      "overview-provinces": {
        title: "Province by province",
        body: "Provinces are ranked by **when each will be fully covered** at its own pace.\n\nA [[green]] green arrow means a province is speeding up and a [[red]] red one means it is slowing down. Select a province to see its districts.",
      },
      "overview-queues": {
        title: "Where work is waiting",
        body: "Each row is one step of the work, with how many items are open and how long they have waited.\n\nWhen the oldest item is **past the step's time limit**, its wait turns [[red]] red. That is the row to ask about. The small bars show how much left the step in each of the last 24 hours.",
      },
      "map-canvas": {
        title: "The national map",
        body: "Every address, open request and today's field visits on one map. Drag to move, and scroll or pinch to zoom.\n\nFrom far away you see **500 m areas**, darker where more addresses are registered. Zoom in for points, then buildings, then the **5 m squares** a code names.",
      },
      "addresses-table": {
        title: "The register as a list",
        body: "One row per address, with the most recent change first. The filters above narrow it by place or state.\n\nA green tag means done, such as a **public code**. A grey tag means the record is still moving, and a red one means someone has to act. Select a code to open its record.",
      },
      "record-head": {
        title: "One address record",
        body: "**The code is the address.** The copy button puts it on the clipboard, ready for a letter, a form or a phone message.\n\nThe two tags say where the record and its code stand. A **public** code can be given to anyone. A **reserved** code waits for the next daily release.",
      },
      "record-story": {
        title: "How a code reads",
        body: "A code reads from big to small: **region**, then **area**, then **square**.\n\nThe region is Bioko, Río Muni or Annobón. The area is a block of 500 by 500 m, and the square is a 5 m cell inside it, given by its row and column.",
      },
      "requests-table": {
        title: "Requests",
        body: "Every request to register an address, whether it came from a resident, a field sweep, an import or the registry office. Each row shows where it stands and **how long it has waited**. The coloured icon under **From** says where it came from; choose one in the key above the table to see only those.\n\nA request ends on the register, rejected, or closed because the place is already registered. Select a number to see its whole timeline.",
      },
      "field-figures": {
        title: "Field visits",
        body: "An agent goes to the gate, fixes its position by GPS and photographs it. On the left, every open visit by where it stands. A [[red]] red bar is a **visit to repeat**, because its evidence failed the check.\n\nOn the right, **today's pace**: visits captured in each hour, set against yesterday at the same time.",
      },
      "review-queue": {
        title: "Evidence review",
        body: "Nothing reaches the register until the GIS team has checked a visit's photos, GPS track and point. The oldest visit waits at the top.\n\nKeep an eye on **GPS accuracy**. A point worse than 5 m can name the wrong square.",
      },
      "corrections-tabs": {
        title: "Corrections and disputes",
        body: "A record never changes quietly. **Every change goes through a case** that anyone with access can follow.\n\nA correction fixes a position, a name or a detail. A dispute challenges a record, for example a duplicate or a contested name.",
      },
      "releases-locked": {
        title: "Publication",
        body: "Codes reach the public in **daily releases** for lookup. Each release is a fixed list, so you can always say what was public and when.\n\n**Signage exports stay locked** until the signage authority signs. Nothing for street plates leaves the console before then.",
      },
      "activity-table": {
        title: "Every change, kept for good",
        body: "Each row is one change: when it happened, to what, the states it moved between and **who did it**. Nothing is ever deleted from this log.\n\nThe dot uses the stage colours, so a run of [[red]] red dots stands out straight away.",
      },
      finish: {
        title: "That is the console",
        body: "You have seen the parts that matter most. Places and System status are in the menu when you need them.\n\nOpen the tour again at any time from **Guided tour** in the sidebar, or the compass at the top of a phone.",
      },
    },
  },
  es: {
    ui: {
      guide: "Visita guiada",
      stepOf: "Paso {n} de {total}",
      next: "Siguiente",
      back: "Atrás",
      done: "Terminar",
      skip: "Saltar la visita",
      close: "Cerrar la visita",
      resumed: "Retomamos donde lo dejó",
      startOver: "Empezar de nuevo",
      loading: "Abriendo la página siguiente",
    },
    sections: {
      shell: "La consola",
      overview: "Resumen",
      map: "Mapa",
      addresses: "Direcciones",
      record: "Registro de una dirección",
      places: "Territorio",
      requests: "Solicitudes",
      field: "Visitas de campo",
      review: "Revisión de pruebas",
      corrections: "Correcciones y disputas",
      releases: "Publicaciones",
      activity: "Registro de actividad",
      system: "Estado del sistema",
    },
    steps: {
      intro: {
        title: "Bienvenido a la consola del registro",
        body: "Esta consola sigue el crecimiento del **registro nacional de direcciones** de Guinea Ecuatorial, desde la solicitud de un vecino hasta el código publicado.\n\nTodo lo que verá está **simulado**. Ninguna dirección, persona o decisión es real. Pulse Escape para pausar la visita cuando quiera.",
      },
      nav: {
        title: "Las secciones y sus colores",
        body: "Las secciones siguen el orden del trabajo: el registro, después las solicitudes, las visitas de campo, la revisión de pruebas y la publicación.\n\nCada etapa conserva su color en todas las páginas: [[blue]] azul para las solicitudes, [[teal]] turquesa para las visitas, [[magenta]] magenta para las pruebas y [[green]] verde para el registro. [[red]] El rojo siempre indica que **alguien tiene que actuar**.",
      },
      rail: {
        title: "Ganar espacio",
        body: "Este botón pliega la barra lateral a una franja de iconos, y la tecla **[** también. Las tablas ocupan entonces todo el ancho. La consola recuerda su elección.",
      },
      tabs: {
        title: "Cómo moverse",
        body: "Las cuatro secciones más usadas están abajo: Resumen, Mapa, Direcciones y Solicitudes. **Más** abre todas las demás.\n\nCada etapa conserva su color en todas las páginas: [[blue]] azul para las solicitudes, [[teal]] turquesa para las visitas, [[magenta]] magenta para las pruebas y [[green]] verde para el registro. [[red]] El rojo siempre indica que **alguien tiene que actuar**.",
      },
      search: {
        title: "Encontrar cualquier cosa",
        body: "Escriba un **código**, un número de solicitud o el nombre de un lugar para ir directamente a él.\n\nEn un ordenador, Comando K o Control K abre la búsqueda desde cualquier página.",
      },
      "overview-stats": {
        title: "El día en cifras",
        body: "Cuatro recuentos de hoy: direcciones añadidas, solicitudes recibidas, visitas de campo y decisiones sobre pruebas. Cada uno se compara con **la misma hora de la semana pasada**.\n\nEl gráfico muestra el recuento elegido día a día. La línea discontinua es la **media de 7 días**, y la barra de hoy está más clara porque el día aún no ha terminado.",
      },
      "overview-now": {
        title: "Ahora mismo",
        body: "Las cifras del registro, actualizadas cada pocos segundos: direcciones en el registro, códigos que el público puede consultar, solicitudes en curso y agentes en el campo.\n\nLa última fila es la que más notan los vecinos: la **mediana de días entre la solicitud y la dirección**. Pulse una fila para abrir su página.",
      },
      "overview-gauges": {
        title: "Cómo funciona el servicio",
        body: "Cuatro medidores, cada uno una proporción sobre 100. Las barras encendidas marcan el valor actual y la marca negra, el de **hace 30 días**. La cifra de la derecha dice cuánto se ha movido.\n\nVigile sobre todo los **puntos de campo a menos de 5 m**. El cuadrado de un código mide 5 m, así que una posición GPS menos precisa puede nombrar el cuadrado del vecino.",
      },
      "overview-line": {
        title: "Hacia dónde va el registro",
        body: "La línea [[green]] verde es el registro hasta hoy. La discontinua prolonga **el ritmo nacional de hoy** hasta el techo de todos los edificios cartografiados.\n\nLa frase bajo el gráfico indica el mes en que quedará cubierto el país y la provincia que terminará la última.",
      },
      "overview-provinces": {
        title: "Provincia por provincia",
        body: "Las provincias se ordenan según **cuándo quedará cubierta cada una** a su propio ritmo.\n\nUna flecha [[green]] verde indica que la provincia acelera y una [[red]] roja, que va más despacio. Pulse una provincia para ver sus distritos.",
      },
      "overview-queues": {
        title: "Dónde espera el trabajo",
        body: "Cada fila es un paso del trabajo, con cuántos asuntos hay abiertos y cuánto llevan esperando.\n\nCuando el más antiguo **supera el plazo del paso**, su espera se pone [[red]] roja. Esa es la fila por la que preguntar. Las barras pequeñas muestran cuánto salió del paso en cada una de las últimas 24 horas.",
      },
      "map-canvas": {
        title: "El mapa nacional",
        body: "Todas las direcciones, las solicitudes abiertas y las visitas de hoy en un solo mapa. Arrastre para moverse y use la rueda o los dedos para acercar.\n\nDe lejos se ven **áreas de 500 m**, más oscuras donde hay más direcciones registradas. Al acercarse aparecen los puntos, luego los edificios y por último los **cuadrados de 5 m** que nombra un código.",
      },
      "addresses-table": {
        title: "El registro en forma de lista",
        body: "Una fila por dirección, con el cambio más reciente primero. Los filtros de arriba la acotan por lugar o estado.\n\nUna etiqueta verde indica que está hecho, por ejemplo un **código público**. Una gris indica que el registro sigue en curso, y una roja que alguien tiene que actuar. Pulse un código para abrir su ficha.",
      },
      "record-head": {
        title: "Una ficha de dirección",
        body: "**El código es la dirección.** El botón de copiar lo deja en el portapapeles, listo para una carta, un formulario o un mensaje.\n\nLas dos etiquetas dicen en qué punto están la ficha y su código. Un código **público** se puede dar a cualquiera. Uno **reservado** espera a la próxima publicación diaria.",
      },
      "record-story": {
        title: "Cómo se lee un código",
        body: "Un código se lee de lo grande a lo pequeño: **región**, luego **área** y luego **cuadrado**.\n\nLa región es Bioko, Río Muni o Annobón. El área es un bloque de 500 por 500 m, y el cuadrado es una celda de 5 m dentro de él, dada por su fila y su columna.",
      },
      "requests-table": {
        title: "Solicitudes",
        body: "Todas las solicitudes para registrar una dirección, vengan de un vecino, de un barrido de campo, de una importación o de la oficina del registro. Cada fila muestra en qué punto está y **cuánto lleva esperando**. El icono de color en **Origen** indica de dónde vino; elija uno en la clave sobre la tabla para ver solo esos.\n\nUna solicitud termina en el registro, rechazada o cerrada porque el lugar ya estaba registrado. Pulse un número para ver todo su recorrido.",
      },
      "field-figures": {
        title: "Visitas de campo",
        body: "Un agente va hasta la puerta, fija su posición con GPS y la fotografía. A la izquierda, cada visita abierta según dónde está. Una barra [[red]] roja es una **visita que hay que repetir**, porque sus pruebas no superaron la revisión.\n\nA la derecha, **el ritmo de hoy**: visitas capturadas en cada hora, frente a ayer a la misma hora.",
      },
      "review-queue": {
        title: "Revisión de pruebas",
        body: "Nada entra en el registro hasta que el equipo SIG revisa las fotos, el recorrido GPS y el punto de la visita. La visita más antigua está arriba.\n\nFíjese en la **precisión GPS**. Un punto con más de 5 m de error puede nombrar el cuadrado equivocado.",
      },
      "corrections-tabs": {
        title: "Correcciones y disputas",
        body: "Una ficha nunca cambia sin dejar rastro. **Todo cambio pasa por un caso** que cualquiera con acceso puede seguir.\n\nUna corrección arregla una posición, un nombre o un dato. Una disputa impugna una ficha, por ejemplo un duplicado o un nombre discutido.",
      },
      "releases-locked": {
        title: "Publicación",
        body: "Los códigos llegan al público en **publicaciones diarias** para su consulta. Cada publicación es una lista cerrada, así que siempre se puede decir qué era público y cuándo.\n\n**Las exportaciones para placas siguen bloqueadas** hasta que firme la autoridad de señalización. Hasta entonces no sale de la consola nada para las placas de las calles.",
      },
      "activity-table": {
        title: "Cada cambio, guardado para siempre",
        body: "Cada fila es un cambio: cuándo ocurrió, a qué afectó, entre qué estados pasó y **quién lo hizo**. Nunca se borra nada de este registro.\n\nEl punto usa los colores de las etapas, así que una serie de puntos [[red]] rojos salta a la vista.",
      },
      finish: {
        title: "Esta es la consola",
        body: "Ya ha visto lo más importante. Lugares y Estado del sistema están en el menú cuando los necesite.\n\nPuede repetir la visita cuando quiera desde **Visita guiada** en la barra lateral, o con la brújula en la parte superior del móvil.",
      },
    },
  },
};
