# Xray: views & signals for X

A free Chrome extension for X (Twitter):

- **Views back in the feed**: every post shows its view count again, styled like the other stats.
- **Bookmark counts**: shows how many people saved a post.
- **Your stats, your order**: hide or reorder replies, reposts, likes, views, Grok and bookmarks.
- **Indicator bars** on the post divider (each one optional):
  - **Banger bar**: flop → viral → banger, from reach, engagement and speed.
  - **Legit check**: fake → normal → legit, from account signals, community notes, odd engagement and bot-like replies.
  - **Outlier**: below → on track → outlier, comparing a post with what its author normally gets.

Website: https://leoacb2.github.io/xray

## Install

1. Download `xray.zip` from the [latest release](https://github.com/leoacb2/xray/releases/latest) and unzip it.
2. Open `chrome://extensions` (Edge: `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and pick the unzipped `xray` folder.

Works in Chrome, Edge, Brave, Arc, Opera and Vivaldi.

## Privacy

No data leaves your browser. No server, no analytics, no network requests. Only the `storage` permission, and it only runs on x.com and twitter.com. See [the privacy policy](https://leoacb2.github.io/xray/privacy.html).

## How it works

X's page already contains each post's counts (in its React/Relay data). Xray reads them in the page and renders them; it never calls X's API. The bars are heuristics, not verdicts.

## Build

```sh
./build.sh   # creates dist/xray.zip
```

The website lives in `site/` (React + Tailwind + shadcn/ui). `cd site && npm install && npm run build` builds it into `docs/`, which GitHub Pages serves. `store/` has the Chrome Web Store listing text.

## License

MIT. Not affiliated with or endorsed by X Corp.
