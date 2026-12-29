import { createInterface } from "node:readline/promises";
import { email, password } from "./controllers/schemas";
import { clearDemo, loadDemo } from "./demo/load";
import { hashPassword } from "./lib/password";
import { prisma } from "./lib/prisma";

const [command, ...args] = process.argv.slice(2);
const flag = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };

async function createUser() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const mail = email.parse(flag("email") ?? (await rl.question("Email: ")));
  const name = (flag("name") ?? (await rl.question("Name: "))).trim() || mail;
  // Read from the environment or a prompt, so the password never lands in shell history.
  const pw = password.parse(process.env.NEW_USER_PASSWORD ?? (await rl.question("Password (12 characters or more, shown as you type): ")));
  rl.close();
  const role = flag("role") === "member" ? "MEMBER" : "ADMIN";
  await prisma.user.create({ data: { email: mail, name, role, passwordHash: await hashPassword(pw) } });
  console.log(`Created ${role.toLowerCase()} ${mail}`);
}

try {
  if (command === "user:create") await createUser();
  else if (command === "demo:load") { await loadDemo(); console.log("Demo workspace loaded."); }
  else if (command === "demo:clear") { await clearDemo(); console.log("Demo workspace removed."); }
  else { console.error("Commands: user:create, demo:load, demo:clear"); process.exitCode = 1; }
} catch (e) {
  console.error((e as { code?: string }).code === "P2002" ? "That email address is already in use." : e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally { await prisma.$disconnect(); }
