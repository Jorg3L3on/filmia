import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // FIL-123: one person's save must not expire the TMDB / OMDb data every page shares.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "next/cache",
              importNames: ["revalidatePath", "refresh"],
              message:
                "revalidatePath expires shared TMDB data for everyone and refresh keeps prefetched pages. After a save, call refreshAfterSave from @/lib/refresh-after-save.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/generated/**",
    // Sibling worktrees (other sessions) carry their own node_modules and lint themselves.
    ".claude/**",
  ]),
]);

export default eslintConfig;
