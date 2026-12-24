import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { ImdbAttribution } from "@/components/ImdbAttribution";
import { AbrirAgregar } from "@/components/lists/YearTopAbrirAgregar";
import { PosterImage } from "@/components/PosterImage";
import { cn } from "@/lib/cn";
import { YEAR_TOP_ADD_NUDGE, YEAR_TOP_SIZE, yearTopCountLabel } from "@/lib/cine-top";
import { mejorLibre, mejorResumen, mejorTitle, podioDe, TU_Y_IMDB_FILAS, tuAno, tuMesLinea, tuYImdb } from "@/lib/inicio/mejor";
import { agregaTuNumero, HASTA_AQUI } from "@/lib/inicio/mejor-editar";
import { focusRing } from "@/lib/ui";

const Icon = ({ d, className, width = 1.9 }: { d: string; className?: string; width?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" className={cn("shrink-0", className)} aria-hidden="true">
    <path d={d} />
  </svg>
);
const TROFEO = "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4";
const MAS = "M12 5v14M5 12h14";
const SIGUE = "m9 6 6 6-6 6";

const Estrella = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={cn("shrink-0", className)} aria-hidden="true">
    <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" />
  </svg>
);

/** `watchedAt` is null when the film has no real date («La vi» in the add sheet): it reads «Vista». */
export type YearTopItem = { id: string; catalogId: string; name: string; posterPath: string | null; rating: number | null; watchedAt: Date | null };

const day = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" });
const shortDay = (watchedAt: Date) => day.format(watchedAt).replace(".", "");
export const seenOn = (watchedAt: Date | null) => (watchedAt ? `Vista el ${shortDay(watchedAt)}` : "Vista");

const heading = "font-serif text-[1.5625rem] font-semibold leading-[1.1] tracking-[-0.022em] text-paper lg:text-[1.875rem]";
const eyebrow = "text-xs font-semibold uppercase leading-4 tracking-[0.16em]";

/** One place of the podium as a ticket: the poster's art, its number, and the title and your rating on the stub. */
const Boleto = ({ rank, item, editable }: { rank: number; item: YearTopItem | null; editable: boolean }) => {
  const first = rank === 1;
  if (!item) {
    const texto = (
      <span className="lm-libre-texto">
        <span className="font-serif text-[2.75rem] font-semibold leading-none text-[#ff8fc0] tabular-nums">{rank}</span>
        <span className="text-sm font-semibold leading-[18px] text-paper">{editable ? `Agrega tu número ${rank}` : "Libre"}</span>
      </span>
    );
    return editable ? (
      <AbrirAgregar className="lm-libre" label={`Agrega tu número ${rank}`}>
        {texto}
      </AbrirAgregar>
    ) : (
      <div className="lm-libre" aria-hidden="true">
        {texto}
      </div>
    );
  }
  const fecha = item.watchedAt ? shortDay(item.watchedAt) : null;
  return (
    <Link href={`/titulos/${item.id}`} className={cn("lm-boleto-marco press-scale", focusRing)} aria-label={`Número ${rank}: ${item.name}${item.rating != null ? `. Tu nota: ${item.rating}` : ""}`}>
      <span className="lm-boleto">
        <span className="lm-boleto-luz" aria-hidden="true">
          <PosterImage name="" posterPath={item.posterPath} sizes="120px" tmdbSize="w185" ratio="fill" />
        </span>
        <span className="lm-boleto-arte">
          <span className="absolute inset-0">
            <PosterImage name="" posterPath={item.posterPath} sizes={first ? "(min-width: 48rem) 340px, 100vw" : "(min-width: 48rem) 264px, 50vw"} tmdbSize={first ? "w500" : "w342"} ratio="fill" priority={first} />
          </span>
          {first ? <span className="lm-sello">Tu película del año</span> : null}
          <span className="lm-uno" aria-hidden="true">
            {rank}
          </span>
        </span>
        <span className="lm-boleto-pie">
          <span className="min-w-0 flex-1">
            <span className="lm-boleto-titulo line-clamp-2">{item.name}</span>
            {first ? (
              <span className="lm-boleto-dato">{seenOn(item.watchedAt)}</span>
            ) : (
              <span className="lm-boleto-dato">
                {item.rating != null ? (
                  <span className="flex items-center gap-1 font-bold text-[#f5cd62] lg:hidden">
                    <Estrella className="size-[13px]" />
                    {item.rating}
                  </span>
                ) : null}
                <span className="truncate text-[#c4cad1] lg:hidden">{fecha ? `${item.rating != null ? "· " : ""}${fecha}` : item.rating != null ? "" : "Vista"}</span>
                <span className="truncate max-lg:hidden">{seenOn(item.watchedAt)}</span>
              </span>
            )}
          </span>
          {item.rating != null ? (
            <span className="lm-talon" aria-hidden="true">
              Tu nota
              <strong>{item.rating}</strong>
            </span>
          ) : null}
        </span>
      </span>
    </Link>
  );
};

/**
 * The person's top of the year, open (FIL-105): the podium as three tickets, places 4 on in a card
 * with the day each was seen and its rating, «Tu año» and «Tú y IMDb». On a wide screen the tickets
 * stand side by side and the list shares the width with the cards.
 * `actions` are the header's own (share); `editor` is the owner's «Agregar películas» and «Ordenar»;
 * `imdb` is the year's best by IMDb, to say where the two lists meet.
 */
export const YearTopLista = ({
  year,
  items,
  imdb = [],
  editor,
  actions,
  backHref = "/listas",
  backLabel = "Todas las listas",
}: {
  year: number;
  items: YearTopItem[];
  imdb?: readonly { catalogId: string; rank: number }[];
  editor?: ReactNode;
  actions?: ReactNode;
  backHref?: string;
  backLabel?: string;
}) => {
  const top = items;
  const resto = top.slice(3);
  // The owner closes the list with «Agrega tu número N»; a visitor still sees the free places up to ten.
  const libre = editor ? null : mejorLibre(top.length);
  const ano = tuAno(top);
  const cruce = tuYImdb(year, top, imdb);
  const datos = [
    { key: "cuantas", value: String(ano.count), line: ano.count === 1 ? "película en tu top" : "películas en tu top", gold: false },
    ...(ano.media ? [{ key: "media", value: ano.media, line: "tu nota media", gold: true }] : []),
    ...(ano.mes ? [{ key: "mes", value: ano.mes.corto, line: tuMesLinea(ano), gold: false }] : []),
  ];
  return (
    <div className="year-top mx-auto w-full max-w-lg md:max-w-3xl lg:max-w-none" data-lista="year-top">
      {top[0]?.posterPath ? (
        <span className="year-top-luz" aria-hidden="true">
          <PosterImage name="" posterPath={top[0].posterPath} sizes="390px" tmdbSize="w185" ratio="fill" />
        </span>
      ) : null}
      <span className="year-top-velo" aria-hidden="true" />
      <div className="lm-pagina">
        <Link href={backHref} aria-label={backLabel} className={cn("cine-disco press-scale [grid-area:atras] lg:mr-1.5 lg:mt-1 lg:self-start", focusRing)}>
          <Icon d="M15 5l-7 7 7 7" className="size-[21px]" />
        </Link>
        {actions ? <div className="flex items-center justify-self-end [grid-area:compartir]">{actions}</div> : null}
        <header className="inicio-enter mt-[18px] min-w-0 [grid-area:titulo] lg:mt-0">
          <p className={cn(eyebrow, "flex items-center gap-1.5 text-[#ff8fc0]")}>
            <Icon d={TROFEO} className="size-[15px]" width={2} />
            Tu top del año
          </p>
          <h1 className="mt-1.5 font-serif text-[2.3125rem] font-semibold leading-[1.04] tracking-[-0.022em] text-balance text-paper lg:text-[3.25rem] lg:leading-[1.02]">{mejorTitle(year)}</h1>
          <p className="mt-1.5 text-[0.9375rem] leading-5 text-[#e3e7ea] tabular-nums lg:mt-2 lg:text-base lg:leading-[22px]" data-lista="resumen">
            {mejorResumen(ano)}
            {ano.mes ? <span className="max-lg:hidden"> · {ano.mes.nombre} fue tu mes</span> : null}
          </p>
        </header>

        <ol className="lm-podio" aria-label="Podio" data-lista="podio">
          {podioDe(top).map(({ rank, item }) => (
            <li key={rank} className="inicio-enter" style={{ "--i": rank } as CSSProperties} data-podio={rank}>
              <Boleto rank={rank} item={item} editable={Boolean(editor)} />
            </li>
          ))}
        </ol>

        {editor}

        <div className="lm-cuerpo">
          {datos.length > 1 ? (
            <section aria-label="Tu año" className="lm-tj order-1 grid px-1.5 py-4 lg:col-start-2 lg:row-start-1 lg:px-2 lg:py-[18px]" style={{ gridTemplateColumns: `repeat(${datos.length}, minmax(0, 1fr))` }} data-lista="tu-ano">
              {datos.map((dato, index) => (
                <p key={dato.key} className={cn("px-2.5 text-[13px] leading-[17px] text-[#c4cad1] lg:px-3", index > 0 && "border-l border-white/[0.12]")}>
                  <strong className={cn("block font-serif text-[1.8125rem] font-semibold leading-8 tracking-[-0.022em] tabular-nums lg:text-[2rem] lg:leading-9", dato.gold ? "text-[#f5cd62]" : "text-paper")}>{dato.value}</strong>
                  {dato.line}
                </p>
              ))}
            </section>
          ) : null}

          {resto.length > 0 || libre || editor ? (
            <section aria-labelledby="lm-resto" className="order-2 min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
              <div className="mb-[13px] flex items-baseline justify-between gap-3">
                <h2 id="lm-resto" className={heading}>
                  {resto.length > 0 ? "Del 4 en adelante" : "Lo que sigue"}
                </h2>
                {resto.length > 0 ? <p className="whitespace-nowrap text-sm text-[#b4bbc3] tabular-nums lg:text-[0.9375rem]">{yearTopCountLabel(resto.length)}</p> : null}
              </div>
              <ol start={4} className="lm-tj px-3.5 py-1 lg:px-[18px]" data-lista="filas">
                {resto.map((item, index) => (
                  <li key={item.id}>
                    {index + 4 === YEAR_TOP_SIZE + 1 ? (
                      <p className="lm-hasta" data-lista="hasta-aqui">
                        {HASTA_AQUI}
                      </p>
                    ) : null}
                    <Link href={`/titulos/${item.id}`} className={cn("lm-fila is-ancha press-scale rounded-lg", focusRing)}>
                      <span className="w-8 shrink-0 text-center font-serif text-[1.875rem] font-semibold leading-none text-[#cfd5db] tabular-nums lg:w-[38px] lg:text-[2.125rem]">{index + 4}</span>
                      <span className="lm-po h-[66px] w-11">
                        <PosterImage name="" posterPath={item.posterPath} sizes="44px" tmdbSize="w185" ratio="fill" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 font-serif text-lg font-semibold leading-[1.16] tracking-[-0.022em] text-paper [overflow-wrap:anywhere] lg:text-xl">{item.name}</span>
                        <span className="mt-0.5 block truncate text-sm leading-[18px] text-[#b4bbc3] tabular-nums">{seenOn(item.watchedAt)}</span>
                      </span>
                      {item.rating != null ? (
                        <span className="lm-nota" aria-label={`Tu nota: ${item.rating}`}>
                          <Estrella className="size-[13px]" />
                          {item.rating}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                ))}
                {editor ? (
                  <li data-lista="agrega">
                    <AbrirAgregar className="lm-fila is-ancha w-full rounded-lg text-left">
                      <span className="w-8 shrink-0 text-center font-serif text-[1.875rem] font-semibold leading-none text-[#ff8fc0] tabular-nums lg:w-[38px] lg:text-[2.125rem]">{top.length + 1}</span>
                      <span className="mejor-hueco grid h-[66px] w-11 shrink-0 place-items-center rounded-lg text-[#ffb3d4]">
                        <Icon d={MAS} className="size-[18px]" width={2.2} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-base font-semibold leading-[21px] text-paper lg:text-[1.0625rem]">{agregaTuNumero(top.length)}</span>
                        <span className="block text-sm leading-[18px] text-[#b4bbc3]">{YEAR_TOP_ADD_NUDGE}</span>
                      </span>
                      <Icon d={SIGUE} className="size-[17px] text-[#a5adb6]" />
                    </AbrirAgregar>
                  </li>
                ) : null}
                {libre ? (
                  <li data-lista="libre">
                    <span className="lm-fila is-ancha">
                      <span className="w-8 shrink-0 text-center font-serif text-[1.875rem] font-semibold leading-none text-[#ff8fc0] tabular-nums lg:w-[38px] lg:text-[2.125rem]">{libre.rank}</span>
                      <span className="mejor-hueco grid h-[66px] w-11 shrink-0 place-items-center rounded-lg text-[#ffb3d4]">
                        <Icon d={MAS} className="size-[18px]" width={2.2} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-base font-semibold leading-[21px] text-paper">{libre.title}</span>
                        <span className="block text-sm leading-[18px] text-[#b4bbc3]">{libre.line}</span>
                      </span>
                    </span>
                  </li>
                ) : null}
              </ol>
            </section>
          ) : null}

          {cruce ? (
            <section aria-labelledby="lm-imdb" className="lm-tj is-imdb order-3 px-[18px] pb-[18px] pt-5 lg:col-start-2 lg:row-start-2 lg:px-5 lg:pb-5 lg:pt-[22px]" data-lista="tu-y-imdb">
              <p className={cn(eyebrow, "text-[#f5cd62]")}>Tú y IMDb</p>
              <h2 id="lm-imdb" className="mt-[5px] font-serif text-2xl font-semibold leading-[1.12] tracking-[-0.022em] text-balance text-paper">
                {cruce.title}
              </h2>
              <p className="mt-1.5 text-sm leading-5 text-[#dfe3e7] text-pretty">{cruce.line}</p>
              {cruce.coinciden.length > 0 ? (
                <ul className="mt-3">
                  {cruce.coinciden.slice(0, TU_Y_IMDB_FILAS).map(({ film, tu, imdb: lugar }) => (
                    <li key={film.id}>
                      <Link href={`/titulos/${film.id}`} className={cn("lm-fila is-chica rounded-lg", focusRing)}>
                        <span className="lm-po is-chico h-12 w-8">
                          <PosterImage name="" posterPath={film.posterPath} sizes="32px" tmdbSize="w185" ratio="fill" />
                        </span>
                        <span className="line-clamp-2 min-w-0 flex-1 font-serif text-base font-semibold leading-[1.16] tracking-[-0.022em] text-paper">{film.name}</span>
                        <span className="shrink-0 text-right text-sm leading-[18px] text-[#dfe3e7] tabular-nums">
                          Tú, {tu}
                          <br />
                          <span className="text-[#f5cd62]">IMDb, {lugar}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Link href={cruce.href} className={cn("cine-vidrio is-chico press-scale mt-3.5 w-full", focusRing)}>
                Ver lo mejor según IMDb
                <Icon d={SIGUE} className="size-[17px]" />
              </Link>
              <ImdbAttribution className="mt-3 text-[#b4ab9c]" />
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
};
