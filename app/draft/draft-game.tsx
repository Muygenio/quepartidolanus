'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import PlayerPhoto from '../player-photo';
import draftCoaches from '../data/draft-coaches.json';
import draftMoments from '../data/draft-moments.json';
import draftPlayers from '../data/draft-players.json';
import draftTrivia from '../data/draft-trivia.json';

const PRESUPUESTO_INICIAL = 100_000_000;
const PROBABILIDAD_EVENTO = 0.2;
const RECOMPENSA_PENAL = 3_000_000;
const DURACION_BARAJADO_MS = 1400;
const DURACION_ANIMACION_DESCUENTO_MS = 1300;
const FORMACION = '4-4-2';
const POSICIONES = ['ARQ', 'DEF', 'MED', 'DEL'] as const;
const ZONAS_PENAL = [
  {
    id: 'arriba-izquierda',
    nombre: 'Arriba izquierda',
    ubicacion: 'col-start-1 row-start-1',
  },
  {
    id: 'arriba-derecha',
    nombre: 'Arriba derecha',
    ubicacion: 'col-start-3 row-start-1',
  },
  {
    id: 'centro',
    nombre: 'Centro',
    ubicacion: 'col-start-2 row-start-2',
  },
  {
    id: 'abajo-izquierda',
    nombre: 'Abajo izquierda',
    ubicacion: 'col-start-1 row-start-3',
  },
  {
    id: 'abajo-derecha',
    nombre: 'Abajo derecha',
    ubicacion: 'col-start-3 row-start-3',
  },
] as const;
const CUPOS: Record<Posicion, number> = {
  ARQ: 1,
  DEF: 4,
  MED: 4,
  DEL: 2,
};
const TOTAL_JUGADORES = POSICIONES.reduce(
  (total, posicion) => total + CUPOS[posicion],
  0,
);
const NOMBRES_POSICION: Record<Posicion, string> = {
  ARQ: 'Arquero',
  DEF: 'Defensor',
  MED: 'Mediocampista',
  DEL: 'Delantero',
};
const FORMATO_DINERO = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

type Posicion = (typeof POSICIONES)[number];
type ZonaPenal = (typeof ZONAS_PENAL)[number]['id'];
const NOMBRES_ZONA_PENAL: Record<ZonaPenal, string> = {
  'arriba-izquierda': 'Arriba izquierda',
  'arriba-derecha': 'Arriba derecha',
  centro: 'Centro',
  'abajo-izquierda': 'Abajo izquierda',
  'abajo-derecha': 'Abajo derecha',
};
type Jugador = (typeof draftPlayers)[number];
type Momento = (typeof draftMoments)[number];
type CartaDraft = Jugador & { momento?: Momento };
type DirectorTecnico = (typeof draftCoaches)[number];
type JugadorElegido = {
  jugador: CartaDraft;
  posicion: Posicion;
  puesto: number;
};
type PuestoSeleccionado = {
  posicion: Posicion;
  puesto: number;
};
type PreguntaTrivia = (typeof draftTrivia)[number];
type DificultadTrivia = PreguntaTrivia['dificultad'];
type EntradaRanking = {
  id: number;
  name: string;
  average: number;
  remaining_budget: number;
  created_at: string;
};
type EstadoTrivia =
  | { tipo: 'oferta'; pregunta: PreguntaTrivia }
  | {
      tipo: 'pregunta';
      pregunta: PreguntaTrivia;
      opciones: string[];
    }
  | {
      tipo: 'resultado';
      pregunta: PreguntaTrivia;
      acertada: boolean;
      cambio: number;
    };
type EstadoPenal =
  | { tipo: 'penal-oferta' }
  | { tipo: 'penal-tiro' }
  | {
      tipo: 'penal-resultado';
      zona: ZonaPenal;
      atajada: boolean;
    };
type EstadoEvento = EstadoTrivia | EstadoPenal;

const PROBABILIDAD_DIFICULTAD: Record<DificultadTrivia, number> = {
  facil: 60,
  medio: 25,
  dificil: 12,
  imposible: 3,
};
const RECOMPENSAS_TRIVIA: Record<
  DificultadTrivia,
  { acierto: number; error: number }
> = {
  facil: { acierto: 4_000_000, error: 2_000_000 },
  medio: { acierto: 7_000_000, error: 4_000_000 },
  dificil: { acierto: 10_000_000, error: 6_000_000 },
  imposible: { acierto: 15_000_000, error: 10_000_000 },
};
const NOMBRES_DIFICULTAD: Record<DificultadTrivia, string> = {
  facil: 'Fácil',
  medio: 'Medio',
  dificil: 'Difícil',
  imposible: 'Imposible',
};

for (const jugador of draftPlayers) {
  if (jugador.rating < 45 || jugador.rating > 99) {
    throw new Error(`Rating fuera de rango para ${jugador.name}.`);
  }
  if (!Number.isFinite(jugador.price) || jugador.price <= 0) {
    throw new Error(`El precio de ${jugador.name} debe ser positivo.`);
  }
}

for (const posicion of POSICIONES) {
  if (
    draftPlayers.filter((jugador) => jugador.position === posicion).length <
    CUPOS[posicion]
  ) {
    throw new Error(
      `Se necesitan al menos ${CUPOS[posicion]} jugadores para ${posicion}.`,
    );
  }
}

if (
  draftTrivia.length === 0 ||
  draftTrivia.some(
    (pregunta) =>
      pregunta.opciones.length !== 4 ||
      new Set(pregunta.opciones).size !== pregunta.opciones.length ||
      !pregunta.opciones.includes(pregunta.respuesta),
  )
) {
  throw new Error('El banco de trivia del Draft contiene preguntas inválidas.');
}

if (
  draftMoments.some((momento) => {
    const jugador = draftPlayers.find(({ id }) => id === momento.playerId);
    return (
      !jugador ||
      momento.rating <= jugador.rating ||
      momento.rating > 99 ||
      !Number.isFinite(momento.price) ||
      momento.price <= 0 ||
      !momento.title.trim()
    );
  })
) {
  throw new Error('El banco de Momentos del Draft contiene cartas inválidas.');
}

if (
  draftCoaches.some(
    (directorTecnico) =>
      !directorTecnico.name.trim() ||
      !directorTecnico.periods.trim() ||
      !directorTecnico.achievement.trim() ||
      !directorTecnico.associationNote.trim() ||
      directorTecnico.playerIds.some(
        (id) => !draftPlayers.some((jugador) => jugador.id === id),
      ),
  )
) {
  throw new Error('La base de directores técnicos del Draft es inválida.');
}

const DIRECTORES_TECNICOS_DISPONIBLES = draftCoaches.filter(
  (directorTecnico) => directorTecnico.playerIds.length > 0,
);

function mezclar<T>(elementos: T[]) {
  const resultado = [...elementos];
  for (let indice = resultado.length - 1; indice > 0; indice--) {
    const aleatorio = Math.floor(Math.random() * (indice + 1));
    [resultado[indice], resultado[aleatorio]] = [
      resultado[aleatorio],
      resultado[indice],
    ];
  }
  return resultado;
}

function repartirOpciones(
  posicion: Posicion,
  elegidos: JugadorElegido[],
  presupuesto: number,
) {
  const idsElegidos = new Set(elegidos.map(({ jugador }) => jugador.id));
  const jugadoresDisponibles = draftPlayers.filter(
    (jugador) =>
      jugador.position === posicion && !idsElegidos.has(jugador.id),
  );
  const disponibles: CartaDraft[] = [];
  for (const jugador of jugadoresDisponibles) {
    disponibles.push(jugador);
    for (const momento of draftMoments.filter(
      (carta) => carta.playerId === jugador.id,
    )) {
      disponibles.push({
        ...jugador,
        rating: momento.rating,
        price: momento.price,
        momento,
      });
    }
  }

  const opciones: CartaDraft[] = [];
  const idsEnOpciones = new Set<string>();
  for (const carta of mezclar(disponibles)) {
    if (idsEnOpciones.has(carta.id)) continue;
    opciones.push(carta);
    idsEnOpciones.add(carta.id);
    if (opciones.length === 3) break;
  }
  const opcionesAsequibles = disponibles
    .filter(
      (carta) =>
        carta.price <= presupuesto &&
        !opciones.slice(0, -1).some(({ id }) => id === carta.id),
    )
    .sort((a, b) => a.price - b.price);

  if (
    opcionesAsequibles.length > 0 &&
    !opciones.some((jugador) => jugador.price <= presupuesto)
  ) {
    opciones[opciones.length - 1] = opcionesAsequibles[0];
  }

  return opciones;
}

function esAsequible(jugador: CartaDraft, presupuesto: number) {
  return jugador.price <= presupuesto;
}

function sortearPreguntaTrivia(idsUsados: string[]) {
  const preguntasDisponibles = draftTrivia.filter(
    (pregunta) => !idsUsados.includes(pregunta.id),
  );
  if (preguntasDisponibles.length === 0) return null;

  const dificultadesDisponibles = (
    Object.keys(PROBABILIDAD_DIFICULTAD) as DificultadTrivia[]
  ).filter((dificultad) =>
    preguntasDisponibles.some(
      (pregunta) => pregunta.dificultad === dificultad,
    ),
  );
  const pesoTotal = dificultadesDisponibles.reduce(
    (total, dificultad) => total + PROBABILIDAD_DIFICULTAD[dificultad],
    0,
  );
  let sorteo = Math.random() * pesoTotal;
  let dificultadElegida = dificultadesDisponibles[0];

  for (const dificultad of dificultadesDisponibles) {
    sorteo -= PROBABILIDAD_DIFICULTAD[dificultad];
    if (sorteo < 0) {
      dificultadElegida = dificultad;
      break;
    }
  }

  const preguntasDeLaDificultad = preguntasDisponibles.filter(
    (pregunta) => pregunta.dificultad === dificultadElegida,
  );
  return preguntasDeLaDificultad[
    Math.floor(Math.random() * preguntasDeLaDificultad.length)
  ];
}

function sortearEvento(idsUsados: string[]) {
  if (Math.random() >= PROBABILIDAD_EVENTO) return null;

  const hayTriviaDisponible = draftTrivia.some(
    (pregunta) => !idsUsados.includes(pregunta.id),
  );
  if (hayTriviaDisponible && Math.random() < 0.5) {
    const pregunta = sortearPreguntaTrivia(idsUsados);
    if (pregunta) return { tipo: 'oferta', pregunta } satisfies EstadoTrivia;
  }

  return { tipo: 'penal-oferta' } satisfies EstadoPenal;
}

function sortearZonaAtajada() {
  return ZONAS_PENAL[Math.floor(Math.random() * ZONAS_PENAL.length)].id;
}

function ratingFinal(jugador: CartaDraft, directorTecnico: DirectorTecnico) {
  return Math.min(
    99,
    jugador.rating +
      (directorTecnico.playerIds.includes(jugador.id) ? 1 : 0),
  );
}

function categoriaCarta(rating: number) {
  if (rating <= 64) return 'Bronce';
  if (rating <= 74) return 'Plata';
  if (rating <= 84) return 'Oro';
  return 'Especial';
}

function estiloCarta(rating: number) {
  if (rating <= 64) {
    return 'border-orange-300 bg-gradient-to-br from-orange-100 via-amber-300 to-orange-400';
  }
  if (rating <= 74) {
    return 'border-slate-200 bg-gradient-to-br from-white via-slate-200 to-slate-400';
  }
  if (rating <= 84) {
    return 'border-amber-200/80 bg-gradient-to-br from-amber-100 via-yellow-200 to-amber-400';
  }
  return 'border-fuchsia-200 bg-gradient-to-br from-rose-200 via-amber-200 to-sky-300';
}

export default function DraftGame() {
  const [presupuesto, setPresupuesto] = useState(PRESUPUESTO_INICIAL);
  const [equipo, setEquipo] = useState<JugadorElegido[]>([]);
  const [opciones, setOpciones] = useState<CartaDraft[]>([]);
  const [opcionesPendientes, setOpcionesPendientes] =
    useState<CartaDraft[] | null>(null);
  const [puestoSeleccionado, setPuestoSeleccionado] =
    useState<PuestoSeleccionado | null>(null);
  const [descuentoAnimado, setDescuentoAnimado] = useState<number | null>(null);
  const [evento, setEvento] = useState<EstadoEvento | null>(null);
  const [preguntasTriviaUsadas, setPreguntasTriviaUsadas] = useState<string[]>(
    [],
  );
  const [directorTecnicoId, setDirectorTecnicoId] = useState<string | null>(
    null,
  );
  const [iniciado, setIniciado] = useState(false);
  const [mensajeCompartir, setMensajeCompartir] = useState('');
  const [nombreRanking, setNombreRanking] = useState(() =>
    typeof window === 'undefined'
      ? ''
      : (window.localStorage.getItem('quepartido-draft-ranking-name') ?? ''),
  );
  const [ranking, setRanking] = useState<EntradaRanking[]>([]);
  const [enviandoRanking, setEnviandoRanking] = useState(false);
  const [mensajeRanking, setMensajeRanking] = useState('');
  const [rankingSubido, setRankingSubido] = useState(false);
  const plantelCompleto = equipo.length === TOTAL_JUGADORES;
  const directorTecnico =
    draftCoaches.find(({ id }) => id === directorTecnicoId) ?? null;
  const terminado = plantelCompleto && directorTecnico !== null;
  const sinPresupuesto =
    iniciado &&
    !plantelCompleto &&
    puestoSeleccionado !== null &&
    opciones.length > 0 &&
    opciones.every((jugador) => !esAsequible(jugador, presupuesto));

  useEffect(() => {
    if (opcionesPendientes === null) return;

    const timeout = window.setTimeout(() => {
      setOpciones(opcionesPendientes);
      setOpcionesPendientes(null);
    }, DURACION_BARAJADO_MS);

    return () => window.clearTimeout(timeout);
  }, [opcionesPendientes]);

  useEffect(() => {
    if (descuentoAnimado === null) return;

    const timeout = window.setTimeout(() => {
      setDescuentoAnimado(null);
    }, DURACION_ANIMACION_DESCUENTO_MS);

    return () => window.clearTimeout(timeout);
  }, [descuentoAnimado]);

  useEffect(() => {
    if (!terminado) return;

    void fetch('/api/draft-ranking')
      .then(async (respuesta) => {
        const datos = (await respuesta.json()) as {
          ranking?: EntradaRanking[];
          error?: string;
        };
        if (!respuesta.ok) {
          throw new Error(datos.error ?? 'No se pudo cargar el ranking.');
        }
        setRanking(datos.ranking ?? []);
      })
      .catch((error: unknown) => {
        setMensajeRanking(
          error instanceof Error
            ? error.message
            : 'No se pudo cargar el ranking.',
        );
      });
  }, [terminado]);

  const iniciarDraft = () => {
    setEquipo([]);
    setPresupuesto(PRESUPUESTO_INICIAL);
    setOpciones([]);
    setOpcionesPendientes(null);
    setPuestoSeleccionado(null);
    setDescuentoAnimado(null);
    setEvento(null);
    setPreguntasTriviaUsadas([]);
    setDirectorTecnicoId(null);
    setMensajeCompartir('');
    setMensajeRanking('');
    setRankingSubido(false);
    setIniciado(true);
  };

  const seleccionarPuesto = (posicion: Posicion, puesto: number) => {
    const cantidadElegida = equipo.filter(
      (elegido) => elegido.posicion === posicion,
    ).length;
    if (
      !iniciado ||
      terminado ||
      evento !== null ||
      puestoSeleccionado !== null ||
      opcionesPendientes !== null ||
      opciones.length > 0 ||
      puesto < 0 ||
      puesto >= CUPOS[posicion] ||
      equipo.some(
        (elegido) =>
          elegido.posicion === posicion && elegido.puesto === puesto,
      ) ||
      cantidadElegida >= CUPOS[posicion]
    ) {
      return;
    }

    setPuestoSeleccionado({ posicion, puesto });
    setOpciones([]);
    setOpcionesPendientes(repartirOpciones(posicion, equipo, presupuesto));
  };

  const elegirJugador = (jugador: CartaDraft) => {
    if (
      !puestoSeleccionado ||
      evento !== null ||
      jugador.position !== puestoSeleccionado.posicion ||
      equipo.some((elegido) => elegido.jugador.id === jugador.id) ||
      equipo.some(
        (elegido) =>
          elegido.posicion === puestoSeleccionado.posicion &&
          elegido.puesto === puestoSeleccionado.puesto,
      ) ||
      equipo.filter(
        (elegido) => elegido.posicion === puestoSeleccionado.posicion,
      ).length >= CUPOS[puestoSeleccionado.posicion] ||
      !esAsequible(jugador, presupuesto)
    ) {
      return;
    }

    const siguienteEquipo = [
      ...equipo,
      {
        jugador,
        posicion: puestoSeleccionado.posicion,
        puesto: puestoSeleccionado.puesto,
      },
    ];
    const siguientePresupuesto = presupuesto - jugador.price;
    setEquipo(siguienteEquipo);
    setPresupuesto(siguientePresupuesto);
    setDescuentoAnimado(jugador.price);
    setOpciones([]);
    setOpcionesPendientes(null);
    setPuestoSeleccionado(null);
    setMensajeCompartir('');

    const siguienteEvento = sortearEvento(preguntasTriviaUsadas);
    if (siguienteEvento?.tipo === 'oferta') {
      setPreguntasTriviaUsadas((usadas) => [
        ...usadas,
        siguienteEvento.pregunta.id,
      ]);
    }
    setEvento(siguienteEvento);
  };

  const aceptarTrivia = () => {
    if (evento?.tipo !== 'oferta') return;

    setEvento({
      tipo: 'pregunta',
      pregunta: evento.pregunta,
      opciones: mezclar(evento.pregunta.opciones),
    });
  };

  const responderTrivia = (respuesta: string) => {
    if (evento?.tipo !== 'pregunta') return;

    const acertada = respuesta === evento.pregunta.respuesta;
    const recompensa = RECOMPENSAS_TRIVIA[evento.pregunta.dificultad];
    const cambio = acertada
      ? recompensa.acierto
      : -Math.min(recompensa.error, presupuesto);

    setPresupuesto(Math.max(0, presupuesto + cambio));
    setEvento({
      tipo: 'resultado',
      pregunta: evento.pregunta,
      acertada,
      cambio,
    });
  };

  const comenzarPenal = () => {
    if (evento?.tipo !== 'penal-oferta') return;
    setEvento({ tipo: 'penal-tiro' });
  };

  const patearPenal = (zona: ZonaPenal) => {
    if (evento?.tipo !== 'penal-tiro') return;

    const zonaAtajada = sortearZonaAtajada();
    const atajada = zona === zonaAtajada;
    if (!atajada) {
      setPresupuesto((actual) => actual + RECOMPENSA_PENAL);
    }
    setEvento({ tipo: 'penal-resultado', zona, atajada });
  };

  const elegirDirectorTecnico = (id: string) => {
    if (
      !plantelCompleto ||
      !DIRECTORES_TECNICOS_DISPONIBLES.some((dt) => dt.id === id)
    ) {
      return;
    }
    setDirectorTecnicoId(id);
  };

  const promedio =
    equipo.length > 0
      ? equipo.reduce(
          (suma, { jugador }) =>
            suma +
            (directorTecnico
              ? ratingFinal(jugador, directorTecnico)
              : jugador.rating),
          0,
        ) /
        equipo.length
      : 0;

  const publicarRanking = async () => {
    if (!terminado || rankingSubido || enviandoRanking) return;

    const nombre = nombreRanking.trim().replace(/\s+/g, ' ');
    if (nombre.length < 2 || nombre.length > 24) {
      setMensajeRanking('Ingresá un nombre de entre 2 y 24 caracteres.');
      return;
    }

    setEnviandoRanking(true);
    setMensajeRanking('');
    try {
      const respuesta = await fetch('/api/draft-ranking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nombre,
          average: promedio,
          remainingBudget: presupuesto,
          teamIds: equipo.map(({ jugador }) => jugador.id),
        }),
      });

      if (!respuesta.ok) {
        const datos = (await respuesta.json()) as { error?: string };
        throw new Error(datos.error);
      }

      window.localStorage.setItem(
        'quepartido-draft-ranking-name',
        nombre,
      );
      setRankingSubido(true);
      setMensajeRanking('¡Tu valoración quedó publicada!');

      const rankingRespuesta = await fetch('/api/draft-ranking');
      if (rankingRespuesta.ok) {
        const datos = (await rankingRespuesta.json()) as {
          ranking: EntradaRanking[];
        };
        setRanking(datos.ranking);
      }
    } catch (error) {
      setMensajeRanking(
        error instanceof Error && error.message
          ? error.message
          : 'No se pudo publicar el resultado.',
      );
    } finally {
      setEnviandoRanking(false);
    }
  };

  const textoParaCompartir = () => {
    const lineas = POSICIONES.map((posicion) => {
      const nombres = equipo
        .filter((elegido) => elegido.posicion === posicion)
        .map(
          ({ jugador }) =>
            `${jugador.name}${
              jugador.momento ? ` (${jugador.momento.title})` : ''
            }`,
        )
        .join(', ');
      return `${posicion}: ${nombres || '—'}`;
    });

    return [
      `Mi FUT Draft histórico de Lanús (${FORMACION})`,
      ...(directorTecnico ? [`DT: ${directorTecnico.name}`] : []),
      ...lineas,
      `Media: ${promedio.toFixed(1)}`,
      `Dinero sobrante: ${FORMATO_DINERO.format(presupuesto)}`,
      'Armalo en quepartido.live/draft',
    ].join('\n');
  };

  const copiarEquipo = async () => {
    if (!terminado) return;
    if (!navigator.clipboard?.writeText) {
      setMensajeCompartir('Este navegador no permite copiar al portapapeles.');
      return;
    }

    try {
      await navigator.clipboard.writeText(textoParaCompartir());
      setMensajeCompartir('¡Equipo copiado para compartir!');
    } catch (error) {
      if (error instanceof DOMException) {
        setMensajeCompartir('No se pudo copiar. Revisá el permiso del navegador.');
      } else {
        throw error;
      }
    }
  };

  const cantidadPorPosicion = (posicion: Posicion) =>
    equipo.filter((elegido) => elegido.posicion === posicion).length;

  const jugadorEnPuesto = (posicion: Posicion, puesto: number) =>
    equipo.find(
      (elegido) =>
        elegido.posicion === posicion && elegido.puesto === puesto,
    )?.jugador;

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 border-b border-[#57132b]/80 bg-[#0c070a]/95 px-3 py-2.5 shadow-xl backdrop-blur-xl">
        <div className="mx-auto max-w-4xl">
          <div className="flex items-center justify-between gap-3">
            <div className="relative">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Presupuesto restante
              </p>
              <p className="text-lg font-black tabular-nums text-rose-100 sm:text-xl">
                {FORMATO_DINERO.format(presupuesto)}
              </p>
              {descuentoAnimado && (
                <span
                  aria-live="polite"
                  className="draft-budget-deduction absolute left-0 top-full z-50 whitespace-nowrap text-xs font-black text-rose-400 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
                >
                  −{FORMATO_DINERO.format(descuentoAnimado)}
                </span>
              )}
            </div>
            <div className="text-right">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Formación
              </p>
              <p className="text-lg font-black text-white sm:text-xl">
                {FORMACION}
                <span className="ml-2 text-sm text-slate-400">
                  {equipo.length}/11
                </span>
              </p>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1.5 sm:gap-2">
            {POSICIONES.map((posicion) => {
              const cantidad = equipo.filter(
                (elegido) => elegido.posicion === posicion,
              ).length;
              return (
                <div
                  key={posicion}
                  className="rounded-md border border-[#411123] bg-[#180a10] px-1.5 py-1 text-center text-[10px] font-bold text-slate-200 sm:text-xs"
                >
                  {posicion} {cantidad}/{CUPOS[posicion]}
                </div>
              );
            })}
          </div>
        </div>
      </header>

      <main className="lanus-watermark relative min-h-dvh bg-[#080609] px-3 pb-6 pt-28 font-sans text-white sm:px-6 sm:pb-10 sm:pt-32">
        <div className="relative z-10 mx-auto w-full max-w-4xl">
          <Link
            href="/"
            className="mb-3 inline-flex rounded-lg border border-[#57132b]/70 bg-[#210a13]/70 px-3 py-1.5 text-xs font-bold text-slate-200 transition-colors hover:bg-[#3a0c1d] md:mb-4 md:py-2 md:text-sm"
          >
            ← Elegir modo
          </Link>

          <header className="mb-4 md:mb-5">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-rose-200">
              QUEPARTIDO · Draft histórico
            </p>
            <h1 className="mt-1 text-2xl font-black uppercase tracking-wide md:text-4xl">
              Armá tu 11 de Lanús
            </h1>
          </header>

          <section
            aria-label={`Formación ${FORMACION}`}
            className="relative mb-4 overflow-hidden rounded-2xl border-2 border-emerald-900 bg-[#173b28] p-2 shadow-[0_15px_35px_rgba(0,0,0,0.65)] sm:p-4 md:mb-5 md:border-[3px]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(180deg, rgba(0,0,0,0.12), rgba(0,0,0,0.12) 34px, transparent 34px, transparent 68px)',
            }}
          >
            <div className="pointer-events-none absolute inset-3 rounded-xl border border-white/15" />
            <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-px bg-white/15" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15" />
            <div
              className={`relative z-10 flex flex-col justify-around ${
                iniciado
                  ? 'min-h-[320px] sm:min-h-[420px] md:min-h-[480px]'
                  : 'min-h-[220px] sm:min-h-[300px] md:min-h-[340px]'
              }`}
            >
              {(['DEL', 'MED', 'DEF', 'ARQ'] as const).map((posicion) => {
                return (
                  <div
                    key={posicion}
                    role="group"
                    className="flex items-center justify-center gap-1.5 sm:gap-3"
                    aria-label={`${NOMBRES_POSICION[posicion]}: ${
                      cantidadPorPosicion(posicion)
                    } de ${CUPOS[posicion]}`}
                  >
                    {Array.from({ length: CUPOS[posicion] }, (_, indice) => {
                      const jugador = jugadorEnPuesto(posicion, indice);
                      const seleccionada =
                        puestoSeleccionado?.posicion === posicion &&
                        puestoSeleccionado.puesto === indice;
                      const contenido = (
                        <>
                          <span
                            className={`relative flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-black shadow-md transition-colors sm:h-12 sm:w-12 ${
                              jugador
                                ? 'border-rose-100 bg-[#260a14] text-white'
                                : seleccionada
                                  ? 'border-rose-100 bg-rose-900/80 text-white ring-2 ring-rose-300/50'
                                  : 'border-dashed border-white/40 bg-slate-950/40 text-white/70'
                            }`}
                          >
                            {jugador ? (
                              <>
                                <PlayerPhoto
                                  name={jugador.name}
                                  photoId={jugador.id}
                                  className="h-full w-full"
                                />
                              </>
                            ) : (
                              '+'
                            )}
                          </span>
                          {jugador && (
                            <span className="mt-1 flex min-w-8 items-center justify-center rounded-md border border-amber-200/80 bg-gradient-to-b from-[#a21b46] to-[#5b102b] px-2 py-0.5 text-[11px] font-black leading-none text-white shadow-[0_2px_8px_rgba(0,0,0,0.55)] sm:min-w-10 sm:py-1 sm:text-sm">
                              {directorTecnico
                                ? ratingFinal(jugador, directorTecnico)
                                : jugador.rating}
                            </span>
                          )}
                          <span
                            className={`mt-1 max-w-full truncate rounded px-1.5 py-0.5 text-center text-[9px] font-bold text-white sm:text-[11px] ${
                              seleccionada ? 'bg-rose-900/80' : 'bg-slate-950/70'
                            }`}
                          >
                            {jugador ? jugador.name : posicion}
                          </span>
                        </>
                      );

                      return (
                        <div
                          key={`${posicion}-${indice}`}
                          className="flex w-[23%] max-w-[92px] flex-col items-center"
                        >
                          {jugador ? (
                            <div className="flex w-full flex-col items-center">
                              {contenido}
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={!iniciado || evento !== null}
                              onClick={() => seleccionarPuesto(posicion, indice)}
                              aria-label={`${NOMBRES_POSICION[posicion]} disponible, puesto ${
                                indice + 1
                              }. Tocar para elegir.`}
                              aria-pressed={seleccionada}
                              className="flex w-full flex-col items-center rounded-lg p-0 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200 disabled:cursor-default"
                            >
                              {contenido}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </section>

          {!iniciado ? (
            <section className="rounded-2xl border border-[#4d1428] bg-[#150a10] p-4 text-center md:p-7">
              <h2 className="text-base font-black uppercase tracking-wide md:text-lg">
                Draft 4-4-2
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-slate-300 md:text-sm">
                Elegí 1 arquero, 4 defensores, 4 mediocampistas y 2 delanteros.
                Tocá un puesto vacío en la cancha para ver tres cartas de esa
                posición. Las que superen tu presupuesto quedan bloqueadas.
                Durante el Draft pueden aparecer trivias o penales opcionales.
              </p>
              <p className="mt-3 text-xs font-bold text-rose-100 md:text-sm">
                Pozo inicial: {FORMATO_DINERO.format(PRESUPUESTO_INICIAL)}
              </p>
              <button
                type="button"
                onClick={iniciarDraft}
                className="mt-4 rounded-xl bg-[#8d1238] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-[#8d1238]/20 transition-colors hover:bg-[#a21b46] md:mt-5 md:px-6 md:py-3 md:text-sm"
              >
                Empezar draft
              </button>
            </section>
          ) : evento !== null ? (
            <section className="rounded-2xl border border-[#7d1b3c]/60 bg-gradient-to-br from-[#180a10] to-[#3a0c1d]/80 p-4 text-center shadow-xl md:p-7">
              {evento.tipo === 'oferta' ? (
                <>
                  <p className="text-xs font-black uppercase tracking-[0.2em] text-rose-200">
                    Evento especial · Nivel{' '}
                    {NOMBRES_DIFICULTAD[evento.pregunta.dificultad]}
                  </p>
                  <h2 className="mt-2 text-xl font-black uppercase md:text-2xl">
                    ¿Te animás a la trivia?
                  </h2>
                  <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-slate-300 md:text-sm">
                    Si acertás, ganás{' '}
                    {FORMATO_DINERO.format(
                      RECOMPENSAS_TRIVIA[evento.pregunta.dificultad].acierto,
                    )}
                    . Si fallás, se descuentan hasta{' '}
                    {FORMATO_DINERO.format(
                      RECOMPENSAS_TRIVIA[evento.pregunta.dificultad].error,
                    )}
                    . Podés seguir con el Draft sin jugar.
                  </p>
                  <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={aceptarTrivia}
                      className="rounded-xl bg-[#8d1238] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#a21b46] md:py-3 md:text-sm"
                    >
                      Jugar trivia
                    </button>
                    <button
                      type="button"
                      onClick={() => setEvento(null)}
                      className="rounded-xl border border-[#7d1b3c] bg-[#360d1d] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-rose-100 transition-colors hover:bg-[#50112a] md:py-3 md:text-sm"
                    >
                      Seguir con el Draft
                    </button>
                  </div>
                </>
              ) : evento.tipo === 'pregunta' ? (
                <>
                  <p className="text-xs font-black uppercase tracking-[0.2em] text-rose-200">
                    Trivia granate · Nivel{' '}
                    {NOMBRES_DIFICULTAD[evento.pregunta.dificultad]}
                  </p>
                  <h2 className="mx-auto mt-2 max-w-2xl text-lg font-black md:text-2xl">
                    {evento.pregunta.pregunta}
                  </h2>
                  <div className="mx-auto mt-4 grid max-w-2xl grid-cols-1 gap-2 sm:grid-cols-2">
                    {evento.opciones.map((opcion, indice) => (
                      <button
                        key={opcion}
                        type="button"
                        onClick={() => responderTrivia(opcion)}
                        className="rounded-xl border border-[#7d1b3c]/70 bg-[#210a13]/80 p-3 text-left text-sm font-bold text-white transition-colors hover:border-rose-200 hover:bg-[#50112a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200"
                      >
                        <span className="mr-2 text-rose-200">
                          {String.fromCharCode(65 + indice)}.
                        </span>
                        {opcion}
                      </button>
                    ))}
                  </div>
                </>
              ) : evento.tipo === 'resultado' ? (
                <>
                  <p
                    role="status"
                    aria-live="polite"
                    className="text-xs font-black uppercase tracking-[0.2em] text-rose-200"
                  >
                    {NOMBRES_DIFICULTAD[evento.pregunta.dificultad]} ·{' '}
                    {evento.acertada
                      ? '¡Respuesta correcta!'
                      : 'Respuesta incorrecta'}
                  </p>
                  <h2 className="mt-2 text-xl font-black uppercase md:text-2xl">
                    {evento.acertada
                      ? `Ganaste ${FORMATO_DINERO.format(evento.cambio)}`
                      : evento.cambio < 0
                        ? `Se descontaron ${FORMATO_DINERO.format(
                            Math.abs(evento.cambio),
                          )}`
                        : 'No quedaba saldo para descontar'}
                  </h2>
                  {!evento.acertada && (
                    <p className="mt-2 text-sm text-slate-300">
                      La respuesta era{' '}
                      <span className="font-bold text-white">
                        {evento.pregunta.respuesta}
                      </span>
                      .
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => setEvento(null)}
                    className="mt-4 rounded-xl bg-[#8d1238] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#a21b46] md:py-3 md:text-sm"
                  >
                    Volver al Draft
                  </button>
                </>
              ) : evento.tipo === 'penal-oferta' ? (
                <>
                  <p className="text-xs font-black uppercase tracking-[0.2em] text-rose-200">
                    Minijuego · Penal granate
                  </p>
                  <h2 className="mt-2 text-xl font-black uppercase md:text-2xl">
                    ¡Un penal contra Nahuel Losada!
                  </h2>
                  <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-slate-300 md:text-sm">
                    Elegí una de cinco zonas para rematar. Si convertís, sumás{' '}
                    {FORMATO_DINERO.format(RECOMPENSA_PENAL)} al presupuesto.
                    Si Losada ataja, no perdés dinero. Podés seguir con el Draft
                    sin patear.
                  </p>
                  <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={comenzarPenal}
                      className="rounded-xl bg-[#8d1238] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#a21b46] md:py-3 md:text-sm"
                    >
                      Patear penal
                    </button>
                    <button
                      type="button"
                      onClick={() => setEvento(null)}
                      className="rounded-xl border border-[#7d1b3c] bg-[#360d1d] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-rose-100 transition-colors hover:bg-[#50112a] md:py-3 md:text-sm"
                    >
                      Seguir con el Draft
                    </button>
                  </div>
                </>
              ) : evento.tipo === 'penal-tiro' ? (
                <>
                  <p className="text-xs font-black uppercase tracking-[0.2em] text-rose-200">
                    Penal · Elegí dónde patear
                  </p>
                  <h2 className="mx-auto mt-2 max-w-lg text-lg font-black uppercase sm:text-xl md:text-2xl">
                    ¡Elegí dónde hacerle el gol a Losada!
                  </h2>
                  <div
                    role="group"
                    aria-label="Arco de Losada. Elegí una de las cinco zonas para patear."
                    className="relative mx-auto mt-4 aspect-[4/3] w-full max-w-[420px] overflow-hidden rounded-t-[2rem] border-x-4 border-t-4 border-b-8 border-white/80 bg-gradient-to-b from-emerald-950/90 to-emerald-900/80 shadow-[0_12px_30px_rgba(0,0,0,0.4)]"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-20"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(0deg, transparent, transparent 22px, rgba(255,255,255,0.45) 23px, transparent 24px), repeating-linear-gradient(90deg, transparent, transparent 22px, rgba(255,255,255,0.45) 23px, transparent 24px)',
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-1/3 bottom-0 top-1/4 border-x border-t border-white/20"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-8 left-1/2 z-0 h-20 w-20 -translate-x-1/2 opacity-40 sm:h-24 sm:w-24"
                    >
                      <PlayerPhoto
                        name="Nahuel Losada"
                        photoId="nahuel-losada"
                        className="h-full w-full"
                      />
                    </div>
                    <div className="relative z-10 grid h-full grid-cols-3 grid-rows-3 gap-1 p-2 sm:gap-3 sm:p-4">
                      {ZONAS_PENAL.map((zona) => (
                        <button
                          key={zona.id}
                          type="button"
                          onClick={() => patearPenal(zona.id)}
                          aria-label={`Patear ${zona.nombre}`}
                          className={`${zona.ubicacion} min-h-14 rounded-lg border-2 border-rose-100/80 bg-[#8d1238]/80 px-1 py-2 text-[10px] font-black text-white shadow-lg transition-colors hover:bg-[#c21b50] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:rounded-xl sm:text-xs`}
                        >
                          {zona.nombre}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-slate-400">
                    Elegí uno de los cuatro ángulos o el medio. Losada intentará
                    adivinar tu remate.
                  </p>
                </>
              ) : (
                <>
                  <p
                    role="status"
                    aria-live="polite"
                    className="text-xs font-black uppercase tracking-[0.2em] text-rose-200"
                  >
                    Penal · Remate a {NOMBRES_ZONA_PENAL[evento.zona]}
                  </p>
                  <h2 className="mt-2 text-xl font-black uppercase md:text-2xl">
                    {evento.atajada
                      ? '¡Nahuel Losada atajó el penal!'
                      : `¡Gol! Sumaste ${FORMATO_DINERO.format(
                          RECOMPENSA_PENAL,
                        )}`}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEvento(null)}
                    className="mt-4 rounded-xl bg-[#8d1238] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#a21b46] md:py-3 md:text-sm"
                  >
                    Volver al Draft
                  </button>
                </>
              )}
            </section>
          ) : terminado ? (
            <section className="rounded-2xl border border-[#7d1b3c]/60 bg-gradient-to-br from-[#180a10] to-[#3a0c1d]/80 p-4 text-center shadow-xl md:p-8">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-rose-200">
                Plantel completo · {FORMACION}
              </p>
              <h2 className="mt-2 text-xl font-black uppercase md:text-3xl">
                ¡Plantel armado con éxito!
              </h2>
              <div className="mx-auto mt-4 grid max-w-lg grid-cols-1 gap-2 sm:grid-cols-2 md:mt-5 md:gap-3">
                <div className="rounded-xl border border-[#4c1428] bg-black/40 p-3 md:p-4">
                  <p className="text-2xl font-black text-white md:text-3xl">
                    {promedio.toFixed(1)}
                  </p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Media del equipo
                  </p>
                </div>
                <div className="rounded-xl border border-[#4c1428] bg-black/40 p-3 md:p-4">
                  <p className="text-lg font-black text-rose-200 md:text-2xl">
                    {FORMATO_DINERO.format(presupuesto)}
                  </p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Dinero sobrante
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm font-bold text-rose-100">
                DT: {directorTecnico?.name}
              </p>
              <div className="mx-auto mt-4 max-w-lg rounded-2xl border border-[#57132b] bg-[#10070b]/90 p-3 text-left md:p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rose-200">
                      Ranking global
                    </p>
                    <h3 className="mt-1 text-base font-black text-white">
                      Mejor valoración
                    </h3>
                  </div>
                  {rankingSubido && (
                    <span className="rounded-full border border-emerald-300/30 bg-emerald-950/60 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-emerald-200">
                      Publicado
                    </span>
                  )}
                </div>

                {ranking.length > 0 ? (
                  <ol className="mt-3 space-y-1.5">
                    {ranking.slice(0, 5).map((entrada, indice) => (
                      <li
                        key={entrada.id}
                        className="grid grid-cols-[28px_1fr_auto] items-center gap-2 rounded-lg border border-white/5 bg-black/20 px-2 py-2"
                      >
                        <span className="text-center text-sm font-black text-rose-200">
                          {indice + 1}
                        </span>
                        <span className="truncate text-xs font-bold text-white sm:text-sm">
                          {entrada.name}
                        </span>
                        <span className="text-sm font-black text-rose-100">
                          {entrada.average.toFixed(1)}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 rounded-lg border border-white/5 bg-black/20 p-3 text-center text-xs text-slate-400">
                    Aún no hay resultados publicados.
                  </p>
                )}

                {!rankingSubido && (
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
                    <label className="sr-only" htmlFor="nombre-ranking-draft">
                      Nombre para el ranking
                    </label>
                    <input
                      id="nombre-ranking-draft"
                      type="text"
                      value={nombreRanking}
                      onChange={(event) =>
                        setNombreRanking(event.target.value.slice(0, 24))
                      }
                      placeholder="Tu nombre"
                      maxLength={24}
                      autoComplete="nickname"
                      className="min-w-0 rounded-lg border border-[#7d1b3c] bg-[#210a13] px-3 py-2 text-sm font-bold text-white outline-none placeholder:text-slate-500 focus:border-rose-300"
                    />
                    <button
                      type="button"
                      disabled={enviandoRanking}
                      onClick={publicarRanking}
                      className="rounded-lg bg-[#8d1238] px-4 py-2 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#a21b46] disabled:cursor-wait disabled:opacity-60"
                    >
                      {enviandoRanking ? 'Publicando...' : 'Subir valoración'}
                    </button>
                  </div>
                )}
                {mensajeRanking && (
                  <p
                    role="status"
                    className="mt-2 text-center text-xs font-bold text-rose-100"
                  >
                    {mensajeRanking}
                  </p>
                )}
              </div>
              <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row sm:flex-wrap md:mt-5 md:gap-3">
                <button
                  type="button"
                  onClick={copiarEquipo}
                  className="w-full rounded-xl bg-[#8d1238] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-[#a21b46] sm:w-auto md:py-3 md:text-sm"
                >
                  Copiar equipo
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    textoParaCompartir(),
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full rounded-xl border border-[#7d1b3c] bg-[#360d1d] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-rose-100 transition-colors hover:bg-[#50112a] sm:w-auto md:py-3 md:text-sm"
                >
                  Compartir por WhatsApp
                </a>
                <button
                  type="button"
                  onClick={iniciarDraft}
                  className="w-full rounded-xl border border-[#57132b] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-slate-200 transition-colors hover:bg-[#210a13] sm:w-auto md:py-3 md:text-sm"
                >
                  Nuevo draft
                </button>
              </div>
              {mensajeCompartir && (
                <p role="status" className="mt-3 text-sm text-rose-100">
                  {mensajeCompartir}
                </p>
              )}
            </section>
          ) : plantelCompleto ? (
            <section className="rounded-2xl border border-[#7d1b3c]/60 bg-gradient-to-br from-[#180a10] to-[#3a0c1d]/80 p-4 text-center shadow-xl md:p-7">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-rose-200">
                Último paso · Director técnico
              </p>
              <h2 className="mt-2 text-xl font-black uppercase md:text-2xl">
                Elegí quién dirigirá a tu 11
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-slate-300 md:text-sm">
                Cada jugador de tu equipo dirigido por el DT elegido suma +1 de
                rating, con un máximo de 99. La media final cuenta para el
                ranking.
              </p>
              <p className="mt-2 text-[10px] font-semibold text-amber-200">
                Las asociaciones históricas de jugadores son aproximadas; cada
                DT indica la referencia usada.
              </p>
              <div className="mx-auto mt-4 grid max-w-2xl grid-cols-1 gap-2 sm:grid-cols-2">
                {DIRECTORES_TECNICOS_DISPONIBLES.map((dt) => {
                  const jugadoresBeneficiados = equipo.filter(({ jugador }) =>
                    dt.playerIds.includes(jugador.id),
                  ).length;
                  return (
                    <button
                      key={dt.id}
                      type="button"
                      onClick={() => elegirDirectorTecnico(dt.id)}
                      className="rounded-xl border border-[#7d1b3c]/70 bg-[#210a13]/80 p-4 text-left transition-colors hover:border-rose-200 hover:bg-[#50112a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200"
                    >
                      <span className="block text-base font-black text-white">
                        {dt.name}
                      </span>
                      <span className="mt-1 block text-[10px] font-bold uppercase tracking-wide text-rose-200">
                        {dt.periods}
                      </span>
                      <span className="mt-2 block text-xs leading-relaxed text-slate-200">
                        {dt.achievement}
                      </span>
                      <span className="mt-2 block text-xs font-bold text-rose-100">
                        {jugadoresBeneficiados > 0
                          ? `Mejorará a ${jugadoresBeneficiados} ${
                              jugadoresBeneficiados === 1
                                ? 'jugador'
                                : 'jugadores'
                            } de tu equipo`
                          : 'No hay jugadores asociados en tu equipo'}
                      </span>
                      <span className="mt-1 block text-[10px] leading-relaxed text-slate-400">
                        {dt.associationNote}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-[#411123] bg-[#13090e]/95 p-3 md:p-6">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2 md:mb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Elección {equipo.length + 1} de {TOTAL_JUGADORES}
                  </p>
                  <h2 className="mt-1 text-base font-black md:text-xl">
                    {puestoSeleccionado
                      ? `Elegí un ${NOMBRES_POSICION[puestoSeleccionado.posicion].toLowerCase()}`
                      : 'Elegí un puesto en la cancha'}
                  </h2>
                </div>
                <p className="text-[11px] font-semibold text-slate-400 md:text-xs">
                  {puestoSeleccionado
                    ? `${
                        CUPOS[puestoSeleccionado.posicion] -
                        equipo.filter(
                          (elegido) =>
                            elegido.posicion === puestoSeleccionado.posicion,
                        ).length
                      } cupos restantes`
                    : 'Tocá un puesto vacío para ver sus cartas'}
                </p>
              </div>

              {puestoSeleccionado === null ? (
                <p
                  role="status"
                  className="rounded-xl border border-white/10 bg-black/20 p-3 text-center text-xs text-slate-300 md:text-sm"
                >
                  Elegí cualquier puesto vacío de la cancha para ver opciones de
                  esa posición.
                </p>
              ) : opcionesPendientes !== null ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="py-2 text-center"
                >
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-4">
                    {Array.from({ length: 3 }, (_, indice) => (
                      <div
                        key={indice}
                        aria-hidden="true"
                        style={{ animationDelay: `${indice * 120}ms` }}
                        className="draft-shuffle-card relative mx-auto flex min-h-[220px] w-full max-w-[240px] flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-[#8d2346]/80 bg-gradient-to-br from-[#260b16] via-[#13090e] to-[#4a1425] text-rose-100 shadow-lg md:min-h-64 md:max-w-[256px]"
                      >
                        <div className="absolute inset-2 rounded-xl border border-rose-100/20" />
                        <span className="text-4xl md:text-5xl" aria-hidden="true">
                          ⚽
                        </span>
                        <span className="mt-3 text-[10px] font-black uppercase tracking-[0.25em]">
                          QUEPARTIDO
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs font-bold uppercase tracking-wider text-rose-200 md:mt-4 md:text-sm">
                    Barajando las opciones…
                  </p>
                </div>
              ) : (
                <>
                  {sinPresupuesto && (
                    <div
                      role="alert"
                      className="mb-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-100 md:mb-4 md:p-4 md:text-sm"
                    >
                      <p className="font-bold">
                        Ninguna de estas cartas entra en el presupuesto restante.
                      </p>
                      <p className="mt-1 text-rose-200/80">
                        Vas a tener que administrar mejor el pozo en un nuevo draft.
                      </p>
                      <button
                        type="button"
                        onClick={iniciarDraft}
                        className="mt-3 rounded-lg bg-rose-700 px-4 py-2 text-xs font-black uppercase tracking-wider text-white hover:bg-rose-600"
                      >
                        Reiniciar draft
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-4">
                    {opciones.map((jugador) => {
                      const asequible = esAsequible(jugador, presupuesto);
                      return (
                        <button
                          key={jugador.id}
                          type="button"
                          disabled={!asequible}
                          onClick={() => elegirJugador(jugador)}
                          aria-label={`${jugador.name}${
                            jugador.momento
                              ? `, Momento ${jugador.momento.title}`
                              : ''
                          }, ${jugador.position}, rating ${jugador.rating}, ${FORMATO_DINERO.format(jugador.price)}${
                            asequible ? '' : ', fuera de presupuesto'
                          }`}
                          className="group text-left disabled:cursor-not-allowed"
                        >
                          <CartaJugador
                            jugador={jugador}
                            asequible={asequible}
                          />
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      </main>
    </>
  );
}

function CartaJugador({
  jugador,
  asequible,
}: {
  jugador: CartaDraft;
  asequible: boolean;
}) {
  return (
    <div
      style={
        jugador.rating >= 85
          ? {
              backgroundImage:
                'linear-gradient(135deg, #fda4af 0%, #fde68a 24%, #86efac 48%, #7dd3fc 72%, #c4b5fd 100%)',
            }
          : undefined
      }
      className={`relative mx-auto flex min-h-[228px] w-full max-w-[240px] flex-col justify-between overflow-hidden rounded-2xl border p-3 text-slate-950 shadow-lg transition-transform group-hover:scale-[1.02] md:min-h-[280px] md:max-w-[256px] md:p-4 ${estiloCarta(jugador.rating)} ${
        asequible ? '' : 'opacity-60'
      }`}
    >
      <div className="absolute inset-2 rounded-xl border border-slate-950/15" />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-3xl font-black leading-none md:text-4xl">
            {jugador.rating}
          </p>
          <p className="mt-1 text-xs font-black uppercase tracking-widest">
            {jugador.position}
          </p>
        </div>
        <span className="rounded-full border border-slate-950/20 bg-white/40 px-2 py-1 text-[9px] font-black uppercase tracking-wider">
          {jugador.momento ? 'Momento' : categoriaCarta(jugador.rating)}
        </span>
      </div>
      <div className="relative py-2 text-center md:py-4">
        <p className="text-base font-black leading-tight md:text-lg">
          {jugador.name}
        </p>
        <PlayerPhoto
          name={jugador.name}
          photoId={jugador.id}
          className="mx-auto mt-1 h-20 w-20 text-xl md:h-28 md:w-28 md:text-2xl"
        />
        <p className="mt-1 text-[9px] font-black uppercase tracking-[0.16em] opacity-70 md:text-[10px] md:tracking-[0.2em]">
          Club Atlético Lanús
        </p>
        {jugador.momento && (
          <p className="mt-1 text-[9px] font-black uppercase tracking-wide text-rose-900 md:text-[10px]">
            {jugador.momento.title}
          </p>
        )}
      </div>
      <div className="relative border-t border-slate-950/20 pt-1.5 text-center md:pt-2">
        <div className="rounded-lg bg-white/35 px-2 py-1">
          <p className="text-[9px] font-black uppercase tracking-wider opacity-70">
            Precio
          </p>
          <p className="whitespace-nowrap text-lg font-black leading-tight md:text-2xl">
            {FORMATO_DINERO.format(jugador.price)}
          </p>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-2 md:mt-2">
          <EstadisticaCarta
            etiqueta="Partidos"
            valor={
              jugador.matches !== null && jugador.matches > 0
                ? jugador.matches.toLocaleString('es-AR')
                : 'S/D'
            }
          />
          <EstadisticaCarta
            etiqueta="Goles"
            valor={
              jugador.goals !== null
                ? jugador.goals.toLocaleString('es-AR')
                : 'S/D'
            }
          />
        </div>
      </div>
      {!asequible && (
        <p className="relative mt-1 text-center text-[9px] font-black uppercase tracking-wider md:mt-2 md:text-[10px]">
          Presupuesto insuficiente
        </p>
      )}
    </div>
  );
}

function EstadisticaCarta({
  etiqueta,
  valor,
}: {
  etiqueta: string;
  valor: string;
}) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[8px] font-black uppercase tracking-wider opacity-70">
        {etiqueta}
      </p>
      <p className="truncate text-[11px] font-black md:text-xs">{valor}</p>
    </div>
  );
}
