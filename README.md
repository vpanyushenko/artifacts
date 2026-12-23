# artifacts

Coding agents make prototypes for people as web pages. People point at what they like or don't, and comment on it, so the agent knows what to change.

It's an early prototype: the app runs, and shows no prototypes yet.

## Run it

You need [Bun](https://bun.sh) 1.5 and [Node](https://nodejs.org) 22.17 or later.

```sh
bun install
bun run start
```

It opens to this Mac alone, at http://127.0.0.1:3000. For another port: `PORT=4000 bun run start`.

Bun installs the packages and runs the server, the scripts and the unit tests. Vite, SvelteKit's tools and Playwright still run on Node, for now: with no Node on the machine Bun would stand in for it, and SvelteKit crashes there on TypeScript 7.1 ([oven-sh/bun#39747](https://github.com/oven-sh/bun/issues/39747)). `bun install` stops and says so.

## Work on it

`bun run dev` starts it with changes showing as you save. Add `--port 4000` for another port, or `--host` to open it on a phone on the same Wi-Fi.

|                        |                                              |
| ---------------------- | -------------------------------------------- |
| `bun run check`        | types                                        |
| `bun run lint`         | lint and format; `bun run format` fixes them |
| `bun run test`         | unit tests, `*.test.ts`                      |
| `bun run test:browser` | browser tests, `e2e/*.e2e.ts`                |

The browser tests and the screenshots need Chromium once: `bun run browsers`.

GitHub Actions runs all of these, and the screenshots, on every push.

## Take the screenshots

```sh
bun run shots
```

It pictures every screen in light and dark, at a desktop and a phone width, into `shots/`. To keep a before and an after apart: `SHOTS_DIR=shots/before bun run shots`.

To add a screen, add its line to [e2e/screens.ts](e2e/screens.ts).

## License

[MIT](LICENSE)
