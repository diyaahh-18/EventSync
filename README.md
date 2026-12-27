<div align="center">
  <img src="eventsync.svg" width="70" alt="">
  <h1>EventSync</h1>
  <p><strong>Catch the wrong venue, date or time before someone leaves for the wrong place.</strong></p>
  <p><a href="demo.mp4">Watch the walkthrough · 2:54</a> &nbsp; / &nbsp; <a href="#run-locally">Run locally</a> &nbsp; / &nbsp; <a href="study.pdf">Read the study</a> &nbsp; / &nbsp; <a href="LICENSE">MIT</a></p>
</div>

![Pulse Fest demo. The venue changed. Did every invite?](docs/venue.png)

Rain moves a college festival indoors. The organizer updates the website. A volunteer forwards yesterday’s WhatsApp invite. **The newest message now contains the oldest decision.**

EventSync gives organizers one place to approve the change, check four announcements and prepare corrections. It reads the copies you supply. You control what gets published.

## Try the rain plan

Run the app and open [Pulse Fest](http://127.0.0.1:4173/). This synthetic demo runs separately from personal events.

1. **Move to Central Arena.** Approve the change and watch the Instagram poster, website, WhatsApp invite and email flag North Lawn.
2. **Fix all four.** Review the corrected copies. In a personal event, Fix All downloads a ZIP. Verify the actual replacements separately.
3. **Test the old invite.** A late forward claims North Lawn. A fresh process reads the board and checks which venue still stands.

![Four outdated invitations with North Lawn struck out and Central Arena suggested](docs/review.png)

## What Irys remembers

EventSync records organizer approvals and incoming announcements as different kinds of entries. A late forward adds evidence. Only a confirmed organizer change can replace the approved venue.

![Irys replay showing the original plan, the move, a late WhatsApp forward and the recovered approval](docs/replay.png)

The server uses the [Irys Blackboard MCP](https://github.com/dl1683/irys-stateful-swarms) locally through `@iqidis/blackboard-mcp`. To reproduce the restart test, run `node perf/context.mjs`. A new reader gets the board ID and access to the same persistent storage. It recovers the approval without importing the original invites again. Keep that storage intact. The displayed fingerprint identifies content and provides no independent on-chain guarantee.

### Same sentence, two different verdicts

> Rain update! We moved from North Lawn to Central Arena for tonight's show.

A small local classifier reads the wording before seeing the approved venue. It identifies **Central Arena** as the destination. Blackboard supplies the second half of the answer.

| What the organizer last approved | What to do with this message |
| --- | --- |
| Central Arena | The destination matches. Keep the wording. |
| North Lawn, after reversing the move | Flag Central Arena and ask the organizer to review. |

Try [the wording check](http://127.0.0.1:4173/checker#ai) and reverse the decision. On [24 synthetic examples](perf/context.json), the model picked the right destination in 12 of 16 directional messages and deferred the other four. It left all eight ambiguous messages for review. Its suggestions never change an approval.

## Run locally

Use Node.js 24, npm and Bash on Linux, macOS or WSL. The synthetic demo needs no account or API key.

```sh
npm ci --ignore-scripts
npm run build
npm start
```

Open [the interactive demo](http://127.0.0.1:4173/) or [the organizer workspace](http://127.0.0.1:4173/checker). Use synthetic data on shared boards. See [.env.example](.env.example) for optional configuration and [Operations](OPERATIONS.md) for private events, local OCR, QR sharing and backups.

## What we measured

These are reproducible lab exercises with synthetic inputs. They measure recovery, parsing and HTTP behavior separately.

| Experiment | Recorded result |
| --- | --- |
| [40 messages and 10 posters](perf/Before-after.md) | 50/50 exact conflict sets with Irys recovery. A stateless checker given the current approval also scored 50/50. Given an old approval it scored 13/50. |
| [Late evidence and a cold restart](perf/Before-after.md) | 5/5 fresh readers recovered the approved decision. |
| [1,000 simulated campus arrivals](perf/campus1000/Results.md) | 3,000/3,000 successful requests in each updated run, up from 900. Matched lookup p99 got slower. The simulation used loopback HTTP and excluded phones, TLS and rendering. |

<details>
<summary><strong>Run the checks and explore the code</strong></summary>

After installing and building, run the following from the project root.

```sh
npm run lint
npm test
node perf/context.mjs
```

For browser tests, install Python 3, DejaVu Sans and these dependencies in a virtual environment.

```sh
python -m pip install playwright Pillow zxing-cpp
python -m playwright install chromium
export CHROMIUM="$(python -c 'from playwright.sync_api import sync_playwright; print(sync_playwright().start().chromium.executable_path)')"
DECODE_QR=1 npm run verify
```

- [Approval history](board.mjs) and [Blackboard transport](ledger-transport.mjs)
- [Evidence extraction](evidence.js), [venue interpretation](venue-ai.js) and [correction exports](exports.js)
- [Benchmark instructions](perf/README.md) and [GitHub Actions checks](.github/workflows/verify.yml)

</details>

---

Built for **IRYS Prove & Build · Challenge 02**. [Security](SECURITY.md) · [Deployment](DEPLOY.md) · [MIT license](LICENSE)

EventSync’s original code is MIT licensed. Third-party packages, models and fonts retain their own licenses.
