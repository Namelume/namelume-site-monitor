# Contributing

Thank you for helping. Please open an issue before starting a large change.

1. Install Node.js 22.18 or newer, then run `npm ci`.
2. Make your change and add a test for it.
3. Run `npm run verify`. It must pass.

Rules for this project:

- No tracking, analytics or crash reporting.
- Never guess a result. Show "could not check" with a plain reason.
- Tests must not use the real internet.
- Only `src/engine/network.ts` may contact the internet.
- Keep libraries few, and explain why a new one is needed.
