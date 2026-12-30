# artifacts

Coding agents make prototypes for people as web pages. People point at what they like or don't, and comment on it, so the agent knows what to change.

It's an early prototype: a desktop app with a chat on the left and the prototype on the right. Ask for one, and an agent already on your Mac makes it while you watch. Ask for a change, and it's the next step of its history: v2, v3 and on. Ask for several versions, and you compare them. It starts with one sample, an order page.

With **Comment** on, over the prototype, click the part you mean, or drag a box around it, and write what should change. Hold **Option** (Alt off a Mac) and drag to draw instead. With a finger or an Apple Pencil a drag always draws, and a tap comments. Lines you draw while the comment is open are added to it, ⌘Z takes the last one back, and a drawing can go without words: its arrow adds it. Turn **Comment** off to use the prototype as it is: Option still draws.

**C** turns commenting on and off, and Escape turns it off. **D** draws the next one with no key held.

**Comments send themselves**, to the agent in the chat, or from a browser to the one last asked. A ring around a comment's number runs down for 10 seconds from the last thing you did. Go on, and it starts over, so those you make together go as one message. Only **↑** or Enter in its box sends one: left without that, it stays a draft you can go on with. Nothing goes while a comment is open, a line is being drawn, an Undo is up, or you're writing in the chat about the same version. Left alone for a minute, that holds back only itself. The first time, a note says so before any goes: **each message is a turn on your own plan**. The time is `goesAfter`, in [src/lib/core/going.ts](src/lib/core/going.ts).

While the agent is at it they turn gray, and what you add goes next, on what it made. The page doesn't change while you're writing on it.

**A comment is a small conversation about one place.** Its number stays on that part, through every step, until the agent answers it:

- **Done:** its mark goes, as what it was on has changed, and a green check stays in its place on the step that did it. Press it to read the answer, with the mark dashed where it was. From the next step on it's gone by itself.
- **Not done:** it stays, in orange, with why.

Done is the agent's word. **Reply** in the note when it isn't right, and the agent gets all that was said there. **Resolve** takes a comment off the prototype at any time, answered or not, with Undo.

**The chat has every comment,** beside what you ask of the whole prototype. One is there as you press its arrow, at the end, and turns as it's sent and answered. One you left half written is there too. Press any to see it where it was. Its menu replies, changes, resolves or deletes it, and a reply opens a resolved one again. With several versions the chat says which each is on.

In a browser, on a phone, or in a window with no room for the chat, a list has the open version's comments instead, with those that are done and resolved at its foot. It opens by itself once the agent is done, unless more are waiting.

The wait is the app's, one for all your windows: it goes on with the browser closed or the phone locked. When the app was closed or the Mac slept, it starts over. When comments can't go, they stay and say why. With nobody signed in, no internet, or a limit that says when it ends, they go by themselves once that's over. After anything else, or your Stop, they go with your next one, or when you press **Try again**.

A comment on an older step you opened is for that step. It shows there and not on the newest, until it's answered. Its line in the chat or the list says which that is, as "on v3", and a press on it opens that step. One on the newest is for whichever is the newest once it goes, and so is a reply to what came of either.

Change, resolve or delete one it already has, and it's told in its next message.

## Versions and history

A **version** is A, B or C: one of several takes on the same thing. A **history** is v1, v2 and on: the steps one version went through.

"Show me three versions" makes A, B and C. "Another version with a map" adds the next letter, and so does a mix, as "B with A's header". Each shows as it's ready, and Stop keeps those that are.

The letters over the prototype switch between them in place: the same size, as far in and down the page, and each as you left it. Past its first step a version has that beside its letter, as "B v2". It's blue while it's new, until you open that version, in each browser and on each phone by itself. A dot says that one has open comments. With more than three, or where three don't fit, one button has the open one and lists them all, and says how many are new. In a narrow window they have a row of their own, and [on a phone](#on-your-phone) they are in its panel. With the app closed, a browser still switches between those it has loaded.

What you ask for goes to the version that's open, and so do its comments. The others stay as they are, unless you name them: "make the header bigger in all three", or "in A and C". Each of those then gets the change in its own style, as the next step of its own history, one after another. The chat says what each is now, as "A is now v3", and why when one was left as it was. Stop keeps those that are done, and **Ask again** goes on with the rest. A comment can name others too. In a browser or on a phone the letters say which changed, and a notice over the prototype says which didn't, with why.

**History**, beside the letters, goes back through the open version's steps, as Time Machine goes through a Mac's folders. The page that's open comes forward as a card, and those before it stand behind, each smaller and dimmer. Scroll, swipe, use the arrow keys, or press a page to go to it. Under it is what you asked for it, when, and what the agent did. **Open v5** puts that page in its place, at the size, the zoom and the scroll you had. Escape or History again goes back to the one that was open. With only one version the button says which step that is, as **v2**, since there are no letters to.

Ask for a change from an older step as from any other. **Back to B v3** is one press back to its newest. One that came while an older one was open is marked as new.

In History's corner, **Remove B** takes a version away, with Undo. Where there's little room it's a bin alone. Its letter is never used again, and its pages stay on disk. What you had asked of it and was still waiting is set aside, and goes on if it's back.

The pages behind are pictures, which the app takes as each step is made. With no app running, as in `bun run dev`, they're the pages themselves. With **Reduce motion** on, they change without flying past.

## Its size, and zooming

A prototype fills the space it has, at its real size, and is laid out again as you move the divider or the window. **Phone**, **Tablet** and **Desktop**, in the menu of sizes over it, show it as big as one of those, shrunk to fit.

Pinch on the trackpad to zoom in on what's under the pointer, up to four times, or turn a mouse's wheel with Command held. Two fingers then move around it, and at its edge the page scrolls. The corner says how far in you are, as **150%**: press it to go back. By keyboard, **+** and **-** zoom and **0** goes back. You can comment while zoomed in, and another version opens at the same place. A prototype that has a pinch of its own, as a map does, gets it with **Comment** off.

## Run it

You need [Bun](https://bun.sh) 1.5 and [Node](https://nodejs.org) 22.17 or later.

```sh
bun install
bun run app
```

It builds the app and opens its window. The first time, it also downloads [Electron](https://www.electronjs.org), about 120 MB.

Bun installs the packages and runs the server and the scripts. Vite, SvelteKit's tools, Playwright and Electron still run on Node, for now: with no Node on the machine Bun would stand in for it, and SvelteKit crashes there on TypeScript 7.1 ([oven-sh/bun#39747](https://github.com/oven-sh/bun/issues/39747)). `bun install` stops and says so.

## The agents

The app asks [Claude Code](https://claude.com/claude-code) or [Codex](https://developers.openai.com/codex), whichever you pick under the message box. It runs the command line tool you have, signed in as you signed it in, and says so when one is missing or signed out. It never asks for a key, and leaves out the ones each tool would take from your environment by itself.

Each can write in its prototype's folder alone. Reading differs: **Codex can read the rest of your Mac**, as it does in your terminal, and Claude Code reads that folder alone.

What keeps each to that:

- **Claude Code** gets its file tools alone, in its restricted mode: no commands, and none of your own settings, hooks or MCP servers.
- **Codex** runs commands in the sandbox macOS enforces, which limits what they write, not what they read, with no network and no shared temporary folder. Your MCP servers, hooks, plugins and apps are off there. Of the environment you start the app in, Codex gets what it needs to run and sign in, with the key your own Codex settings name for your model. Its commands get what a shell needs: no key, and nothing your shell files set. A program an agent runs may still learn what was set in the terminal you started the app from, so **start it from one with no passwords or keys set**.

What would need your permission is refused, not asked.

Both were tried on one of GitHub's Macs, signed out and against a stand-in for their models: the limits above held. **Three things haven't been seen yet:** a real sign-in, a real model following what the app tells it, and a real usage limit.

## The guide

Every agent gets the same guide ahead of what it's asked: [src/lib/guide/guide.md](src/lib/guide/guide.md). It says what a prototype is, whatever it's of: one page with nothing from the network, laid out for a phone, a tablet and a desktop, with controls that work.

When an agent finishes, the app opens its page at the three sizes in a window that doesn't show, before you see it. The agent gets what was found broken, with a picture of the first screen at each size and of each screen where something was found. It looks for these:

- the page scrolls sideways, or a phone would show it shrunk
- text is cut off
- a control is too small for a finger
- a link or a form leads out
- a script fails
- something is asked of the network
- it holds an `<iframe>`, or a shadow written in its HTML, which are taken out

It puts those right, and what else it sees in the pictures. That happens twice at most, and the second time it sees only the screens that changed. The page it had finished is never lost: press Stop then, meet your limit or close the app, and it's still kept, and the chat says its check was cut short. It takes the app: with `bun run dev`, a page is shown as its agent left it.

To see how well an agent follows the guide:

```sh
bun run asks claude
bun run asks codex form sketch
```

It has the agent make six samples (a phone app, a dashboard, a presentation, a form, a landing page and a sketch), or the ones you name, and opens a page with the results side by side at each size. **It works on your own plan**, three at a time, so it only starts from a terminal. It says so and stops when the tool isn't signed in or has reached its limit. What it makes is kept in `.data/asks`, and the asks are in [server/asks/samples.ts](server/asks/samples.ts).

## In your browser

The button at the end of the row opens the prototype in your default browser: the same prototype, comments and sizes, without the chat, so it fills the whole window. What you do there shows in the app at once, and the other way around.

It says **Live with the app** while it is. Close the app, and the page says so and keeps what you write. It goes on by itself once the app is open again, on the same address, which is kept with its keys in `server.json`.

What you're still writing is kept too, a comment as much as a message to the agent: in `unsent.json` beside the prototype, and in the browser while the app is closed. When two windows change one comment at once, it keeps both.

## On your phone

Press **Open on a phone**, the code beside “Open in your browser”, and scan it with your phone's or iPad's camera. The prototype fills the phone's screen, with one round button over it. Tap a part, or draw on it, and write in the sheet that comes up. What you do there shows in the app at once.

The button has the open version's letter, and is blue while **Comment** is on. Tap it for the versions, the steps of the one that's open, Comment and the list of comments. The arrows go a step back or forward, and the line between them opens **History**, whose × goes back to the step that was open. Drag the button out of your way, to either side, or past the edge to tuck it away: a tap on what's left brings it back. Hold it for places to put it. It stays there the next time. A blue dot says that another version has a new step, and an amber one that the Mac can't be reached, or that the code is to be scanned again. A narrow window has the same button.

- With **Comment** off, scroll and pinch as in any page. With it on, two fingers scroll. Zoom in with it off first, and what you mark then is on the part you see.
- An iPad has the browser's layout, and an Apple Pencil draws as a finger does.

Only then does the app listen on your Wi-Fi, at this Mac's address there. The button is blue while it does, and says how many phones are on. It stops as you press **Turn off** or quit, and by itself when the Mac goes to another network. Each time has a new key, so an old code opens nothing.

**If nothing opens on the phone:** put it on the Mac's Wi-Fi, and not on a guest one, which often keeps devices apart. If the Mac's firewall is on, let `bun` in, in System Settings › Network › Firewall.

While it's on, whoever scans the code on your Wi-Fi can see your prototypes, comment on them, which goes to your agent, and nothing else: not your files, nor the chat, but for the lines a prototype's history has of it.

Only a phone that scanned the code can comment. It signs all it changes with a key that's in the code alone and never goes over the Wi-Fi, so nobody who listens there can comment as you, or send again what you sent. A phone that has lost that key, as when its browser's storage was cleared, still shows the prototype, and says to scan the code again where you'd comment.

**Use it on a Wi-Fi whose people you trust.** It's plain `http`, as nobody gives a certificate for an address at home. So on a Wi-Fi you share with strangers, others can read along: your prototypes, your comments, and what you write as you write it. And someone who can change what's sent there, not only listen, could still get in and comment as you.

## Where prototypes are

In `~/Library/Application Support/artifacts/prototypes`, a folder each:

```text
order/
  versions/
    1.html
    2.html
    B/
      1.html
  versions.json
  comments.json
  pictures/
    3f0c….png
  chat.json
  unsent.json
  draft/
    index.html
```

`versions/2.html` is v2 of version A, and `versions/B/1.html` is v1 of B. Each step is one whole HTML page, with its styles, scripts and pictures inside it. Save `3.html` and the open window shows it at once.

`versions.json` has each version's few words, as "Big tiles", and when one was removed. Take its `removed` out to have it back.

Each comment in `comments.json` has its number, its words, the version, step and size it was made at, what it's on (a name, a CSS selector and its text), where that was, and a picture of it. The app takes the picture, so a comment made with no app running, as in `bun run dev`, has none.

Once it's sent, a comment has the message it went in (`sent`) and what the agent said of it (`answer`). The agent gets each comment as JSON, with its picture (20 in one message at most), and writes its answers in `answers.json` in the `draft` folder (`src/lib/agents/sent.ts`). One it doesn't answer stays as sent. Each reply is in its comment's `replies`, with a message and an answer of its own.

A resolved comment stays in the file, marked `resolved`. One marked `closed`, as they were before there were replies, is the same. A deleted one, marked `deleted`, can come back for an hour. It's taken out with its picture once two hours have passed and an agent that had it has been told.

A version's newest step shows every comment on it that's still open, but for those that are for an older one, with the checks of those it did, and says so when what one was on is gone. An older one shows those made on it, and those it did. A comment made on an older step has the newest there was then beside its own (`newest`).

Beside `prototypes`, `step-pictures` has a picture of each step for its history, a folder for each prototype. They go with the version or the prototype they're of, and the folder can be deleted at any time: the app takes them again. 40 steps are about 3 MB at one size, and it keeps the last three sizes. None leaves your Mac but to a phone or a browser you opened the prototype on.

To keep everything the app holds in another folder: `ARTIFACTS_DATA=~/elsewhere bun run app`. Two apps with a folder each run beside each other.

An agent works in a prototype's `draft` folder, and can write nowhere else. Codex, which runs commands, gets a new folder for each message, as `draft-3f9c…`, so a command it left running never reaches what's made after that message. `draft-now` says which folder it is. The app makes a draft beside it and puts it there whole. Its page there starts as the step you have open, with the other versions beside it to read. When you name several, it says which in the draft's own `versions.json`, and is given each one's page in turn. When it's done, a page that changed is saved as that version's next step, and a new version as its first. Nothing there before is changed.

A prototype is sealed in its frame: it can't reach the app around it, your files or the network. The app's server answers this Mac alone, and only through a link that holds its key. Phones have one of their own, [when you ask for it](#on-your-phone).

WebRTC, which calls and screen sharing use, isn't under the rules that keep a page off the network, so it's shut on its own: by the app in its window, by [a header Chrome follows](https://developer.chrome.com/blog/connection-allowlist-announcement) from version 152, and in every browser by a script that takes it out of the prototype's page before anything else runs there, with the frames that would bring it back. **In Safari, Firefox and an older Chrome that script is all there is**, so a page written to get around it might. A prototype can't hold a page within itself (`<iframe>`) or a shadow written in its HTML (`shadowrootmode`) because of it.

## Work on it

`bun run dev` prints a link to the same page in a browser, with changes showing as you save. Its prototypes are in `.data`, in this checkout. Add `--port 4000` for another port. Like the app, it answers this Mac alone.

|                 |                                                                                        |
| --------------- | -------------------------------------------------------------------------------------- |
| `bun run check` | types                                                                                  |
| `bun run lint`  | lint and format; `bun run format` fixes them. Also that the UI kit is as it was copied |

GitHub Actions runs both, and the screenshots, on every push. The tests are switched off while this is a prototype.

`bun run app` opens the prototypes you keep, whichever checkout it runs from. To try a branch that isn't finished, give it a folder of its own, so nothing it writes ends up among yours: `ARTIFACTS_DATA=.data bun run app`.

`ARTIFACTS_HEADLESS=1 bun run app` runs the app with no window on the screen.

`bun run start` serves the built app without a window, on port 3000, and prints its link.

|              |                                                                                                                                                                                                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib`    | what becomes a library: `core` reads prototypes, keeps comments and serves both, `view` shows them, `kit` is what they need besides the UI kit, `frame` is the script added to each prototype's page, `agents` asks for them, `guide` says how they are made and checks them |
| `src/routes` | the app's page: the chat, and the strip over it                                                                                                                                                                                                                              |
| `server`     | the server, and what keeps others out of it                                                                                                                                                                                                                                  |
| `app`        | the window, the comments' pictures, and the look the check has at a page                                                                                                                                                                                                     |

`src/lib` never imports from the other three. An app with a chat of its own shows the comments in it from the same library: `feed.commentsOn(id)` has them, `inChat` gives a line for each thing said, with how it stands and what can be done with it, `CommentLine` draws one, and the view's `open` shows it on the prototype.

## The UI kit

Its buttons, menus, chat and colors are [tglow-ui](packages/kit), the UI kit of Tailglow. `packages/kit` is a copy of its source, until it's published as a package, which then takes the copy's place.

The copy is never edited by hand, and `bun run lint` fails when it was. What this app needs besides goes in `src/lib/kit`. To take a newer one, name a checkout of Tailglow, and a commit when it isn't the newest:

```sh
bun run kit:update ../tailglow
```

It keeps the versions of the packages Tailglow runs on, and says in `packages/kit/SOURCE` which commit it took. Tailwind and Lucide stay on the kit's versions in `package.json`: `bun run lint` says when they don't.

It leaves out three parts that only Tailglow can use: its address fields, its payments and its own metrics. Each file that changes for it says so in its first line.

This copy keeps the name tglow-ui, with Tailglow's permission. That gives nobody else a right to the names: if you change it and share your copy, give yours another name.

The kit is bigger than this app needs. Its unused code is left out by itself, and the styles of the parts named in `src/kit-unused.css`. A build that uses one of those stops.

## Take the screenshots

```sh
bun run browsers
bun run shots
```

The first gets Chromium, once. The second pictures every screen in light and dark, at each width, into `shots/`. To keep a before and an after apart: `SHOTS_DIR=shots/before bun run shots`.

To add a screen, add its line to [e2e/screens.ts](e2e/screens.ts).

## License

This repository is under [MIT](LICENSE), but for the UI kit in `packages/kit`. That's Tailglow's, under [Apache 2.0](packages/kit/LICENSE), and [its notice](packages/kit/NOTICE) names the work of others in it. Its icons are [Lucide](https://lucide.dev)'s, under [their own license](packages/kit/src/lib/ui/icons/license.txt).

No license here gives a right to the names Tailglow and tglow-ui.
