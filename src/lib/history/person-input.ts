const NAME_MAX = 200;

/** Checks on what a client sends about a person it opened (its input is untrusted). */
export const validId = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;
export const cleanName = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, NAME_MAX) : "");
export const cleanPath = (value: unknown) => (typeof value === "string" && /^\/[\w.-]+$/.test(value) ? value : null);
