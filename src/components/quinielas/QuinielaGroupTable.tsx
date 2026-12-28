import { PersonAvatar } from "@/components/lists/PersonAvatar";
import { Avance } from "@/components/quinielas/Marco";
import type { GroupStanding } from "@/lib/quinielas/groups";

/**
 * «Tu grupo» (FIL-I51-3): faces, first names and hits; before any winner, how far each ballot is.
 * Never an email; the picks themselves are in «Las boletas» (FIL-I51-13).
 */
export const QuinielaGroupTable = ({ standings, total, announced }: { standings: GroupStanding[]; total: number; announced: number }) => (
  <ol className="qn-tabla" aria-label="Tu grupo" data-quiniela-group-table>
    {standings.map((member, index) => (
      <li key={index} data-tu={member.isYou ? "" : undefined}>
        <PersonAvatar person={member} size={36} />
        <div>
          <p>
            <span>
              {member.isYou ? "Tú" : member.name}
              {member.isOwner && !member.isYou ? <span className="sr-only"> (creó el grupo)</span> : null}
            </span>
            <span className="ex-num" data-puntos={announced > 0 && member.hits > 0 ? "" : undefined}>
              {announced > 0 ? `${member.hits} ${member.hits === 1 ? "acierto" : "aciertos"}` : `${member.voted} de ${total}`}
            </span>
          </p>
          <Avance
            value={announced > 0 ? member.hits : member.voted}
            total={announced > 0 ? announced : total}
            tono={announced > 0 ? "puntos" : member.isYou ? undefined : "otro"}
          />
        </div>
      </li>
    ))}
  </ol>
);
