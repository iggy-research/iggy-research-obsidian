# Read My Draft

An attentive first reader for your drafts in [Obsidian](https://obsidian.md). One command, and AI leaves **3 to 5 comments right under your paragraphs**: a claim with nothing behind it, a jump in reasoning, a place where the reader gets lost, and what already works.

It asks questions. It never rewrites your text.

![Example comments under the paragraphs of a draft](images/screenshot.png)

## How to use it

1. Open a note in editing view.
2. Select the quote icon in the ribbon, or run **Read My Draft: Comment on this note** from the command palette.
3. Answer the comments in your own words. Remove one with ×, or all of them with **Clear comments**.

Comments are only shown in the editor. They are never written to your note, and they disappear when you close it.

## Choose the AI connection

In **Settings → Read My Draft**:

| Connection | What you need | Cost |
|---|---|---|
| **Iggy Research account** | Email sign-in, no password | 20 AI requests a month for free, shared with the Iggy Research app. [Paid plans](https://iggy-research.com/pricing) raise the limit |
| **Own OpenRouter key** | A key from [OpenRouter](https://openrouter.ai) | You pay OpenRouter |
| **Local model** | Ollama, LM Studio or another server with an OpenAI-compatible API | Free |

## Privacy and network use

- Nothing is sent until you run the command. Then the **title and text of the open note** are sent, without its properties. No other notes are read.
- **Iggy Research account:** the note goes to iggy-research.com and from there to an AI provider through OpenRouter. The server records that a request was made, its size and cost, not your text. Your email is used for sign-in. See the [privacy policy](https://iggy-research.com/privacy).
- **Own key:** the note goes straight to openrouter.ai. **Local model:** it goes only to the address you enter.
- Your sign-in token and key are kept in Obsidian's secret storage, not in your vault.
- No telemetry and no ads.

## Install

Until the plugin is in the community directory: download `main.js`, `manifest.json` and `styles.css` from the latest release, put them in `<your vault>/.obsidian/plugins/read-my-draft/`, and turn the plugin on in **Settings → Community plugins**. It needs Obsidian 1.11.4 or newer.

## Development

```bash
npm install
npm run dev    # rebuilds main.js on change
npm test
npm run lint
npm run build
```

To release, change `version` in `manifest.json` and `package.json`, add it to `versions.json`, and push a tag with the same number (without `v`). GitHub Actions builds a draft release.

## License

[AGPL-3.0](LICENSE). Made by [Iggy Research](https://iggy-research.com), the Markdown editor where AI asks instead of writing for you.
