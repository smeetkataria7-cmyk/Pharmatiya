/**
 * Builds data/pipeline-source.json from the public ClinicalTrials.gov API.
 *
 * For each sponsor in data/sponsors.json, pulls actively running trials and
 * takes the investigational drug from each trial (the first intervention that
 * is not a placebo or a generic comparator). Each drug is then kept at its
 * most advanced phase, with the trial it came from recorded as nctId so a
 * reviewer can check it.
 *
 * Limits of this method, to be reviewed before the ranking is trusted:
 *   - The first listed intervention is taken as the investigational drug.
 *     Protocols usually list it first, but not always.
 *   - Phase is the most advanced phase among the trials found for that drug.
 *   - Only trials listed as recruiting or active are included.
 *
 * If any sponsor request fails, the script exits without overwriting the
 * existing source file, so the published ranking stays as it was.
 *
 * Usage:
 *   npm run fetch-pipeline
 */

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
const sponsorsPath = path.join(dataDir, "sponsors.json");
const outPath = path.join(dataDir, "pipeline-source.json");

const API = "https://clinicaltrials.gov/api/v2/studies";
const STATUSES = "RECRUITING,NOT_YET_RECRUITING,ENROLLING_BY_INVITATION,ACTIVE_NOT_RECRUITING";
const FIELDS = [
  "NCTId",
  "LeadSponsorName",
  "Phase",
  "Condition",
  "InterventionName",
  "InterventionType",
  "OverallStatus",
].join(",");
const MAX_PAGES = 50;
const PAUSE_MS = 300;

/** Maps registry phase codes to the stages the ranking uses. Phase 4 and N/A are skipped. */
const PHASE_TO_STAGE = {
  PHASE3: "Phase 3",
  PHASE2: "Phase 2",
  PHASE1: "Phase 1",
  EARLY_PHASE1: "Phase 1",
};
const STAGE_RANK = { "Phase 3": 3, "Phase 2": 2, "Phase 1": 1 };

const NOT_INVESTIGATIONAL = /placebo|saline|standard of care|best supportive|dummy|sham/i;

/** Only drugs and biologics. Devices, procedures and behavioural arms are excluded. */
const DRUG_TYPES = new Set(["DRUG", "BIOLOGICAL"]);

/** Strips dose and strength text, so "ABBV-RGX-314 Dose 1" and "Atogepant 60 mg" group with their drug. */
function cleanDrugName(raw = "") {
  return raw
    .replace(/\s+dose\s*\d+\s*$/i, "")
    .replace(/\s+\d+(\.\d+)?\s*(mg|mcg|µg|ug|g|ml|%|iu)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function stageFromPhases(phases = []) {
  let best = null;
  for (const phase of phases) {
    const stage = PHASE_TO_STAGE[phase];
    if (stage && (!best || STAGE_RANK[stage] > STAGE_RANK[best])) best = stage;
  }
  return best;
}

async function fetchSponsor(sponsor) {
  const studies = [];
  let pageToken = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const params = new URLSearchParams({
      "query.spons": sponsor,
      "filter.overallStatus": STATUSES,
      pageSize: "1000",
      fields: FIELDS,
    });
    if (pageToken) params.set("pageToken", pageToken);

    const response = await fetch(`${API}?${params}`);
    if (!response.ok) throw new Error(`${sponsor}: HTTP ${response.status}`);
    const body = await response.json();
    studies.push(...(body.studies ?? []));

    if (!body.nextPageToken) break;
    pageToken = body.nextPageToken;
    await sleep(PAUSE_MS);
  }
  return studies;
}

function entriesFromStudies(sponsor, studies) {
  const byDrug = new Map();

  for (const study of studies) {
    const p = study.protocolSection ?? {};
    const leadSponsor = p.sponsorCollaboratorsModule?.leadSponsor?.name ?? "";
    // Keep only trials where the sponsor is the lead, so partners are not double-counted.
    if (!leadSponsor.toLowerCase().includes(sponsor.toLowerCase())) continue;

    const stage = stageFromPhases(p.designModule?.phases);
    if (!stage) continue;

    const drug = (p.armsInterventionsModule?.interventions ?? [])
      .filter((i) => DRUG_TYPES.has(i.type))
      .map((i) => cleanDrugName(i.name))
      .find((name) => name && !NOT_INVESTIGATIONAL.test(name));
    if (!drug) continue;

    const key = drug.toLowerCase();
    const current = byDrug.get(key);
    if (!current) {
      byDrug.set(key, {
        company: leadSponsor,
        drug,
        indication: (p.conditionsModule?.conditions ?? [])[0] ?? "",
        stage,
        nctId: p.identificationModule?.nctId ?? "",
        trialCount: 1,
      });
    } else {
      current.trialCount += 1;
      if (STAGE_RANK[stage] > STAGE_RANK[current.stage]) {
        current.stage = stage;
        current.nctId = p.identificationModule?.nctId ?? current.nctId;
      }
    }
  }
  return [...byDrug.values()];
}

async function main() {
  const sponsors = JSON.parse(await readFile(sponsorsPath, "utf8"));
  const all = [];

  for (const sponsor of sponsors) {
    const studies = await fetchSponsor(sponsor);
    const entries = entriesFromStudies(sponsor, studies);
    console.log(`${sponsor}: ${studies.length} trials, ${entries.length} drugs`);
    all.push(...entries);
    await sleep(PAUSE_MS);
  }

  if (all.length === 0) {
    throw new Error("No entries found. Existing pipeline-source.json left unchanged.");
  }

  await writeFile(outPath, JSON.stringify(all, null, 2) + "\n");
  console.log(`Wrote ${all.length} entries to data/pipeline-source.json`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
