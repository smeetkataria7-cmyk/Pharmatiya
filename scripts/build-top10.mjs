/**
 * Builds the quarterly top 10 pipeline ranking into data/top10.json.
 *
 * Reads data/pipeline-source.json (a list of { company, drug, indication,
 * stage } entries, produced by the data collection step), ranks drugs by
 * trial stage, and keeps the top 10. If the source file is missing, it
 * writes an empty ranking, so the page shows its empty state rather than
 * stale or invented entries.
 *
 * Usage:
 *   npm run top10
 */

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
const sourcePath = path.join(dataDir, "pipeline-source.json");
const outPath = path.join(dataDir, "top10.json");

/** Later stage ranks higher. */
const STAGE_ORDER = { Filed: 5, "Phase 3": 4, "Phase 2": 3, "Phase 1": 2, Preclinical: 1 };

let entries;
try {
  entries = JSON.parse(await readFile(sourcePath, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  console.log("No data/pipeline-source.json. Writing an empty ranking.");
  entries = [];
}

// Stage first, then how many active trials the drug has (more trials = further along),
// then company and drug name so the order is stable between runs.
const ranked = entries
  .filter((e) => e.stage in STAGE_ORDER)
  .sort(
    (a, b) =>
      STAGE_ORDER[b.stage] - STAGE_ORDER[a.stage] ||
      (b.trialCount ?? 0) - (a.trialCount ?? 0) ||
      a.company.localeCompare(b.company) ||
      a.drug.localeCompare(b.drug),
  )
  .slice(0, 10)
  .map((e, i) => ({
    rank: i + 1,
    company: e.company,
    drug: e.drug,
    indication: e.indication,
    stage: e.stage,
    activeTrials: e.trialCount ?? 0,
    nctId: e.nctId ?? "",
  }));

const output = {
  updated: entries.length ? new Date().toISOString() : null,
  items: ranked,
};

await writeFile(outPath, JSON.stringify(output, null, 2) + "\n");
console.log(`Wrote ${ranked.length} ranked entries to data/top10.json`);
