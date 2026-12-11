/**
 * Utilidades puras de zona horaria basadas en `Intl` (sin librerias externas).
 *
 * Las plantillas de horario se guardan como texto "HH:mm" interpretado en la
 * zona horaria de la clinica, pero el servidor puede correr en cualquier zona
 * (UTC en produccion). Estas funciones convierten esa hora de pared al instante
 * UTC real (manejando DST) para que los slots se serialicen correctamente.
 */

interface ZoneParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const DST_GAP_SEARCH_LIMIT_MINUTES = 180;
const OFFSET_SAMPLE_HOURS = [-36, -24, 0, 24, 36] as const;

function getZoneParts(date: Date, timeZone: string): ZoneParts {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const map: Record<string, number> = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = Number(part.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour,
    minute: map.minute,
    second: map.second,
  };
}

/** Offset en ms de la zona respecto de UTC en el instante dado (incl. DST). */
function getZoneOffsetMs(date: Date, timeZone: string): number {
  const p = getZoneParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - date.getTime();
}

/**
 * Convierte una hora local en su instante UTC. En una hora repetida por el
 * cambio de otoño se elige la primera ocurrencia; en una hora inexistente por
 * el cambio de primavera se avanza al primer minuto local válido.
 */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const wallTime = { year, month, day, hour, minute };
  const candidates = possibleInstantsForWallTime(wallTime, timeZone);
  if (candidates.length > 0) return candidates[0]!;

  // La hora local cae dentro del salto de primavera. Las plantillas de agenda
  // no deben retroceder al día anterior; se ajusta al primer minuto local válido.
  for (let offset = 1; offset <= DST_GAP_SEARCH_LIMIT_MINUTES; offset++) {
    const nextWallTime = addWallMinutes(wallTime, offset);
    const nextCandidates = possibleInstantsForWallTime(nextWallTime, timeZone);
    if (nextCandidates.length > 0) return nextCandidates[0]!;
  }

  throw new RangeError(`No se pudo resolver ${timeZone} para la fecha y hora indicadas`);
}

function addWallMinutes(
  wallTime: Pick<ZoneParts, "year" | "month" | "day" | "hour" | "minute">,
  minutes: number,
): Pick<ZoneParts, "year" | "month" | "day" | "hour" | "minute"> {
  const date = new Date(
    Date.UTC(
      wallTime.year,
      wallTime.month - 1,
      wallTime.day,
      wallTime.hour,
      wallTime.minute + minutes,
    ),
  );
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
  };
}

function possibleInstantsForWallTime(
  wallTime: Pick<ZoneParts, "year" | "month" | "day" | "hour" | "minute">,
  timeZone: string,
): Date[] {
  const wallMs = Date.UTC(
    wallTime.year,
    wallTime.month - 1,
    wallTime.day,
    wallTime.hour,
    wallTime.minute,
  );
  const offsets = new Set(
    OFFSET_SAMPLE_HOURS.map((hours) =>
      getZoneOffsetMs(new Date(wallMs + hours * 60 * 60 * 1000), timeZone),
    ),
  );

  return [...offsets]
    .map((offset) => new Date(wallMs - offset))
    .filter((instant) => {
      const actual = getZoneParts(instant, timeZone);
      return (
        actual.year === wallTime.year &&
        actual.month === wallTime.month &&
        actual.day === wallTime.day &&
        actual.hour === wallTime.hour &&
        actual.minute === wallTime.minute
      );
    })
    .sort((a, b) => a.getTime() - b.getTime());
}

/** Fecha calendario (year/month/day) de un instante visto en una zona horaria. */
export function calendarDateInZone(
  date: Date,
  timeZone: string,
): { year: number; month: number; day: number } {
  const p = getZoneParts(date, timeZone);
  return { year: p.year, month: p.month, day: p.day };
}

/**
 * Dia de la semana (0=domingo .. 6=sabado) de una fecha calendario, compatible
 * con `Date.getDay()` y `template.dayOfWeek`. Usa mediodia UTC para evitar
 * ambiguedades en bordes de DST.
 */
export function weekdayOfDate(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay();
}
