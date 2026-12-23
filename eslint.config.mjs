import { defineConfig, globalIgnores } from "eslint/config";
import checkFile from "eslint-plugin-check-file";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // formatação: espaços, indentação de 2
    rules: {
      "no-tabs": "error",
      indent: ["error", 2],
      // no máximo 4 parâmetros; mais que isso vira um objeto
      "max-params": ["error", 4],
    },
  },
  {
    // nomes de arquivo em snake_case; ficam de fora os arquivos que a ferramenta exige (Next, Drizzle, Vitest)
    files: ["**/*.{ts,tsx}"],
    ignores: [
      "src/app/**/{page,layout,loading,error,not-found,template,default,route,global-error}.{ts,tsx}",
      "*.config.ts",
    ],
    plugins: { "check-file": checkFile },
    rules: {
      "check-file/filename-naming-convention": ["error", { "**/*.{ts,tsx}": "SNAKE_CASE" }, { ignoreMiddleExtensions: true }],
    },
  },
  globalIgnores([
    ".next/**",
    "node_modules/**",
    "next-env.d.ts",
    "drizzle/**",
    ".claude/**",
  ]),
]);

export default eslintConfig;
