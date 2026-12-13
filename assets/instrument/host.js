/*
 * sigillarium.verifrax.net: what this host does.
 *
 * It answers one question: is this in the archive? It holds references: one file of one Verifrax
 * repository at one commit, with its fingerprint. Given a file, it hashes the file on the visitor's
 * device and says whether that fingerprint is referenced. Given a name, it opens the reference.
 * It is an archive of references. It certifies nothing, verifies no proof and holds no copies.
 */
import { start } from "../system/system.js";

const R = "assets/instrument/records/";
const HEX64 = /^[0-9a-f]{64}$/;

start({
  name: "sigillarium.verifrax.net",
  role: "archive",
  async instrument({ ui, Proof, controls }) {
    const { h } = ui;
    const index = (await ui.readJson(`${R}references.json`)).json;
    const references = index.references || [];
    const permalink = (ref) => `https://github.com/${ref.repository}/blob/${ref.commit}/${ref.path}`;
    const view = (ref, held) => ({
      verdict: held
        ? { kicker: held, word: "IN THE ARCHIVE", tone: "proven", line: `The file you hold has the fingerprint the archive references as ${ref.id}.` }
        : { kicker: `Archived reference · ${index.status}`, word: ref.kind.toUpperCase(), tone: "self", line: `One file of ${ref.repository}, as it stood at one commit.` },
      facts: [["Reference", h("span", { class: "mono" }, ref.id)], ["Repository", ref.repository], ["Path", h("span", { class: "mono" }, ref.path)],
        ["Commit", h("a", { href: `https://github.com/${ref.repository}/commit/${ref.commit}`, class: "mono", rel: "noopener" }, ref.commit.slice(0, 12))],
        ["Fingerprint", h("span", { class: "mono", id: "fact-sha256" }, ref.sha256)], ["Size", ui.fmtBytes(ref.bytes)]],
      related: ref.page ? [{ label: "Where it is used", href: ref.page }] : [],
      source: permalink(ref),
      report: { found: true, held: Boolean(held), sha256: ref.sha256, repository: ref.repository, commit: ref.commit, path: ref.path }
    });
    const entries = references.map((ref) => ({
      id: ref.id, kind: ref.kind, title: ref.id, summary: `${ref.kind} · ${ref.repository.split("/")[1]} · ${ref.sha256.slice(0, 12)}…`, search: `${ref.path} ${ref.sha256} ${ref.repository}`,
      view: () => view(ref, "")
    }));

    function lookup(sha256, origin) {
      ui.showError("");
      const ref = references.find((x) => x.sha256 === sha256);
      if (ref) {
        const seen = view(ref, origin);
        ui.setResult([ui.verdict(seen.verdict), ui.facts(seen.facts),
          h("div", { class: "actions" }, ...seen.related.map((r) => ui.link(r.label, r.href, { small: true })), ui.link("Source", seen.source, { small: true, id: "record-source" }))],
          { id: ref.id, kind: ref.kind, ...seen.report });
      } else {
        ui.setResult([
          ui.verdict({ kicker: origin, word: "NOT IN THE ARCHIVE", tone: "none", line: `No archived reference has this fingerprint. The archive holds ${references.length} references.` }),
          ui.facts([["Fingerprint", h("span", { class: "mono", id: "fact-sha256" }, sha256)]]),
          ui.note("Absence here says only that this archive does not reference the file. It says nothing else about the file.")
        ], { found: false, held: true, sha256 });
      }
    }
    async function fromFile(file) {
      ui.showError("");
      try {
        const sha256 = await Proof.sha256File(file, (fraction) => ui.progress(fraction));
        ui.progress(null);
        lookup(sha256, `${file.name}, ${ui.fmtBytes(file.size)}, hashed on this device`);
      } catch (error) {
        ui.progress(null);
        ui.showError(ui.explain(error));
      }
    }

    controls.append(ui.row(...ui.fileButton("Choose a file", fromFile, { primary: true, id: "file-lookup" })));
    const catalog = ui.catalog({ controls, entries, label: "Search the archived references", placeholder: "Search by name, or paste a fingerprint" });
    document.getElementById("lookup").addEventListener("keydown", (event) => {
      const value = event.currentTarget.value.trim().toLowerCase();
      if (event.key === "Enter" && HEX64.test(value) && !catalog.find(value)) lookup(value, "Fingerprint typed in");
    });
    ui.onDrop((files) => fromFile(files[0]));
    controls.append(ui.note(String(references.length), " references, each to one file at one commit. Status: ", index.status, "."));
  }
});
