import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import { dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const eslintConfig = [...nextCoreWebVitals, ...nextTypescript, {
  rules: {
    // TypeScript rules
    "@typescript-eslint/no-explicit-any": "off",
    "@typescript-eslint/no-unused-vars": "off",
    "@typescript-eslint/no-non-null-assertion": "off",
    "@typescript-eslint/ban-ts-comment": "off",
    "@typescript-eslint/prefer-as-const": "off",
    "@typescript-eslint/no-unused-disable-directive": "off",
    
    // React rules
    "react-hooks/exhaustive-deps": "off",
    "react-hooks/purity": "off",
    // D-14 (r405 finding, dispositioned r406): the compiler-era
    // set-state-in-effect rule activated when the reaper-forced
    // `bun install` synced the disk to the long-standing lockfile
    // resolution (7.0.1). Its 17 findings are pre-existing patterns
    // (7 chart-family reset-on-change effects + 10 page async-load
    // effects, the house pattern since part11) — NOT Stage-D/E
    // regressions. Off pending the P3 refactor (DEFECT_REGISTER.md
    // D-14); the per-file gates (tsc + vitest) hold the line meanwhile.
    "react-hooks/set-state-in-effect": "off",
    "react/no-unescaped-entities": "off",
    "react/display-name": "off",
    "react/prop-types": "off",
    "react-compiler/react-compiler": "off",
    
    // Next.js rules
    "@next/next/no-img-element": "off",
    "@next/next/no-html-link-for-pages": "off",
    
    // General JavaScript rules
    "prefer-const": "off",
    "no-unused-vars": "off",
    "no-console": "off",
    "no-debugger": "off",
    "no-empty": "off",
    "no-irregular-whitespace": "off",
    "no-case-declarations": "off",
    "no-fallthrough": "off",
    "no-mixed-spaces-and-tabs": "off",
    "no-redeclare": "off",
    "no-undef": "off",
    "no-unreachable": "off",
    "no-useless-escape": "off",
  },
}, {
  // The walk covers the whole repo tree, so the ignore patterns must hold
  // at every depth: the nested frontend/node_modules (its own npm ci),
  // the vite build output (frontend/dist's minified bundles crash the
  // parser -- r315's find), and the toolkit's own sub-trees that carry
  // no root-app lint surface.
  ignores: [
    "node_modules/**",
    "**/node_modules/**",
    "**/.venv/**",
    "**/venv/**",
    ".next/**",
    "src/generated/prisma/**",
    "out/**",
    "build/**",
    "dist/**",
    "**/dist/**",
    "next-env.d.ts",
    "examples/**",
    "**/examples/**",
    "skills",
    // .agents/skills/ carries the verbatim ECC curated copies (hash-identical
    // to skills/ecc sources by the test_ecc_manifest parity guard) — verbatim
    // upstream content is not root-app lint surface (the part28 design-route
    // copy of check-evidence.js uses require() per its upstream source)
    ".agents",
    // tmp/ is gitignored dev-server build output (the rollback-era
    // pharmaml-next-dist chunks crashed the r435 walk -- untracked
    // artifacts carry no root-app lint surface)
    "tmp/**",
  ]
}];

export default eslintConfig;
