import js from "@eslint/js";
import globals from "globals";
export default [
  { ignores: ["dist/**", "vercel-site/dist/**"] },
  js.configs.recommended,
  { files: ["**/*.mjs"], languageOptions: { globals: globals.node } },
  {
    files: ["**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        ...globals.browser,
        ...Object.fromEntries(
          "$ normalizeEvidence findFields channelState checkSource channelCard openChannel checkSamples scanSummary packDialog packText packArtwork attachPosterDrag replayMemory irysNetwork icons queueCheck reference quickDemo projectBrief liveTools bindLive posterCanvas liveToken latestDecision personalName loadAccount accountDialog catalog focused card renderFocus eventLabel highlightUpload labels posterWidget bindPoster dashboardPoster viewOriginal loadScanner selectedEvent refreshEvents selectEvent eventBar manageEvent enterCopy archiveEvent art signal fallback actions leave startJudge edit sync inspectBoard proof confirmScenario judge endpoint selectedScenario guide passed drawSky paint copyLocal downloadPoster modal main keys names fmt ic esc info diff s show render filter timeline toast"
            .split(" ")
            .map((k) => [k, "writable"]),
        ),
      },
    },
    rules: {
      "no-redeclare": ["error", { builtinGlobals: false }],
      "no-unused-vars": ["error", { vars: "local" }],
    },
  },
];
