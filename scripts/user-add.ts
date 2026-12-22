// Uso: npm run user:add   (pergunta nome, usuário e senha; se o usuário já existir, troca nome e senha)
import { eq } from "drizzle-orm";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { hashPassword } from "../src/auth/password";
import { dbPath, openDb } from "../src/db";
import { sessions, users } from "../src/db/schema";

// O readline limpa a linha ao redesenhar; por isso ele escreve em uma saída descartada,
// e a pergunta vai direto para o terminal. Assim ela fica visível e a senha não aparece.
function ask(question: string): Promise<string> {
  process.stdout.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const rl = createInterface({ input: process.stdin, output: silent, terminal: true });
  return new Promise((resolve) => {
    rl.question("", (answer) => { rl.close(); process.stdout.write("\n"); resolve(answer); });
  });
}

// argumentos são opcionais (usados em automações); sem eles, o script pergunta
function askVisible(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => { rl.close(); resolve(answer.trim()); });
  });
}

let [login, name] = process.argv.slice(2);
name ||= await askVisible("Nome (como aparece no app): ");
login ||= await askVisible("Usuário (para entrar): ");
login = login.trim().toLowerCase();
if (!name || !login) { console.error("Nome e usuário são obrigatórios. Nada foi alterado."); process.exit(1); }
if (/\s/.test(login) || login.length > 40) { console.error("O usuário não pode ter espaços nem passar de 40 caracteres."); process.exit(1); }
let password = process.env.PASSWORD;
if (!password) {
  password = await ask("Senha nova (mínimo 8 caracteres, não aparece na tela): ");
  if (password.length < 8) { console.error("A senha precisa ter pelo menos 8 caracteres. Nada foi alterado."); process.exit(1); }
  if (password !== (await ask("Repita a senha: "))) { console.error("As senhas não conferem."); process.exit(1); }
}
if (password.length < 8) { console.error("A senha precisa ter pelo menos 8 caracteres."); process.exit(1); }

const db = openDb(dbPath());
const username = login;
const passwordHash = await hashPassword(password);
const existing = db.select().from(users).where(eq(users.username, username)).get();
if (existing) {
  db.update(users).set({ name, passwordHash }).where(eq(users.id, existing.id)).run();
  db.delete(sessions).where(eq(sessions.userId, existing.id)).run();
  console.log(`Usuário "${username}" já existia: nome e senha atualizados.`);
} else {
  db.insert(users).values({ username, name, passwordHash }).run();
  console.log(`Usuário "${username}" criado.`);
}
