import { PlatformLogo } from "@/components/PlatformLogo";
import { PosterImage } from "@/components/PosterImage";
import { buttonClass } from "@/lib/ui";
import type { RoomMatch } from "@/lib/ver-juntos/core";

/** One title of the result, with where to watch it. `detail` is «4 de 5 dijeron sí» in a group. */
export function ResultCard({ match, href, detail, nobodyHasIt }: { match: RoomMatch; href: string | null; detail?: string | null; nobodyHasIt: string }) {
  const meta = [match.year, detail].filter(Boolean).join(" · ");
  return (
    <li className="vj-panel flex flex-wrap gap-4 p-3" data-testid="vj-match">
      <div className="w-20 shrink-0 self-start overflow-hidden rounded-xl">
        <PosterImage name={match.title} posterPath={match.posterPath} tmdbSize="w185" sizes="80px" />
      </div>
      <div className="flex min-w-0 flex-[1_1_11rem] flex-col justify-center gap-2">
        <div>
          <p className="font-serif text-xl leading-tight text-paper">{match.title}</p>
          {meta ? <p className="mt-0.5 text-sm text-[#c3cad0]">{meta}</p> : null}
        </div>
        {href && match.platform && match.platformKey ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "secondary", className: "h-auto max-w-full gap-2 self-start whitespace-normal px-4 text-left" })}>
            <PlatformLogo platform={match.platformKey} size={20} />
            Abrir en {match.platform}
          </a>
        ) : (
          <p className="text-sm text-[#c3cad0]">{nobodyHasIt}</p>
        )}
      </div>
    </li>
  );
}
