/** Today's date in Mexico City (YYYY-MM-DD): the day «Para ti hoy» and «Tus pedidos» count by. Pure. */
export const mexicoDay = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
