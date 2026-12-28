import Image from "next/image";
import { HitArea } from "@/components/HitArea";
import Link from "next/link";
import type { Platform } from "@/db";
import { sectionTitleClass } from "@/components/ficha/section-title";
import { cn } from "@/lib/cn";
import { isUserStreamingProvider, providerDisplayName } from "@/lib/streaming-platforms";
import { offerTypeLabel, planWatchOffers, type WatchOffer } from "@/lib/watch-providers-pick";
import { platformTitleUrl, providerHasOwnLink, providerWatchHref, type WatchIds } from "@/lib/provider-links";
import type { TitleKind } from "@/db/enums";
import { isAddOnChannel, matchWatchProviderPlatform as matchPlatform } from "@/lib/streaming-platforms";
import type { WatchProviderOffer, WatchProvidersMxData } from "@/lib/watch-providers";

type WatchProviderChipsProps = {
  providers: WatchProviderOffer[];
  max?: number;
  size?: "sm" | "md";
  className?: string;
};

export const WatchProviderChips = ({
  providers,
  max = 4,
  size = "sm",
  className = "",
}: WatchProviderChipsProps) => {
  if (providers.length === 0) {
    return null;
  }

  const visible = providers.slice(0, max);
  const overflow = providers.length - visible.length;
  const chipSize = size === "sm" ? 22 : 28;

  return (
    <div
      className={cn("flex flex-wrap items-center justify-center gap-1.5", className)}
      aria-label="Plataformas de streaming en México"
    >
      {visible.map((provider) => (
        <span
          key={provider.providerId}
          title={providerDisplayName(provider)}
          className="inline-flex overflow-hidden rounded-sm border border-chrome/80 bg-surface"
        >
          {provider.logoUrl ? (
            <Image
              src={provider.logoUrl}
              alt={providerDisplayName(provider)}
              width={chipSize}
              height={chipSize}
              className="object-cover"
              unoptimized
            />
          ) : (
            <span
              className={`flex items-center justify-center bg-chrome px-1.5 text-[9px] font-semibold uppercase text-paper ${size === "sm" ? "h-[22px] min-w-[22px]" : "h-[28px] min-w-[28px]"}`}
            >
              {provider.name.slice(0, 2)}
            </span>
          )}
        </span>
      ))}
      {overflow > 0 ? (
        <span className="rounded-sm border border-chrome/80 bg-surface px-1.5 py-0.5 text-sm text-fog">
          +{overflow}
        </span>
      ) : null}
    </div>
  );
};

const GLASS_FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const GLASS_PRESS =
  "transition-transform duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100";

const ProviderLogo = ({ provider, size }: { provider: WatchProviderOffer; size: number }) => {
  if (!provider.logoUrl) {
    return (
      <span
        style={{ width: size, height: size }}
        className="flex shrink-0 items-center justify-center rounded-[22%] bg-white/15 text-[11px] font-bold uppercase text-white"
      >
        {provider.name.slice(0, 2)}
      </span>
    );
  }

  return (
    <Image
      src={provider.logoUrl}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-[22%] object-cover"
      unoptimized
    />
  );
};

const YoursBadge = () => (
  <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-sm font-semibold leading-5 text-white">
    Tuya
  </span>
);

type OfferContext = {
  link: string | null;
  titleName: string | null;
  deep?: { ids: WatchIds | null; kind: TitleKind };
};

const offerLabels = (offer: WatchOffer, context: OfferContext) => {
  const { provider, mode, mine } = offer;
  const name = providerDisplayName(provider);
  const href = providerWatchHref(provider, context.titleName, context.link, context.deep);
  const platform = isAddOnChannel(provider) ? null : matchPlatform(provider);
  const opensTitle = Boolean(context.deep && platform && platformTitleUrl(platform, context.deep.ids, context.deep.kind));
  const ownLink = Boolean(context.titleName?.trim()) && providerHasOwnLink(provider);
  const title = context.titleName?.trim() ?? "";
  const where = opensTitle ? `Ver ${title} en ${name}` : ownLink ? `Buscar ${title} en ${name}` : name;
  const type = offerTypeLabel(mode);
  const ariaLabel = `${where}, ${type.toLowerCase()}${mine ? " (tu plataforma)" : ""}`;
  return { name, href, type, ariaLabel };
};

const MainOffer = ({ offer, context }: { offer: WatchOffer; context: OfferContext }) => {
  const { name, href, type, ariaLabel } = offerLabels(offer, context);
  const inner = (
    <>
      <ProviderLogo provider={offer.provider} size={52} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-base font-semibold text-white">{name}</span>
          {offer.mine ? <YoursBadge /> : null}
        </span>
        <span className="truncate text-sm text-white/70">{type}</span>
      </span>
      {href ? (
        <span className="vidrio vidrio-fuerte inline-flex h-9 shrink-0 items-center px-4 text-sm font-semibold">
          {offer.mine ? "Ver" : "Abrir"}
        </span>
      ) : null}
    </>
  );
  const className = "ficha-panel flex w-full items-center gap-3 text-left";

  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      className={cn(className, GLASS_FOCUS, GLASS_PRESS)}
    >
      {inner}
    </a>
  ) : (
    <div className={className} aria-label={ariaLabel}>
      {inner}
    </div>
  );
};

const OtherOffer = ({ offer, context }: { offer: WatchOffer; context: OfferContext }) => {
  const { name, href, type, ariaLabel } = offerLabels(offer, context);
  const inner = (
    <>
      <ProviderLogo provider={offer.provider} size={32} />
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="text-sm font-medium leading-tight text-white [overflow-wrap:anywhere]">{name}</span>
          {offer.mine ? <YoursBadge /> : null}
        </span>
        <span className="truncate text-sm text-white/75">{type}</span>
      </span>
    </>
  );
  const className = "ficha-panel flex w-56 shrink-0 items-center gap-2.5 sm:w-auto sm:max-w-64";

  return (
    <li className="shrink-0">
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={ariaLabel}
          className={cn(className, GLASS_FOCUS, GLASS_PRESS)}
        >
          {inner}
        </a>
      ) : (
        <div className={className} aria-label={ariaLabel}>
          {inner}
        </div>
      )}
    </li>
  );
};

type WatchProvidersMxProps = {
  data: WatchProvidersMxData | null;
  /** The title each chip searches inside its service (FIL-I59). */
  titleName?: string | null;
  userPlatforms?: Platform[];
  tmdbConfigured?: boolean;
  stale?: boolean;
  /** FIL-I66: each service's own id for the title (chips open the title itself). */
  deep?: { ids: WatchIds | null; kind: TitleKind };
};

const linkClass = cn("relative text-sm font-medium text-white underline-offset-2 hover:underline", GLASS_FOCUS);

export const WatchProvidersMx = ({
  data,
  titleName = null,
  userPlatforms = [],
  tmdbConfigured = true,
  stale = false,
  deep,
}: WatchProvidersMxProps) => {
  const plan = planWatchOffers(data, userPlatforms);
  const hasData = plan.main !== null;
  const hasFlatrate = Boolean(data && data.flatrate.length > 0);
  const noneOfMine =
    userPlatforms.length > 0 &&
    hasFlatrate &&
    !data!.flatrate.some((provider) => isUserStreamingProvider(provider, userPlatforms));
  const context: OfferContext = { link: data?.link ?? null, titleName, deep };

  return (
    <section className="space-y-3" aria-labelledby="watch-providers-heading">
      <div className="flex items-end justify-between gap-3">
        <h2 id="watch-providers-heading" className={sectionTitleClass}>
          Disponible en México
        </h2>
        {data?.link ? (
          <a href={data.link} target="_blank" rel="noopener noreferrer" className={cn("relative text-sm font-medium text-white underline decoration-white/40 underline-offset-4", GLASS_FOCUS)}>
            Ver todas
            <HitArea />
          </a>
        ) : null}
      </div>

      {userPlatforms.length === 0 ? (
        <p className="text-sm text-white/70">
          <Link href="/perfil" className={cn("font-medium text-white underline underline-offset-2", GLASS_FOCUS)}>
            Elige tus plataformas
          </Link>{" "}
          para marcar cuáles son tuyas.
        </p>
      ) : null}

      {!tmdbConfigured && !hasData ? (
        <p className="ficha-panel text-sm text-white/70">
          No se puede consultar disponibilidad ahora. Tu ficha y tu diario siguen disponibles.
        </p>
      ) : !hasData ? (
        <div className="ficha-panel space-y-2">
          <p className="text-sm text-white/80">Nadie la ofrece en streaming en México por ahora.</p>
          {data?.link ? (
            <a href={data.link} target="_blank" rel="noopener noreferrer" className={linkClass}>
              Buscar en JustWatch
              <HitArea />
            </a>
          ) : (
            <p className="text-sm text-white/75">
              {stale
                ? "Los datos de plataformas se actualizarán cuando estén disponibles."
                : "Si aparece en un servicio, se mostrará aquí."}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {plan.main!.mode !== "included" ? (
            <p className="text-sm text-white/70">No está incluida con suscripción. Sí se puede rentar o comprar.</p>
          ) : null}
          {noneOfMine ? (
            <p className="text-sm text-white/70">Está en streaming, pero no en las plataformas que tienes.</p>
          ) : null}
          <MainOffer offer={plan.main!} context={context} />
          {plan.others.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-white/75">Otras formas de verla</p>
              <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
                {plan.others.map((offer) => (
                  <OtherOffer key={offer.provider.providerId} offer={offer} context={context} />
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}

      <p className="text-sm text-white/70">
        Datos de{" "}
        <a
          href="https://www.justwatch.com/mx"
          target="_blank"
          rel="noopener noreferrer"
          className={cn("relative underline-offset-2 hover:text-white/80 hover:underline", GLASS_FOCUS)}
        >
          JustWatch
          <HitArea />
        </a>
      </p>
    </section>
  );
};
