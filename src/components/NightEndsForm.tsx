"use client";

import { useId, useState } from "react";
import { Button } from "@/components/Button";
import { BedtimeDial, nightEndsStatusCopy, useNightEndsSave } from "@/components/onboarding/BedtimeDial";
import { MoonIcon, ProfileGroup, ProfileRow, ProfileSection, WeekendMoonIcon } from "@/components/profile/ProfileRows";
import { Sheet, SheetHandle, useOpenGeneration } from "@/components/Sheet";
import type { BedtimeTarget } from "@/lib/onboarding/bedtime";
import type { NightEnds } from "@/lib/tonight";

type NightEndsFormProps = {
  value: NightEnds;
};

/**
 * Perfil «Hora de dormir»: the clock Hoy uses to say «acaba 23:19» or «se pasa 14 min».
 * Each row opens the Bienvenida's moon + hour drum in a sheet; changes save as you scroll.
 */
export const NightEndsForm = ({ value }: NightEndsFormProps) => {
  const [nightEnds, setNightEnds] = useState(value);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [target, setTarget] = useState<BedtimeTarget>("weekday");
  const generation = useOpenGeneration(sheetOpen);
  const { status, persist } = useNightEndsSave(value, setNightEnds);

  const titleId = useId();

  const open = (next: BedtimeTarget) => {
    setTarget(next);
    setSheetOpen(true);
  };

  return (
    <ProfileSection id="hora-de-dormir" title="Hora de dormir">
      <ProfileGroup>
        <ProfileRow
          icon={<MoonIcon />}
          label="Entre semana"
          value={<span className="font-serif text-xl text-paper tabular-nums">{nightEnds.weekday}</span>}
          onClick={() => open("weekday")}
          ariaLabel={`Entre semana: terminas de ver a las ${nightEnds.weekday}. Cambiar`}
        />
        <ProfileRow
          icon={<WeekendMoonIcon />}
          iconClassName="bg-white/[0.12] text-white"
          label="Viernes y sábado"
          value={<span className="font-serif text-xl text-paper tabular-nums">{nightEnds.weekend}</span>}
          onClick={() => open("weekend")}
          ariaLabel={`Viernes y sábado: terminas de ver a las ${nightEnds.weekend}. Cambiar`}
        />
      </ProfileGroup>
      {/* One line (FIL-I25-2); the «madrugadas» rule lives in the sheet, where the hour is picked. */}
      <p className="text-[13px] text-mist">Así Hoy sabe si una película termina a tiempo.</p>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} labelledBy={titleId} align="bottom">
        <div className="flex flex-col px-5 pt-3">
          <SheetHandle className="self-center" />
          <h2 id={titleId} className="pb-4 font-serif text-2xl text-paper">
            Hora de dormir
          </h2>
          {/* Remount per open so the dial starts on the row that was tapped; the drum scrolls, so no drag-dismiss on it. */}
          <div data-no-sheet-drag>
            <BedtimeDial
              key={generation}
              value={nightEnds}
              initialTarget={target}
              onChange={(next) => {
                setNightEnds(next);
                persist(next);
              }}
            />
          </div>
          <p className="min-h-5 pt-3 text-center text-xs text-mist" aria-live="polite">
            {nightEndsStatusCopy(status)}
          </p>
          <Button size="lg" className="mt-3 w-full press-scale" onClick={() => setSheetOpen(false)}>
            Listo
          </Button>
        </div>
      </Sheet>
    </ProfileSection>
  );
};
