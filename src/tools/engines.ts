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
      job: "Scheduled recaps — StageHand collects forum or text-channel messages, paginates, publishes, verifies and dedupes; external writer drafts",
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
    "Native engines first: inspect catalog, surface, that engine's operations, and existing records before designing.",
    "Use Flows to coordinate engines, not to reimplement Claims, Trackers, Dice, Forms, Reputation, Calendar, or living cards.",
    "Persistent records → Claims; enrollment and numbers → Trackers; identity/ownership → MultiMuse; activity → Reputation; rolls → Dice; interactive messages → native card actions; intake → Forms or claim entry; schedules → Trackers, Calendar, or Recaps.",
    "Genre feel comes from recipes (tracker defs, claim schemas, dice presets, flow JSON), not new modules.",
    "Reuse existing guild config before creating near-duplicates.",
    "Birthdays / gestation clocks → Trackers recipes when designing new setups.",
    "Rules & Watchers (ifttt_rules) is legacy; prefer converting to Flows.",
    "Mailboxes absorb toward Claims + Flows; Info Display toward Flows.",
    "Flow Store is orchestration only — not a database for character records, enrollment, or ownership.",
  ],
} as const;
