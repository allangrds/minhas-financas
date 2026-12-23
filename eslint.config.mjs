import comments from "@eslint-community/eslint-plugin-eslint-comments";
import vitest from "@vitest/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import checkFile from "eslint-plugin-check-file";
import drizzle from "eslint-plugin-drizzle";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import tseslint from "typescript-eslint";

// o jsx-a11y vem junto com a config do Next; pego de lá para não instalar uma segunda cópia
const a11y = nextVitals.find((c) => c.plugins?.["jsx-a11y"]).plugins["jsx-a11y"];
// objetos que falam com o banco (inclui `getDb()`); evita confundir com `Map.delete`
const drizzleOptions = { drizzleObjectName: ["db", "tx", "getDb"] };

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
    plugins: { "@eslint-community/eslint-comments": comments },
    rules: {
      // formatação: espaços, indentação de 2
      "no-tabs": "error",
      indent: ["error", 2],
      // no máximo 4 parâmetros; mais que isso vira um objeto
      "max-params": ["error", 4],
      // erros comuns
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-param-reassign": "error",
      "import/no-cycle": "error",
      // todo eslint-disable diz o motivo (depois de `--`)
      "@eslint-community/eslint-comments/require-description": "error",
    },
  },
  {
    // scripts de terminal conversam com a pessoa pelo console
    files: ["scripts/**"],
    rules: { "no-console": "off" },
  },
  {
    // acessibilidade: teclado e leitor de tela
    files: ["**/*.tsx"],
    rules: {
      ...a11y.flatConfigs.strict.rules,
      // área com rolagem precisa receber foco para rolar pelo teclado
      "jsx-a11y/no-noninteractive-tabindex": ["error", { roles: ["tabpanel", "region"], tags: [] }],
    },
  },
  // regras que usam os tipos do TypeScript (promessa esquecida, condição impossível, `!` arriscado)
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: { allowDefaultProject: ["*.config.ts"] }, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      // número em texto é seguro; `onClick={() => abrir()}` é o jeito normal de escrever
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
    },
  },
  {
    // nunca apagar nem alterar uma tabela inteira
    files: ["**/*.{ts,tsx}"],
    plugins: { drizzle },
    rules: {
      "drizzle/enforce-delete-with-where": ["error", drizzleOptions],
      "drizzle/enforce-update-with-where": ["error", drizzleOptions],
    },
  },
  {
    // o CI não pode ficar verde com teste pulado, isolado ou sem verificação
    files: ["**/*.test.ts"],
    plugins: { vitest },
    rules: {
      "vitest/no-focused-tests": "error",
      "vitest/no-disabled-tests": "error",
      "vitest/expect-expect": "error",
      "vitest/no-identical-title": "error",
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
