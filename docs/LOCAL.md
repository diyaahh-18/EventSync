# Run EventSync locally

GitHub displays the source code. To open the demo on your computer, start the server there first. The sample festival requires no account or API key.

## 1. Get the project

Install [Node.js 24](https://nodejs.org/en/download) and Git. Use Terminal on macOS or Linux, or a WSL terminal on Windows. With WSL, install Node.js and Git inside your Linux distribution.

If you already have the project, open a terminal in the folder containing `package.json` and skip to step 2. Otherwise, run these commands.

```sh
git clone https://github.com/diyaahh-18/EventSync.git
cd EventSync
```

You can also choose **Code → Download ZIP** on GitHub, extract the archive and open a terminal in the extracted folder.

## 2. Start the server

```sh
npm ci --ignore-scripts
npm run build
npm start
```

Keep this terminal open. Wait for the server to print `listening` with port `4173`.

## 3. Open the demo

On the computer running the server, paste this address into your browser.

```text
http://127.0.0.1:4173/
```

Choose **Move to Central Arena** to test a venue change. Open `/checker` for the organizer workspace or `/checker#ai` to try the wording check.

Press **Ctrl+C** to stop. Next time, run `npm start` from the same folder.

## If the browser says “connection refused”

- Check that the terminal is still running and that you opened the address on the same computer. A cloud workspace has its own preview URL.
- If the terminal reports `EADDRINUSE`, run `PORT=4174 npm start` and change the browser port to `4174`.
- If npm cannot find `package.json`, switch to the extracted project folder. Check `node -v` for version 24 and repeat step 2.

[Back to EventSync](../README.md) · [Configuration and troubleshooting](../OPERATIONS.md)
