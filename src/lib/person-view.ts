/** Dates as the person view and Buscar's rows write them. */
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «25 nov», or «25 mar 2027» when it is not this year. */
export const releaseDateLabel = (date: string, today: string) => {
  const [year, month, day] = date.split("-").map(Number);
  const label = `${day} ${MONTHS[(month ?? 1) - 1]}`;
  return String(year) === today.slice(0, 4) ? label : `${label} ${year}`;
};
