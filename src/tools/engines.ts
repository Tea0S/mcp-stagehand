/** Local fallback for StageHand 2.0 engine map when the control-plane catalog is down. */

export const ENGINE_MAP = {
  philosophy:
    "Configurable world engines, deployed by recipes, glued by Flows.",
  engines: [
    { id: "flows", job: "When X → do Y; glue and automation across other engines" },
    { id: "claims", job: "Large structured pools of world/state records" },
    { id: "trackers", job: "Ongoing RP meters, clocks, and seasons" },
    {
      id: "recaps",
      job: "Scheduled forum recaps — StageHand collects, paginates, publishes, verifies and dedupes; external writer drafts",
    },
    { id: "calendar", job: "Shared in-fiction time substrate" },
    { id: "lore", job: "Panels — how lore/world is presented in Discord" },
    { id: "indexes", job: "Directory / outline posts (Forum / Group / Layered)" },
    { id: "forms", job: "Intake — keep, not the brand story" },
    { id: "tickets", job: "Staff ops — keep, not the brand story" },
  ],
  play_loops: [
    { id: "scene", job: "Scene open/close play loop" },
    { id: "dice", job: "Dice sets and reusable guild presets; muse cards copy these" },
    { id: "reputation", job: "Scene reputation loop" },
  ],
  utilities: [
    "roles",
    "ticker",
    "bot_customization",
    "verification",
    "keep_open",
    "checklists",
    "mia_hiatus",
    "custom_commands",
    "info_display",
    "mailboxes",
    "quests",
    "challenges",
    "birthdays",
  ],
  legacy: ["ifttt_rules"],
  compose: [
    "Prefer Flows to trigger, read, or write other engines.",
    "Genre feel comes from recipes (tracker defs, claim schemas, dice presets, flow JSON), not new modules.",
    "Reuse existing guild config before creating near-duplicates.",
    "Birthdays / gestation clocks → Trackers recipes when designing new setups.",
    "Rules & Watchers (ifttt_rules) is legacy; prefer converting to Flows.",
    "Mailboxes absorb toward Claims + Flows; Info Display toward Flows.",
  ],
} as const;
