import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: { ecmaVersion: 2023, globals: globals.browser },
    // Whatever sounds reports to src/app/sounds.ts, or it plays on through a phone call (docs/spec/player.md PLY-67).
    rules: {
      "no-restricted-syntax": ["error", {
        selector: "NewExpression[callee.name=/^(Audio|AudioContext)$/]",
        message: "Sound goes through src/app/sounds.ts: report it there, then add the file to the list in eslint.config.js.",
      }],
    },
  },
  {
    files: [
      "src/app/sounds.ts", "src/api/local/measure.ts", "src/features/player/engine.ts", "src/features/player/output.ts",
      "src/features/ambient/voice.ts", "src/features/study/sound.ts", "src/features/study/silence.ts",
      "src/features/download/preview/player.ts", "src/features/download/phone/phonePlay.ts", "src/features/download/phone/meter.ts",
    ],
    rules: { "no-restricted-syntax": "off" },
  },
);
