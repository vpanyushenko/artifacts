# artifacts

Coding agents make prototypes for people as web pages. People point at what they like or don't, and comment on it, so the agent knows what to change.

It's an early prototype: a desktop app that shows a prototype beside where the chat with your agent will be. It starts with one sample, an order page.

## Run it

You need [Bun](https://bun.sh) 1.5 and [Node](https://nodejs.org) 22.17 or later.

```sh
bun install
bun run app
```

It builds the app and opens its window. The first time, it also downloads [Electron](https://www.electronjs.org), about 120 MB.

Bun installs the packages and runs the server and the scripts. Vite, SvelteKit's tools, Playwright and Electron still run on Node, for now: with no Node on the machine Bun would stand in for it, and SvelteKit crashes there on TypeScript 7.1 ([oven-sh/bun#39747](https://github.com/oven-sh/bun/issues/39747)). `bun install` stops and says so.

## Where prototypes are

In `~/Library/Application Support/artifacts/prototypes`, a folder each:

```text
order/
  versions/
    1.html
    2.html
  comments.json
```

Each version is one whole HTML page, with its styles, scripts and pictures inside it. Save `3.html` and the open window shows it at once.

To keep everything the app holds in another folder: `ARTIFACTS_DATA=~/elsewhere bun run app`. Two apps with a folder each run beside each other.

A prototype is sealed in its frame: in the app's window it can't reach the app around it, your files or the network. The app's server answers this Mac alone, and only through a link that holds its key.

## Work on it

`bun run dev` prints a link to the same page in a browser, with changes showing as you save. Its prototypes are in `.data`, in this checkout. Add `--port 4000` for another port, or `--host` to open it on a phone on the same Wi-Fi.

|                 |                                              |
| --------------- | -------------------------------------------- |
| `bun run check` | types                                        |
| `bun run lint`  | lint and format; `bun run format` fixes them |

GitHub Actions runs both, and the screenshots, on every push. The tests are switched off while this is a prototype.

`ARTIFACTS_HEADLESS=1 bun run app` runs the app with no window on the screen.

`bun run start` serves the built app without a window, on port 3000, and prints its link.

|              |                                                                                    |
| ------------ | ---------------------------------------------------------------------------------- |
| `src/lib`    | what becomes a library: `core` reads prototypes and serves them, `view` shows them |
| `src/routes` | the app's page                                                                     |
| `server`     | the server, and what keeps others out of it                                        |
| `app`        | the window                                                                         |

`src/lib` never imports from the other three.

## Take the screenshots

```sh
bun run browsers
bun run shots
```

The first gets Chromium, once. The second pictures every screen in light and dark, at each width, into `shots/`. To keep a before and an after apart: `SHOTS_DIR=shots/before bun run shots`.

To add a screen, add its line to [e2e/screens.ts](e2e/screens.ts).

## License

[MIT](LICENSE)
