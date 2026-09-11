import { useEffect, useRef, useState } from "react";
import { EMOJIS } from "../emojis";
import {
  GOAL_DUELO,
  GOAL_MESA,
  CARD,
  CARD_LABEL,
  HAND_LIMIT,
  DEFENSE_LIMIT,
  CURSE_TURNS,
  CURSED_MAX_ROLL,
  BEER_TURNS,
  BEER_MAX_STACKS,
  PENALTY_POINTS,
  CURSED_BONUS_POINTS,
  PUNCH_POINTS,
  STEAL_VALUES,
  SQUARE,
  STARTING_CARDS,
} from "../../convex/rules";
import { SQUARE_ICON } from "./icons";
import { CardFace } from "./Hand";

/* Las reglas salen de las constantes reales, no de un texto escrito a
   mano: si mañana cambia el objetivo o lo que roba una carta, la
   explicación cambia sola en vez de quedar mintiendo.

   Y las muestras son los mismos componentes que dibujan el tablero y la
   mano, así que lo que se lee acá es exactamente lo que se ve jugando.

   ►► Secciones en fila, no en pestañas sueltas. ◄◄
   *
   * Antes eran pestañas de acceso libre: quien abría esto solía venir por
   * UNA cosa —qué hace una carta, qué pasa con el 1— y saltaba directo ahí,
   * sin pasar por el resto. Ahora el orden lo obliga: cada sección se abre
   * con "Siguiente" y las que faltan no se pueden tocar todavía, así que la
   * primera vez que alguien abre las reglas las lee todas, en el orden que
   * las explica mejor, y no sólo la que fue a buscar. Volver para atrás sí
   * se puede — releer no es lo que se quiso evitar. */

const SECCIONES = [
  { id: "juego", nombre: "EL JUEGO" },
  { id: "dado", nombre: "EL DADO" },
  { id: "mesa", nombre: "LA MESA" },
  { id: "cartas", nombre: "LAS CARTAS" },
  /* ►► Los gestos van en su propia pestaña, y de ultimas. ◄◄
   *
   * Se penso en meterlos al final de LAS CARTAS, que es donde terminaba el
   * reglamento. Pero esa seccion es la mas larga de todas: una regla
   * colgada abajo de todo es una regla que nadie lee, y la unica forma de
   * enterarse de que los emojis EXISTEN es leerla. Una pestaña propia los
   * pone en el indice, que es lo unico que mucha gente mira.
   *
   * Y van al final porque no hacen falta para jugar: quien cierre el
   * reglamento en la 4 no se perdio ninguna regla del juego. */
  { id: "gestos", nombre: "LOS GESTOS" },
];

function Regla({ n, titulo, children, extra, tono }) {
  return (
    <div className={`rules-rule${tono ? ` ${tono}` : ""}`}>
      <div className="rule-num">{n}</div>
      <div className="rule-content">
        <div className="rule-title">{titulo}</div>
        <div className="rule-text">{children}</div>
        {extra}
      </div>
    </div>
  );
}

function Item({ muestra, nombre, children }) {
  return (
    <div className="rule-item">
      {muestra}
      <div className="rule-item-info">
        <div className="rule-item-name">{nombre}</div>
        <div className="rule-item-text">{children}</div>
      </div>
    </div>
  );
}

function Casilla({ tipo }) {
  const Icono = SQUARE_ICON[tipo];
  return (
    <span className={`square ${tipo} rule-chip`}>{Icono ? <Icono /> : null}</span>
  );
}

function Carta({ tipo, value }) {
  return (
    <span className={`card ${tipo} rule-card`}>
      <CardFace carta={{ type: tipo, value }} />
    </span>
  );
}

/* La cara del 1, dibujada y no escrita: es la que hay que reconocer de un
   vistazo mientras el dado todavía rueda. */
const CaraUno = () => (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="7" y="7" width="86" height="86" rx="18" />
    <circle cx="50" cy="50" r="10.5" />
  </svg>
);

/* ►► `goal` puede no existir, y eso NO es un descuido. ◄◄
 *
 * El botón de reglas vive en el menú Y en la partida (`App.jsx`, la
 * condición `screen === "menu" || screen === "game"`). Desde el menú no hay
 * mesa todavía: nadie eligió cuántos van a jugar, así que no hay UNA meta
 * que mostrar.
 *
 * La salida fácil era poner 100 y seguir. Sería mentir a quien abre el
 * reglamento antes de armar una mesa de cuatro, que se va a jugar a 70.
 *
 * Entonces: con mesa se dice el número de ESTA mesa y se aclara el otro
 * caso; sin mesa se dice la regla entera, que es correcta en los dos
 * contextos. El reglamento nunca afirma un número que no le consta. */
export default function RulesModal({ abierta, onClose, goal = null }) {
  const enMesa = typeof goal === "number";
  /* Lo que se escribe donde antes iba un número fijo. Sin mesa, "la meta":
     la frase sigue siendo gramatical y sigue siendo verdad. */
  const laMeta = enMesa ? goal : "la meta";
  /* `paso` es el índice de la sección que se está leyendo; `pasoMax`, el
     más lejos que se llegó a avanzar. Separarlos es lo que permite volver
     para atrás sin perder el permiso de estar más adelante: `paso` puede
     bajar de 2 a 0, pero `pasoMax` se queda en 2 y la sección 2 sigue
     desbloqueada en el indicador. */
  const [paso, setPaso] = useState(0);
  const [pasoMax, setPasoMax] = useState(0);
  const seccion = SECCIONES[paso].id;
  const cuerpo = useRef(null);

  /* Cerrar vuelve al principio: reabrir en la sección donde quedó esconde
     las otras tres, y el que vuelve casi siempre viene por otra cosa que
     la vez pasada.
     Va acá y no en un efecto que mire `abierta`: un setState adentro de un
     efecto encadena un render extra en cada cierre, y no hace falta —
     cerrar es un evento, no un estado derivado de otro. */
  const cerrarModal = () => {
    setPaso(0);
    setPasoMax(0);
    onClose();
  };

  const irA = (i) => {
    if (i < 0 || i > pasoMax) return;
    setPaso(i);
  };
  const siguiente = () => {
    const i = Math.min(paso + 1, SECCIONES.length - 1);
    setPaso(i);
    setPasoMax((m) => Math.max(m, i));
  };
  const esUltimo = paso === SECCIONES.length - 1;

  /* Igual que en la entrega de cartas: el cierre se rearma en cada pintado
     del padre, y como dependencia volvería a registrar el listener en
     vano. */
  const cerrar = useRef(cerrarModal);
  cerrar.current = cerrarModal;

  useEffect(() => {
    if (!abierta) return;
    const alTeclear = (e) => e.key === "Escape" && cerrar.current();
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierta]);

  /* Cambiar de sección sin volver arriba deja al lector en el medio de un
     texto que no eligió, y encima parece que el botón no hizo nada. */
  useEffect(() => {
    if (cuerpo.current) cuerpo.current.scrollTop = 0;
  }, [seccion]);

  const robos = STEAL_VALUES.map((v) => `−${v}`).join(", ");
  const mayor = STEAL_VALUES[STEAL_VALUES.length - 1];
  const menor = STEAL_VALUES[0];

  return (
    <div
      className={`rules-overlay${abierta ? " open" : ""}`}
      onClick={(e) => e.target === e.currentTarget && cerrarModal()}
    >
      <div className="rules-modal">
        <div className="rules-header">
          {/* El archivo todavía no está en `public/`: hasta que llegue,
              `onError` lo esconde en vez de dejar el ícono roto de una
              imagen que no cargó. */}
          <img
            className="rules-logo"
            src="/reglas.png"
            alt=""
            aria-hidden="true"
            onError={(e) => { e.currentTarget.style.display = "none"; }}
          />
          <div className="rules-title">REGLAS</div>
          <button className="rules-close" onClick={cerrarModal}>✕</button>
        </div>

        {/* El paso al que se puede saltar tiene techo en `pasoMax`: las
            secciones que todavía no se leyeron ni se habilitan ni se
            marcan como si fueran la actual, sólo cuentan hasta dónde
            falta. */}
        <div className="rules-tabs" role="tablist" aria-label="Progreso de las reglas">
          {SECCIONES.map((s, i) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={paso === i}
              aria-disabled={i > pasoMax}
              disabled={i > pasoMax}
              className={`rules-tab${paso === i ? " activa" : ""}${i > pasoMax ? " bloqueada" : ""}${i < paso ? " vista" : ""}`}
              onClick={() => irA(i)}
              /* El nombre se esconde en pantallas angostas —no entra sin
                 partirse ni cortarse— pero el botón tiene que seguir
                 diciendo a dónde lleva, así que va también acá, donde el
                 CSS no lo puede tapar. */
              aria-label={`${i + 1}. ${s.nombre}`}
            >
              <span className="rules-tab-n">{i + 1}</span>
              <span className="rules-tab-nombre">{s.nombre}</span>
            </button>
          ))}
        </div>

        <div className="rules-body" ref={cuerpo}>
          {seccion === "juego" && (
            <>
              <Regla n="01" titulo="EL DUELO">
                De dos a cuatro gatos, un dado y una mesa. Gana el primero
                que llega a la meta. El que pierde paga las copas.
                <div className="rule-metas">
                  {enMesa && (
                    <p className="rule-meta-esta">
                      En esta mesa se juega a <b>{goal} puntos</b>.
                    </p>
                  )}
                  <p>
                    La meta depende de cuántos sean:{" "}
                    <b>{GOAL_DUELO} puntos</b> en el duelo de dos,{" "}
                    <b>{GOAL_MESA}</b> con tres o cuatro. Con más gente te
                    toca tirar menos seguido, así que la mesa grande llega
                    antes para que la partida no se haga eterna.
                  </p>
                </div>
              </Regla>

              {/* ►► Lo primero que se ve al abrir el reglamento. ◄◄
                  *
                  * Estaba en la segunda pestaña, "EL DADO", y ahí no lo
                  * encontraba nadie: el que abre esto quiere entender el
                  * juego, no consultar el dado. Y es LA regla — la tensión
                  * sobre la que se apoya todo: seguís tirando o te plantás.
                  * Sin ella, "gana el que llega a la meta" no explica nada.
                  *
                  * Va después de EL DUELO y no antes porque necesita el
                  * objetivo para tener sentido: primero se dice a qué se
                  * juega, después por qué es difícil. */}
              <div className="rule-hero">
                <div className="rule-hero-tag">
                  — la regla que define el juego —
                </div>
                <div className="rule-hero-body">
                  <div className="rule-hero-cara">
                    <CaraUno />
                  </div>
                  <div className="rule-hero-texto">
                    <p className="rule-hero-linea">
                      Lo que sumas en el turno <b>no es tuyo todavía</b>.
                    </p>
                    <p>
                      Cada tirada se suma a un <i>acumulado</i> que queda en
                      el aire, y puedes seguir tirando todas las veces que
                      quieras. Hasta que salga un <b>1</b>: ahí{" "}
                      <b>pierdes todo lo acumulado</b> del turno y pasa el
                      siguiente.
                    </p>
                    <p>
                      Plantarte es lo único que lo guarda. Lo que ya está en
                      tu marcador no se toca nunca — ni con un 1, ni con
                      nada.
                    </p>
                  </div>
                </div>
              </div>


              <Regla n="02" titulo="GANAR" tono="win">
                En cuanto tu puntaje más lo acumulado del turno alcanza{" "}
                {laMeta}, la partida termina ahí mismo: no hace falta que te
                plantes. El sobrante de la última tirada no cuenta, el
                marcador queda clavado en {laMeta}.
              </Regla>
            </>
          )}

          {seccion === "dado" && (
            <>
              <Regla n="01" titulo="TIRAR">
                El resultado se suma a lo que llevas acumulado{" "}
                <i>en este turno</i>. Una tirada más siempre parece barata:
                ésa es la trampa.
              </Regla>

              <Regla
                n="02"
                titulo={<>QUEMARSE <span className="rule-badge">× sacar un 1 ×</span></>}
                tono="bust"
              >
                Pierdes todo lo acumulado del turno y pasa el siguiente. Lo
                que ya tenías guardado no se toca, y las cartas que hayas
                puesto vuelven a tu mano <b>sin revelarse</b>.
              </Regla>

              <Regla n="03" titulo="PLANTARSE">
                Guardas lo del turno en tu puntaje y pasas. Es también el
                momento en que se dan vuelta tus cartas, así que plantarse
                no es sólo asegurar puntos: es cuando atacas.
              </Regla>
            </>
          )}

          {seccion === "mesa" && (
            <Regla
              n="01"
              titulo="EL CAMINO"
              extra={
                <div className="rule-items">
                  <Item
                    muestra={<Casilla tipo={SQUARE.PENALTY} />}
                    nombre={`PENITENCIA −${PENALTY_POINTS}`}
                  >
                    Te descuenta {PENALTY_POINTS} puntos del marcador. Nunca
                    baja de cero.
                  </Item>
                  <Item muestra={<Casilla tipo={SQUARE.BONUS} />} nombre="BONUS">
                    Te da una carta. Aguantas {HAND_LIMIT} jugables y{" "}
                    {DEFENSE_LIMIT} defensas, y cada tope va por su cuenta:
                    tener la mano llena no te impide recibir un escudo.
                  </Item>
                </div>
              }
            >
              Tu ficha avanza por el borde de la mesa tantas casillas como
              saques. El camino da la vuelta: no hay meta, y por eso seguir
              tirando también te mueve más lejos.
            </Regla>
          )}

          {seccion === "cartas" && (
            <>
            <Regla
              n="01"
              titulo="LAS CARTAS"
              extra={
                <div className="rule-items">
                  <Item
                    muestra={<Carta tipo={CARD.STEAL} value={mayor} />}
                    nombre={CARD_LABEL.steal}
                  >
                    Le saca puntos <b>al jugador de tu derecha</b> y te los
                    suma. Vienen de {robos}, y no puede robar más de lo que
                    el otro tiene. La de −{menor} es munición: sirve para{" "}
                    <b>gastarle la defensa</b> barato y dejar sin tapa la de
                    −{mayor} que venga atrás.
                  </Item>
                  <Item
                    muestra={<Carta tipo={CARD.PUNCH} />}
                    nombre={CARD_LABEL.punch}
                  >
                    <b>La defensa no lo tapa.</b> Si el rival tiene escudo,
                    se lo <b>rompe</b>; si no tiene, le saca {PUNCH_POINTS}.
                    Es la carta para abrir la guardia — pega flojo a
                    propósito.
                  </Item>
                  <Item
                    muestra={<Carta tipo={CARD.DEFENSE} />}
                    nombre={CARD_LABEL.defense}
                  >
                    No se juega: se gasta sola cuando te atacan y anula{" "}
                    <i>una</i> carta entera, sea de −{menor} o de −{mayor}.
                    No sirve contra el golpe: ése la rompe en vez de chocar
                    con ella.
                  </Item>
                  <Item
                    muestra={<Carta tipo={CARD.BEER} />}
                    nombre={CARD_LABEL.beer}
                  >
                    <b>Te lo tomas tú.</b> No va a la mesa ni le llega a
                    nadie: se aplica al instante y durante {BEER_TURNS} turnos
                    ves <i>tu</i> mesa borrosa. Y <b>se apilan</b>: dos
                    copas nublan el doble, hasta {BEER_MAX_STACKS}.
                  </Item>
                  <Item
                    muestra={<Carta tipo={CARD.CURSE} />}
                    nombre={CARD_LABEL.curse}
                  >
                    Durante {CURSE_TURNS} turnos el dado del rival no pasa
                    de {CURSED_MAX_ROLL}. Le saca el mejor resultado, pero el
                    1 le sigue pudiendo salir. Y además le da vuelta el
                    camino: mientras dure, sus casillas de bonus dejan de
                    dar carta y le <b>cobran {CURSED_BONUS_POINTS}</b>. Son{" "}
                    <b>siete</b> casillas que se le vuelven en contra, por eso
                    cobran menos que una penitencia de verdad.
                  </Item>
                  <Item
                    muestra={<Carta tipo={CARD.DOUBLE} />}
                    nombre={CARD_LABEL.double}
                  >
                    Se aplica al instante: tiras con dos dados y se suman los
                    dos. Si uno sale 1, ese no cuenta y el otro sí; si salen
                    los dos en 1, te quemas igual.
                  </Item>
                  {/* Las dos de flujo van juntas y al final, que es como se
                      leen: no tocan puntos, cambian de quién es el turno.
                      Comparten el azul del mazo por lo mismo. */}
                  <Item
                    muestra={<Carta tipo={CARD.SKIP} />}
                    nombre={CARD_LABEL.skip}
                  >
                    El siguiente se queda <b>sin turno</b>. <b>La defensa no
                    la tapa</b>: no te saca puntos, te saca el turno.{" "}
                    <b>Se acumulan</b>, y ahí está lo bueno — en una mesa de
                    cuatro, tres saltos dan la vuelta entera y{" "}
                    <b>vuelves a jugar tú</b>. En un duelo alcanza con una.
                  </Item>
                  <Item
                    muestra={<Carta tipo={CARD.REVERSE} />}
                    nombre={CARD_LABEL.reverse}
                  >
                    Da vuelta la mesa: lo que iba hacia tu derecha pasa a ir
                    hacia tu izquierda. <b>Tu víctima pasa a ser tu
                    atacante</b>, y al revés. Dos en el mismo turno se
                    cancelan. No sale en los duelos: con dos jugadores no
                    hay nada que dar vuelta.
                  </Item>
                </div>
              }
            >
              Empiezas con <b>{STARTING_CARDS} cartas al azar</b>, del mismo
              mazo que reparten los bonus, y <b>nunca dos iguales</b>. Todos
              arrancan con <b>la misma mano</b>: cambia en cada partida, pero
              nadie empieza con ventaja — y en el primer turno sabes
              exactamente qué tiene el rival. Sólo puedes jugarlas en tu
              turno, y puedes poner <b>varias en el mismo turno</b>: quedan{" "}
              <b>boca abajo</b> sobre la mesa y se revelan recién cuando te
              plantas. Cada defensa del rival tapa una sola, así que
              acumular sirve. Mientras sigan boca abajo puedes{" "}
              <b>levantarlas de vuelta</b>: hasta que te plantes no pasó
              nada. Los <i>dos dados</i> y el <i>martini</i> son la
              excepción: se aplican sobre ti en el momento y no esperan.
            </Regla>

            {/* ►► A quién le pegan. ◄◄
                No estaba escrita en ninguna parte, y con dos jugadores no
                hacía falta: "el otro" es el único destino posible. En una
                mesa de tres o cuatro pasa a ser la regla que decide cada
                jugada —cuándo guardar un golpe, a quién conviene dejar
                crecer— y sin decirla el jugador pone cartas a ciegas. */}
            <Regla
              n="02"
              titulo={<>A QUIÉN LE PEGAS <span className="rule-badge">× mesa de 3 y 4 ×</span></>}
            >
              Siempre <b>al de tu derecha</b>, y no se elige. En la pantalla
              ése es el que está <b>justo encima de ti</b>: estás sentado abajo
              a la derecha, así que tu derecha sube por el borde. Tú tienes{" "}
              <b>una sola víctima</b> y <b>un solo atacante</b> — el de tu
              izquierda, el que juega justo antes. La <i>mira roja</i> sobre un
              gato, durante tu turno, marca a quién le va a llegar lo que
              pongas — y la sigue marcando bien si alguien juega una{" "}
              <i>{CARD_LABEL.reverse}</i> y se invierte todo.
              <br />
              <br />
              Que no se pueda elegir es lo que mantiene viva la partida. Con
              objetivo libre, pegarle al que va ganando es la jugada correcta
              para todos los demás a la vez: el puntero nunca se despega y
              gana el que estaba segundo cuando alguien por fin rompe. Y tu
              escudo valdría un tercio, porque tapa una carta y te apuntarían
              tres.
            </Regla>
            </>
          )}

          {seccion === "gestos" && (
            <>
            <Regla
              n="01"
              titulo="MANDAR UN GESTO"
              extra={
                <div className="rule-items">
                  {EMOJIS.map((e) => (
                    <Item
                      key={e.id}
                      muestra={
                        <img
                          className="rule-emoji"
                          src={e.img}
                          alt=""
                          draggable="false"
                        />
                      }
                      nombre={e.label}
                    />
                  ))}
                </div>
              }
            >
              <b>Mantén apretado tu propio gato</b> —el de abajo, el que
              tiene tu nombre— y se abre un abanico con cinco gestos
              alrededor. Sin soltar, <b>arrastra hasta el que quieras</b> y
              suelta ahí. Si prefieres, también puedes soltar sin elegir: el
              abanico se queda abierto un momento y entonces <b>tocas</b> el
              gesto.
              <br />
              <br />
              Sólo se puede desde <b>tu</b> gato. Tirar un gesto desde la cara
              de otro sería hablar por él.
            </Regla>

            <Regla
              n="02"
              titulo={<>CUANDO LO VE EL RESTO <span className="rule-badge">× mesa online ×</span></>}
            >
              El tuyo aparece <b>al instante</b>, sin esperar a la red: un
              gesto se manda porque acaba de pasar algo, y medio segundo de
              ida y vuelta lo desengancha del momento que estaba comentando.
              A los demás les llega <b>un par de segundos después</b>, como
              en cualquier chat.
              <br />
              <br />
              Dura <b>unos segundos y se va solo</b>. No hay historial ni se
              acumulan: un gesto comenta lo que acaba de pasar, y si quedara
              en pantalla comentaría lo siguiente.
              <br />
              <br />
              En una mesa <i>local</i> también funcionan, aunque ahí todos
              miran la misma pantalla y son más un chiste que un mensaje.
            </Regla>
            </>
          )}
        </div>

        {/* El paso obligado vive acá, separado del cuerpo que scrollea:
            si viviera adentro, en una sección larga como LAS CARTAS habría
            que bajar hasta el final para encontrar el botón que hace
            avanzar a todos, sección tras sección. */}
        <div className="rules-nav">
          <button
            className="rules-nav-btn"
            onClick={() => irA(paso - 1)}
            disabled={paso === 0}
          >
            ← Atrás
          </button>
          <div className="rules-nav-paso">{paso + 1} / {SECCIONES.length}</div>
          {esUltimo ? (
            <button className="rules-nav-btn destacado" onClick={cerrarModal}>
              A jugar ✕
            </button>
          ) : (
            <button className="rules-nav-btn destacado" onClick={siguiente}>
              Siguiente →
            </button>
          )}
        </div>

        <div className="rules-footer">
          <div className="rules-footer-text">— suerte. la vas a necesitar. —</div>
        </div>
      </div>
    </div>
  );
}
