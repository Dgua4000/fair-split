/**
 * What a form produces on every keystroke: EITHER a valid input plus its
 * calculated result, OR a short message explaining what is still missing.
 * The `?: undefined` fields let TypeScript tell the two cases apart
 * (check `built.input` and it knows whether `result` or `error` is available).
 */
import type { SplitInput, SplitResult } from "./engine";

export type Built =
  | { input: SplitInput; result: SplitResult; error?: undefined }
  | { error: string; input?: undefined; result?: undefined };
