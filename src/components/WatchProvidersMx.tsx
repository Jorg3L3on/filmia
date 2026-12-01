import Image from "next/image";
import { HitArea } from "@/components/HitArea";
import { Button } from "@/components/Button";
import type { Platform } from "@/db";
import { cn } from "@/lib/cn";
import { isUserStreamingProvider, providerDisplayName } from "@/lib/streaming-platforms";
import { platformTitleUrl, providerHasOwnLink, providerWatchHref, type WatchIds } from "@/lib/provider-links";
import type { TitleKind } from "@/db/enums";
import { isAddOnChannel, matchWatchProviderPlatform as matchPlatform } from "@/lib/streaming-platforms";
import { focusRing } from "@/lib/ui";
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
        <span className="rounded-sm border border-chrome/80 bg-surface px-1.5 py-0.5 text-[10px] text-fog">
          +{overflow}
        </span>
      ) : null}
    </div>
  );
};

type ProviderSectionProps = {
  label: string;
  providers: WatchProviderOffer[];
  link?: string | null;
  titleName?: string | null;
  userPlatforms: Platform[];
  /** FIL-I66: each service's own id for the title, so the chip opens the title itself. */
  deep?: { ids: WatchIds | null; kind: TitleKind };
};

/** TMDB lists «Prime Video» and «Prime Video with Ads» apart; one chip per name we show (FIL-I59). */
const uniqueByDisplayName = (providers: WatchProviderOffer[]) => {
  const seen = new Set<string>();
  return providers.filter((provider) => {
    const name = providerDisplayName(provider).toLowerCase();
    if (seen.has(name)) {
      return false;
    }
    seen.add(name);
    return true;
  });
};

const sortProvidersForUser = (
  providers: WatchProviderOffer[],
  userPlatforms: Platform[],
) =>
  [...providers].sort((left, right) => {
    const leftMine = isUserStreamingProvider(left, userPlatforms) ? 0 : 1;
    const rightMine = isUserStreamingProvider(right, userPlatforms) ? 0 : 1;
    return leftMine - rightMine;
  });

const ProviderSection = ({
  label,
  providers,
  link,
  titleName,
  userPlatforms,
  deep,
}: ProviderSectionProps) => {
  if (providers.length === 0) {
    return null;
  }

  const ordered = uniqueByDisplayName(sortProvidersForUser(providers, userPlatforms));

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-fog">
        {label}
      </p>
      <ul className="flex flex-wrap gap-2">
        {ordered.map((provider) => {
          const isMine = isUserStreamingProvider(provider, userPlatforms);
          const chipClass = cn(
            "inline-flex items-center gap-2 rounded-sm border px-2.5 py-1.5 text-sm transition",
            isMine
              ? "border-accent bg-accent/10 text-paper"
              : "border-chrome bg-surface text-paper hover:border-accent/40 hover:text-paper",
          );
          const name = providerDisplayName(provider);
          // FIL-I59: the chip opens the service (its app on a phone) searching this title.
          const href = providerWatchHref(provider, titleName, link ?? null, deep);
          const platform = isAddOnChannel(provider) ? null : matchPlatform(provider);
          const opensTitle = Boolean(deep && platform && platformTitleUrl(platform, deep.ids, deep.kind));
          const ownLink = Boolean(titleName?.trim()) && providerHasOwnLink(provider);
          const where = opensTitle ? `Ver ${titleName?.trim() ?? ""} en ${name}` : ownLink ? `Buscar ${titleName!.trim()} en ${name}` : name;
          const ariaLabel = isMine
            ? `${where}, ${label.toLowerCase()} (tu plataforma)`
            : `${where}, ${label.toLowerCase()}`;

          return (
            <li key={`${label}-${provider.providerId}`}>
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(chipClass, focusRing)}
                  aria-label={ariaLabel}
                >
                  <ProviderLogo provider={provider} />
                  <span>{providerDisplayName(provider)}</span>
                  {isMine ? <YoursBadge /> : null}
                </a>
              ) : (
                <span className={chipClass} aria-label={ariaLabel}>
                  <ProviderLogo provider={provider} />
                  <span>{providerDisplayName(provider)}</span>
                  {isMine ? <YoursBadge /> : null}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const YoursBadge = () => (
  <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink">
    Tuya
  </span>
);

const ProviderLogo = ({ provider }: { provider: WatchProviderOffer }) => {
  if (!provider.logoUrl) {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-chrome text-[10px] font-bold uppercase text-paper">
        {provider.name.slice(0, 2)}
      </span>
    );
  }

  return (
    <Image
      src={provider.logoUrl}
      alt=""
      width={28}
      height={28}
      className="rounded-sm object-cover"
      unoptimized
    />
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

export const WatchProvidersMx = ({
  data,
  titleName = null,
  userPlatforms = [],
  tmdbConfigured = true,
  stale = false,
  deep,
}: WatchProvidersMxProps) => {
  const hasFlatrate = Boolean(data && data.flatrate.length > 0);
  const hasRentOrBuy = Boolean(
    data && (data.rent.length > 0 || data.buy.length > 0),
  );
  const hasData = hasFlatrate || hasRentOrBuy;
  const noneOfMine =
    userPlatforms.length > 0 &&
    hasFlatrate &&
    !data!.flatrate.some((provider) =>
      isUserStreamingProvider(provider, userPlatforms),
    );

  return (
    <section
      className="space-y-3 rounded-md border border-line bg-well/60 p-4"
      aria-labelledby="watch-providers-heading"
    >
      <div className="flex items-end justify-between gap-3">
        <div className="space-y-1">
          <h2
            id="watch-providers-heading"
            className="text-sm font-semibold uppercase tracking-[0.18em] text-accent"
          >
            Disponible en MX
          </h2>
          <p className="text-xs text-mist">Streaming en México</p>
        </div>
        {data?.link ? (
          <a
            href={data.link}
            target="_blank"
            rel="noopener noreferrer"
            className={cn("text-xs font-medium text-accent hover:text-accent-hover", focusRing)}
          >
            Ver todas
          </a>
        ) : null}
      </div>

      {userPlatforms.length === 0 ? (
        <p className="text-sm text-fog">
          <Button href="/perfil" variant="ghost" size="sm" className="align-baseline px-0">
            Elige tus plataformas
          </Button>{" "}
          para marcar cuáles son tuyas.
        </p>
      ) : null}

      {!tmdbConfigured && !hasData ? (
        <p className="text-sm text-fog">
          No se puede consultar disponibilidad ahora. Tu ficha y tu diario siguen
          disponibles.
        </p>
      ) : !hasData ? (
        <div className="space-y-2">
          <p className="text-sm text-fog">
            Nadie la ofrece en streaming en México por ahora.
          </p>
          {data?.link ? (
            <a
              href={data.link}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("relative text-sm font-medium text-accent hover:underline", focusRing)}
            >
              Buscar en JustWatch
              <HitArea />
            </a>
          ) : (
            <p className="text-xs text-mist">
              {stale
                ? "Los datos de plataformas se actualizarán cuando estén disponibles."
                : "Si aparece en un servicio, se mostrará aquí."}
            </p>
          )}
        </div>
      ) : data ? (
        <div className="space-y-4">
          {!hasFlatrate && hasRentOrBuy ? (
            <p className="text-sm text-fog">
              No está incluida con suscripción. Sí se puede rentar o comprar.
            </p>
          ) : null}
          {noneOfMine ? (
            <p className="text-sm text-fog">
              Está en streaming, pero no en las plataformas que tienes.
            </p>
          ) : null}
          <ProviderSection
            label="Incluido"
            providers={data.flatrate}
            link={data.link}
            titleName={titleName}
            userPlatforms={userPlatforms}
            deep={deep}
          />
          <ProviderSection
            label="Rentar"
            providers={data.rent}
            link={data.link}
            titleName={titleName}
            userPlatforms={userPlatforms}
            deep={deep}
          />
          <ProviderSection
            label="Comprar"
            providers={data.buy}
            link={data.link}
            titleName={titleName}
            userPlatforms={userPlatforms}
            deep={deep}
          />
        </div>
      ) : null}

      <p className="text-[10px] text-faint">
        Datos de{" "}
        <a
          href="https://www.justwatch.com/mx"
          target="_blank"
          rel="noopener noreferrer"
          className="relative underline-offset-2 hover:text-fog hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          JustWatch
          <HitArea />
        </a>
      </p>
    </section>
  );
};
