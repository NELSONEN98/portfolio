import { useCallback, useEffect, useRef, useState } from "react";

import EmojiAnillo from "./EmojiAnillo";
import { emojiPorId } from "../emojis";
import { warmDanio } from "../roster";
import { ms } from "../theme";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import RivalHand from "./RivalHand";
import { HeartShieldIcon } from "./icons";
import { CONFETI_PAPELES } from "./confeti";

/* Un peleador: el dibujo, el nombre y sus dos números.
 *
 * El color no dice qué posición ocupa sino en qué estado está, y por eso
 * sale todo de una sola variable CSS (--side): dorado el que tira, blanco
 * el que espera, morado el maldito. Con el color atado a la posición, en
 * online te cambiaba según hubieras creado la sala o entrado.
 */
export default function Fighter({
  jugador,
  lado,
  /* En qué celda del dibujo cae este asiento. Va separado de `lado` porque
     son dos cosas distintas: `lado` es QUIÉN es —su color, su fase de
     dibujo, a quién le llega un golpe— y `celda` es DÓNDE se dibuja, que en
     online depende de quién esté mirando. Mezclarlos fue lo que obligó al
     `flip` a existir. */
  celda = 0,
  activo,
  ganador,
  perdedor,
  mostrarMano,
  /* ►► Dónde van las cartas del rival. Tres sitios posibles. ◄◄
   *
   *  · `renglon`  — a la derecha del puntaje, en su mismo renglón. Es donde
   *    estuvieron siempre y donde siguen en las mesas de dos y de tres: ahí
   *    el renglón mide la pantalla entera y sobra lugar.
   *  · `pila`     — debajo del dibujo. En la mesa de cuatro el renglón mide
   *    media pantalla, y estas cartas peleándole ese ancho al marcador eran
   *    lo que obligaba a dibujar a los rivales más chicos que al jugador.
   *  · `marcador` — debajo del puntaje, en la columna de los números. Es
   *    para la FILA DE ARRIBA de la mesa de cuatro, y la razón es el alto:
   *    bajo el dibujo, las cartas estiran la fila y empujan la mesa hacia
   *    abajo; en la columna de los números caben en el hueco que el
   *    marcador ya deja libre, así que la fila no crece y ese alto se lo
   *    queda el tablero.
   *
   * Es una decisión de la MESA y no del peleador —depende de cuántos hay
   * sentados y de en qué fila cayó éste—, así que baja como dato: el que
   * sabe las dos cosas es el que dibuja la pantalla. */
  manoEn = "renglon",
  impacto,
  defensas,
  /* La clave del festejo de vuelta, o 0 si no hay ninguno. Es un número que
     sube y no un booleano: dos vueltas seguidas tienen que volver a
     estallar, y sin algo que cambie React reusa los nodos y la segunda no
     se ve. Mismo recurso que usa el confeti de la casilla. */
  festejo = 0,
  /* Si a este peleador apuntan las cartas del que está jugando. */
  objetivo = false,
  /* Sólo el personaje del propio jugador abre el abanico. Los de los rivales
     se dibujan igual pero no responden al gesto: tirar un emoji desde la
     cara de otro sería hablar por él. */
  puedeEmotear = false,
  /* El emoji que este peleador está mostrando ahora, o null. Viene de
     ARRIBA y no se guarda acá: el día que los emojis viajen por la red, lo
     que cambia es de dónde sale este dato, y este componente no se entera. */
  emote = null,
  onEmote,
  /* En qué etapa de daño está: 0 es entero, 3 es molido. */
  danio = 0,
}) {
  const score = useAnimatedNumber(jugador?.score ?? 0);
  const current = useAnimatedNumber(jugador?.current ?? 0);

  /* ►► SOSTENER PARA ABRIR. ◄◄
   *
   * Un temporizador que arranca al apoyar y se cancela con cualquier cosa
   * que interrumpa el gesto: soltar, salirse del personaje, o que el sistema
   * se lleve el puntero (un gesto del navegador, una llamada entrante).
   *
   * Se cancela en el `pointerup` TAMBIÉN cuando ya se abrió, y ahí está el
   * detalle: si el jugador suelta sin haber elegido, el anillo se cierra.
   * Un abanico que queda abierto tapando media mesa hasta que alguien lo
   * toque de nuevo es peor que no tenerlo. */
  const [anillo, setAnillo] = useState(false);
  const espera = useRef(null);
  /* El elemento del marco y el puntero que lo está apretando. Los dos hacen
     falta para tomar la captura cuando el abanico se abre. */
  const marco = useRef(null);
  const puntero = useRef(null);

  const cancelarEspera = useCallback(() => {
    clearTimeout(espera.current);
    espera.current = null;
  }, []);

  useEffect(() => cancelarEspera, [cancelarEspera]);

  /* ►► Se pide la etapa que VIENE, no la que se está viendo. ◄◄
   *
   * Un cambio de etapa es instantáneo: el golpe entra y el dibujo tiene que
   * ser otro en el mismo cuadro. Si los archivos se pidieran ahí, el gato
   * desaparecería medio segundo mientras bajan 230KB — justo en el momento
   * de más atención de la partida.
   *
   * Pidiendo la siguiente apenas se entra en una, para cuando haga falta ya
   * está en el navegador. Y la etapa 1 se pide con `danio` en 0, o sea al
   * montar: el primer cambio también llega calentado.
   *
   * `warmDanio` se acuerda de lo que ya pidió, así que repetir esto en cada
   * pintado no cuesta nada. */
  const gato = jugador?.char;
  useEffect(() => {
    warmDanio(gato, danio + 1);
  }, [gato, danio]);

  /* ►► Abierto se DERIVA, no se sincroniza. ◄◄
   *
   * Acá había un efecto que cerraba el anillo cuando el peleador dejaba de
   * ser tuyo —cambia el turno en la mesa local— y eso es escribir estado
   * desde un efecto: encadena pintados y React lo marca como error.
   *
   * No hace falta ninguno: un anillo sobre un personaje que ya no es tuyo
   * simplemente no se dibuja. La pregunta "¿está abierto?" es "lo abrí Y
   * sigue siendo mío", y eso es una cuenta, no un estado que mantener al
   * día. Es lo mismo que pasó con la barra del reloj: el estado sobraba. */
  const anilloAbierto = anillo && puedeEmotear;

  const alApoyar = (ev) => {
    if (!puedeEmotear || anilloAbierto) return;
    /* Sólo el botón principal: un clic derecho abre el menú del navegador y
       el anillo quedaría abierto debajo. */
    if (ev.button != null && ev.button !== 0) return;
    cancelarEspera();
    puntero.current = ev.pointerId;
    espera.current = setTimeout(() => {
      /* ►► Tomar la captura es lo que hace posible arrastrar. ◄◄
       *
       * Sin esto, mover el dedo o el mouse fuera del personaje dispara
       * `pointerleave` — y como ese evento también cierra el abanico, el
       * jugador no llegaba nunca hasta un emoji: el anillo se cerraba en
       * cuanto salía del gato para ir a buscarlo.
       *
       * Con la captura, todos los eventos de este puntero siguen llegando
       * acá hasta que se suelte, salga por donde salga. Es lo mismo que hace
       * cualquier control que se arrastra, y es lo que unifica el teléfono
       * —donde el navegador la toma solo— con el escritorio, donde no. */
      try {
        marco.current?.setPointerCapture?.(puntero.current);
      } catch {
        /* Un puntero que ya se soltó no se puede capturar. Si falla, el
           abanico igual se abre y se elige con un segundo toque. */
      }
      setAnillo(true);
    }, ms("emoji.sostener"));
  };

  /* ►► Soltar sobre un emoji lo elige. ◄◄
   *
   * Este es el gesto natural y era el que no funcionaba: sostener, arrastrar
   * hasta el emoji, soltar. Y no funcionaba por una razón que no se ve
   * leyendo el código del anillo — al apoyar el dedo sobre el personaje, el
   * navegador le da a ESE elemento la captura del puntero, así que todo lo
   * que pase después le llega a él y nunca a los botones de abajo. El
   * `pointerdown` de cada emoji jamás se disparaba mientras el dedo siguiera
   * apoyado.
   *
   * `elementFromPoint` pregunta qué hay en esas coordenadas, que es
   * exactamente el dato que la captura esconde. Es la misma pregunta que se
   * haría el navegador si el puntero no estuviera capturado.
   *
   * Si al soltar no hay ningún emoji debajo —el dedo se fue al vacío o
   * volvió sobre el gato— el anillo simplemente se cierra, que es la forma
   * de arrepentirse sin elegir nada. */
  /* Sólo cancela: no elige. Se usa para el puntero que se va o que el
     sistema se lleva, y para el dedo que sale del personaje ANTES de que el
     abanico se abriera —ahí todavía no hay captura y `pointerleave` sí
     llega—. Un gesto interrumpido no debería elegir nada. */
  const alCancelar = () => {
    cancelarEspera();
    setAnillo(false);
  };

  const alSoltar = (ev) => {
    cancelarEspera();
    if (anilloAbierto && ev?.clientX != null) {
      const bajoElDedo = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest?.(".emoji-opcion");
      const id = bajoElDedo?.dataset?.emoji;
      if (id) {
        setAnillo(false);
        onEmote?.(id);
        return;
      }
    }
    setAnillo(false);
  };

  const elegir = (id) => {
    cancelarEspera();
    setAnillo(false);
    onEmote?.(id);
  };


  /* ►► Volcar el acumulado NO es una noticia. ◄◄
   *
   * Al plantarte, el acumulado se suma al marcador. La cifra del cambio
   * anunciaba ese salto como cualquier otro, y era el único caso en que no
   * decía nada nuevo: el jugador venía mirando ese mismo número crecer en
   * el `+N` durante todo el turno. Anunciarlo al final es contarle algo que
   * ya sabe, y de paso le gasta el gesto — cuando de verdad le roban o le
   * pegan, la animación ya perdió el valor de sorpresa.
   *
   * ►► Se reconoce sin estado nuevo, y ésa es la gracia. ◄◄
   *
   * El acumulado también pasa por `useAnimatedNumber`, así que ya lleva su
   * propio `bajando`. Volcar es la ÚNICA jugada en que el marcador sube
   * mientras el acumulado baja: la vuelta al tablero y los robos suben el
   * marcador sin tocarlo, la penitencia lo baja, y quemarse manda el
   * acumulado a cero pero deja el marcador quieto. Las dos banderas ya
   * viven lo que dura el movimiento, así que no hace falta ni un latch ni
   * un temporizador: la respuesta se lee de lo que el marcador ya sabe. */
  const volcado = score.subiendo && current.bajando;
  const anunciaCambio = (score.subiendo || score.bajando) && !volcado;

  if (!jugador) return null;

  const maldito = (jugador.curseTurns ?? 0) > 0;

  const clases = [
    "fighter",
    `f${lado + 1}`,
    `celda-${celda + 1}`,
    objetivo ? "objetivo" : "",
    activo ? "active" : "",
    maldito ? "cursed" : "",
    ganador ? "winner" : "",
    perdedor ? "loser" : "",
    /* Lo que le acaba de llegar: tiñe el marco y el puntaje del color de
       la carta que lo golpeó, mientras dura el destello. */
    impacto ? `impacto-${impacto}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const dibujoEmote = emote ? emojiPorId(emote.id) : null;

  return (
    <div className={clases}>
      {/* ►► Una caja alrededor del marco, sin recorte. ◄◄
       *
       * `.fighter-frame` lleva `overflow: hidden` —lo necesita: es lo que
       * redondea las esquinas del retrato— así que todo lo que viva adentro
       * queda recortado a la silueta del gato. El anillo aparecía y se
       * cortaba contra ese borde.
       *
       * Esta caja tiene la misma medida que el marco pero no recorta, así
       * que el anillo y el emoji pueden salirse. Y NO lleva `z-index`
       * propia a propósito: sin ella no crea contexto de apilamiento, y
       * entonces la `z-index` del anillo compite al nivel de la LÍNEA del
       * peleador, que es donde están las cartas contra las que tiene que
       * ganar. Puesta acá, el anillo quedaría encerrado en esta caja y
       * volveríamos al mismo problema una capa más arriba. */}
      {/* ►► La pila: el dibujo, y debajo las cartas del rival. ◄◄
       *
       * Es una caja NUEVA en vez de meter las cartas dentro de
       * `.fighter-marco`, y la razón es el anillo de emojis: cuelga del marco
       * con `inset: 0`, o sea que su centro ES el centro de esa caja. Con las
       * cartas adentro, el marco crecería hacia abajo y el anillo se abriría
       * descentrado respecto del gato — que es el único punto de referencia
       * que tiene el dedo que lo abrió.
       *
       * Así el marco conserva exactamente la medida del retrato y la pila
       * ocupa el lugar que el marco ocupaba antes en la fila. `.fighter`
       * sigue teniendo dos hijos en el mismo orden, así que todo lo que ya
       * decidía la fila —el `row-reverse` de la línea con cartas, el hueco,
       * el centrado— sigue valiendo sin tocar una regla. */}
      <div className="fighter-pila">
      <div className="fighter-marco">
        <EmojiAnillo abierto={anilloAbierto} onElegir={elegir} />

        {/* El emoji tirado, encima del personaje. Va acá y no dentro del
            marco por lo mismo: rebota hasta 1,12 al entrar y el marco le
            comía el rebote.
            La clave lo reinicia — dos veces el mismo emoji seguido tienen
            que volver a animarse, y sin algo que cambie React reusa el nodo
            y la segunda no se ve. Mismo recurso del confeti y del golpe. */}
        {dibujoEmote && (
          <span
            key={emote.key}
            className="fighter-emote"
            style={{ backgroundImage: `url("${dibujoEmote.img}")` }}
            aria-label={dibujoEmote.label}
            role="img"
          />
        )}

      <div
        ref={marco}
        className={`fighter-frame${puedeEmotear ? " emoteable" : ""}${anilloAbierto ? " con-anillo" : ""}`}
        onPointerDown={alApoyar}
        onPointerUp={alSoltar}
        /* Salir del personaje sólo cancela mientras NO haya captura, o sea
           antes de que el abanico se abra. Después la captura impide que
           este evento llegue, que es justo lo que permite ir a buscar un
           emoji sin que el anillo se cierre en el camino. */
        onPointerLeave={alCancelar}
        onPointerCancel={alCancelar}
        /* El menú contextual del navegador aparece con el MISMO gesto en
           teléfono —mantener apretado— y taparía el anillo justo cuando se
           abre. */
        onContextMenu={(ev) => puedeEmotear && ev.preventDefault()}
      >
        {/* `data-danio` y no una clase: el CSS elige el juego de dibujos
            combinando gato y etapa —`[data-cat="cat1"][data-danio="2"]`— y
            con clases habría que inventar quince nombres para decir lo
            mismo. Es el mismo recurso que ya usa `data-cat`. */}
        <div
          className="fighter-art boil"
          data-cat={jugador.char.id}
          data-danio={danio > 0 ? danio : undefined}
        >
          {/* ►► La cara de dolor, encima del boil. ◄◄
           *
           * Va DENTRO de `.fighter-art` y no en su lugar porque el boil es
           * un `background-image` que cicla por CSS: reemplazarlo obligaría
           * a apagar la animación y volver a encenderla, y el gato saltaría
           * a un cuadro cualquiera al terminar el golpe. Encima, tapándolo,
           * el ciclo sigue corriendo abajo sin enterarse y al apagarse la
           * capa el dibujo continúa donde estaba.
           *
           * Se monta SIEMPRE, no sólo durante el golpe. Montarla al recibir
           * el impacto significaría empezar a descargar la imagen recién en
           * ese momento —los 900ms del golpe no alcanzan para 80KB— y el
           * primer golpe de cada partida no mostraría nada. Existe desde el
           * principio, invisible, y lo único que hace la clase es
           * encenderla.
           *
           * La ruta sale de la ficha del gato y no de un patrón: los cuatro
           * archivos no se llaman igual. El porqué está en roster.js. */}
          {jugador.char.damage && (
            <span
              className="fighter-damage"
              style={{ backgroundImage: `url("${jugador.char.damage}")` }}
              aria-hidden="true"
            />
          )}
        </div>
        <div className="f-name">{jugador.char.name}</div>
        {/* ►► La mira. ◄◄
         *
         * Con dos jugadores esto no hacía falta: "le pego al otro" es la
         * única lectura posible y no hay nada que aclarar. Con cuatro,
         * `targetOf` pasa a ser la regla más importante de la mesa y la
         * pantalla no la decía en ningún lado — el jugador ponía un golpe
         * sin saber a quién le iba a llegar.
         *
         * La disposición ya hace la mitad del trabajo: tu objetivo se dibuja
         * pegado a vos. Esto es la otra mitad, la que lo nombra. */}
        {objetivo && (
          <span className="f-mira" aria-label="Tu objetivo">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="7" />
              <path d="M12 1v4M12 19v4M1 12h4M19 12h4" />
            </svg>
          </span>
        )}
        {/* El confeti de la vuelta, encima del dibujo. Va acá adentro y no
            en la línea entera para que reviente sobre el gato —que es el
            que dio la vuelta— y no en un rincón cualquiera del renglón.
            Reusa `.confeti` de la casilla: los mismos papeles y la misma
            animación, porque es el mismo hecho contado en el otro lugar. */}
        {festejo > 0 ? (
          <span className="confeti festejo" key={festejo} aria-hidden="true">
            {CONFETI_PAPELES.map((c, n) => (
              <i className={`papel ${c}`} key={n} style={{ "--n": n }} />
            ))}
          </span>
        ) : null}
      </div>
      </div>

        {/* Las cartas del rival, DEBAJO de su dibujo — sólo en la mesa de
            cuatro. Ahí el renglón del puntaje mide media pantalla, y estas
            cartas peleándole ese ancho al marcador eran la razón por la que
            los rivales había que dibujarlos más chicos que al jugador. Bajo
            el gato no le sacan ancho a nadie —el dibujo ya define el ancho de
            la pila— y por eso ahora los cuatro pueden medir lo mismo. */}
        {mostrarMano && manoEn === "pila" && (
          <RivalHand cantidad={jugador.hand?.length ?? 0} lado={lado} />
        )}
      </div>

      <div className="fighter-readout">
        <div className="score-row">
          {/* Cuánto cambió, al lado del marcador y fundiéndose con él.
              El número grande contando dice que algo pasó, pero no cuánto:
              para saberlo habría que acordarse del valor anterior.

              Ahora también cuenta lo que SUMA. Antes sólo aparecía al
              perder, así que el marcador explicaba los golpes y se quedaba
              callado con la vuelta al tablero o con lo que te ganabas
              robando — los puntos aparecían sin decir de dónde.

              El signo va escrito acá y no en el CSS: es parte del dato, no
              de cómo se ve, y un `content` en una pseudo-clase no lo lee un
              lector de pantalla. */}
          <span
            className={`f-hit${anunciaCambio ? " show" : ""}${
              score.delta < 0 ? " menos" : " mas"
            }`}
            aria-hidden="true"
          >
            {anunciaCambio && score.delta
              ? score.delta < 0
                ? `−${-score.delta}`
                : `+${score.delta}`
              : ""}
          </span>
          {/* `sube` / `baja` en vez del `bump` permanente de antes.
              `bump` estaba puesto siempre, así que sólo se reiniciaba
              cuando la lista de clases cambiaba por otra razón; y encima
              competía por el `transform` con la animación de la bajada.
              Estas dos son excluyentes, se encienden con el cambio y se
              apagan solas, que es lo que hace que se reinicien de verdad
              en cada movimiento del marcador. */}
          {/* El marcador tampoco se expande al volcar: la expansión es la
              otra mitad del mismo gesto, y sin la cifra que la provoca
              queda un número inflándose sin motivo a la vista. El conteo
              hacia arriba se conserva — eso no es el aviso, es el número
              yendo a su valor nuevo. */}
          {/* ►► `tres-cifras`: el ancho de la meta, no un adorno. ◄◄

              La meta subió a 100 y ahí el marcador pasa a tener TRES
              dígitos. `--marcador` escala con el ALTO del peleador, no con
              su ancho, así que la cifra no se achica sola: se ensancha. En
              la mesa de tres, en un teléfono, eso rompía el renglón —la
              pila de cartas del primero se metía encima del retrato del
              segundo, y la del segundo se salía de la pantalla—.

              Se marca acá y no en CSS porque CSS no sabe contar dígitos.

              Y el estado dura poco: `cappedScore` topea el puntaje en la
              meta, así que tres cifras ocurre en un único valor —100— y
              por lo tanto sólo en el instante de ganar. No es un modo del
              juego, es el último fotograma.

              Desde que la meta depende de cuántos juegan, además, esto
              pasa ÚNICAMENTE en el duelo de dos: con tres o cuatro la meta
              es 70 y el marcador no llega nunca a tres cifras. La clase se
              calcula igual contando caracteres —no preguntando cuántos
              juegan— porque así sigue siendo correcta el día que alguna
              meta cambie. */}
          <div
            className={`f-score${score.bajando ? " down" : ""}${
              anunciaCambio ? (score.bajando ? " baja" : " sube") : ""
            }${String(score.shown).length > 2 ? " tres-cifras" : ""}`}
          >
            {score.shown}
          </div>

          {/* Y en las mesas de dos y de tres se quedan donde siempre: a la
              derecha del puntaje, en el mismo renglón. "Cuántas cartas le
              quedan" y "cuánto lleva" son las dos mitades de cómo viene el
              otro, y juntas se leen de una sola pasada. Ahí no hay problema
              de ancho que resolver, así que no hay nada que mover. */}
          {mostrarMano && manoEn === "renglon" && (
            <RivalHand cantidad={jugador.hand?.length ?? 0} lado={lado} />
          )}
        </div>
        <div className="f-current">
          +<span className={current.bajando ? "down" : ""}>{current.shown}</span>
        </div>

        {/* ►► Debajo de los DOS números, no entre ellos. ◄◄
         *
         * La fila de arriba de la mesa de cuatro usa este sitio y no la pila:
         * bajo el dibujo las cartas estiran la fila; acá entran en el hueco
         * que la columna de números ya dejaba libre.
         *
         * Y va después del acumulado y no antes: puesto en el medio, las
         * cartas partían el marcador del `+4` — dos cifras que se leen juntas
         * porque son la misma frase ("va 50 y lleva 4 en esta tirada"). Lo
         * que se mete entre dos datos que se leen de una pasada los convierte
         * en dos lecturas. */}
        {mostrarMano && manoEn === "marcador" && (
          <RivalHand cantidad={jugador.hand?.length ?? 0} lado={lado} />
        )}

        {/* Las defensas que tenés guardadas. Van acá y no en el abanico
            porque no se juegan: se gastan solas cuando te atacan, así que
            son un estado —como el puntaje— y no una opción. Chiquitas y en
            fila: lo único que hay que saber es cuántas quedan. */}
        {defensas?.length ? (
          <div className="f-defensas" aria-label={`Defensas: ${defensas.length}`}>
            {defensas.map((c) => (
              <span className="f-defensa" key={c.uid} title="Defensa — se gasta sola al recibir un ataque">
                <HeartShieldIcon />
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
