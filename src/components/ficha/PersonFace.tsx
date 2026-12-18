import Image from "next/image";
import { cn } from "@/lib/cn";
import { personInitials } from "@/lib/tmdb-people";

/** w342 keeps a 100 px face sharp on a 3x screen (w185 blurred, FIL-I79-1). */
const profileUrl = (path: string) => `https://image.tmdb.org/t/p/w342${path}`;

/** One round face: the TMDB photo, or the initials in a circle of the same size (FIL-I79-1). */
export const PersonFaceCircle = ({
  name,
  profilePath,
  className,
  sizes,
  initialsClassName,
}: {
  name: string;
  profilePath: string | null;
  className: string;
  sizes: string;
  initialsClassName: string;
}) => (
  <span className={cn("person-face-circle relative block shrink-0 overflow-hidden rounded-full", className)}>
    {profilePath ? (
      <Image src={profileUrl(profilePath)} alt="" fill sizes={sizes} unoptimized className="person-photo object-cover" />
    ) : (
      <span
        aria-hidden
        className={cn(
          "person-initials flex size-full items-center justify-center font-semibold tracking-wide text-paper",
          initialsClassName,
        )}
      >
        {personInitials(name)}
      </span>
    )}
  </span>
);
