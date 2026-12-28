import { SalaLinkActions } from "@/app/ver-juntos/sala/SalaLinkActions";

/** The room's link with «Copiar» and «Compartir…», for a room of two and for a group. */
export function InvitePanel({ title, body, link }: { title: string; body: string; link: string }) {
  return (
    <section aria-labelledby="sala-enlace" className="vj-panel flex flex-col gap-3 p-4" data-sala-enlace>
      <div className="flex flex-col gap-1">
        <h2 id="sala-enlace" className="font-serif text-xl text-paper">
          {title}
        </h2>
        <p className="text-sm text-[#c3cad0]">{body}</p>
      </div>
      <p className="vidrio-campo break-all rounded-xl px-3.5 py-2.5 text-sm" data-sala-enlace-texto>
        {link}
      </p>
      <SalaLinkActions link={link} />
    </section>
  );
}
