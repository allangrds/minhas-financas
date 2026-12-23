import type { UserConfig } from "@commitlint/types";

// Conventional Commits: tipo(escopo opcional): descrição
const config: UserConfig = { extends: ["@commitlint/config-conventional"] };

export default config;
