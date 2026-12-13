/* sigillarium.verifrax.net: what only this host can check about itself. */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function check({ page, ok, at, root }) {
  const index = JSON.parse(await readFile(join(root, "archive/references.json"), "utf8"));
  ok(`${at}: the archive index is in its stated form and every reference is distinct`, index.schema === "verifrax.archive-references.v1" && index.references.length >= 10
    && new Set(index.references.map((r) => r.id)).size === index.references.length && index.references.every((r) => /^[0-9a-f]{40}$/.test(r.commit) && /^[0-9a-f]{64}$/.test(r.sha256)));
  /* A file of this repository that the archive references: the test record. It is found by its content alone. */
  const own = index.references.find((r) => r.repository === "Verifrax/SIGILLARIUM");
  const bytes = await readFile(join(root, own.path));
  ok(`${at}: the reference to this repository's own file has that file's fingerprint`, createHash("sha256").update(bytes).digest("hex") === own.sha256 && bytes.length === own.bytes);
  await page.setInputFiles("#file-lookup", { name: "renamed-by-the-holder.json", mimeType: "application/json", buffer: bytes });
  await page.waitForFunction(() => window.verifrax.result() !== null, null, { timeout: 20000 });
  let seen = await page.evaluate(() => ({ report: window.verifrax.result(), word: document.querySelector("#result .verdict-word").textContent }));
  ok(`${at}: a referenced file is found by its fingerprint, whatever it is called`, seen.word === "IN THE ARCHIVE" && seen.report.found && seen.report.id === own.id && seen.report.sha256 === own.sha256, JSON.stringify(seen.report));
  await page.setInputFiles("#file-lookup", { name: "other.txt", mimeType: "text/plain", buffer: Buffer.from("a file nobody archived") });
  await page.waitForFunction(() => { const r = window.verifrax.result(); return r && r.found === false; }, null, { timeout: 20000 });
  seen = await page.evaluate(() => ({ report: window.verifrax.result(), word: document.querySelector("#result .verdict-word").textContent, tone: document.querySelector("#result .verdict").dataset.tone }));
  ok(`${at}: a file the archive does not reference is said to be absent, and nothing more is claimed about it`, seen.word === "NOT IN THE ARCHIVE" && seen.tone === "none" && seen.report.sha256 === createHash("sha256").update("a file nobody archived").digest("hex"));
  const seal = index.references.find((r) => r.id === "seal_9c1568bb9ef7423283ca56ecdb7dc278");
  await page.fill("#lookup", seal.sha256);
  await page.press("#lookup", "Enter");
  await page.waitForFunction((want) => { const r = window.verifrax.result(); return r && r.id === want; }, seal.id, { timeout: 20000 });
  seen = await page.evaluate(() => ({ report: window.verifrax.result(), links: [...document.querySelectorAll("#result .actions a")].map((a) => a.href) }));
  ok(`${at}: a typed fingerprint opens its reference, with the commit it was taken at and where it is used`, seen.report.commit === seal.commit && seen.links.includes(seal.page) && seen.links.includes(`https://github.com/${seal.repository}/blob/${seal.commit}/${seal.path}`), JSON.stringify(seen.links));
  /* On GitHub's runners the references are checked against the repositories themselves. */
  if (process.env.GITHUB_ACTIONS === "true" && at === "wide") {
    const wrong = [];
    for (const ref of index.references) {
      try {
        const response = await fetch(`https://raw.githubusercontent.com/${ref.repository}/${ref.commit}/${ref.path}`);
        const data = Buffer.from(await response.arrayBuffer());
        if (!response.ok || createHash("sha256").update(data).digest("hex") !== ref.sha256) wrong.push(ref.id);
      } catch { wrong.push(ref.id); }
    }
    ok("every reference names a file that exists at that commit with that fingerprint", wrong.length === 0, wrong.join(", "));
  }
}
