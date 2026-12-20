import { EditorView } from "@codemirror/view";
import { Editor, MarkdownView, Notice, Plugin, TFile } from "obsidian";
import { ApiError, complete, SITE } from "./api.ts";
import { commentCount, commentField, PlacedComment, setComments } from "./comments.ts";
import { CompletionError, DraftComment, draftMessages, MIN_CHARS, parseComments, stripFrontmatter } from "./draft.ts";
import { locate } from "./locate.ts";
import { Connection, DEFAULTS, DraftSettingTab, KEY, Settings, TOKEN } from "./settings.ts";
import { SignInModal } from "./signin.ts";

const cm = (editor: Editor) => (editor as Editor & { cm?: EditorView }).cm;

export default class ReadMyDraftPlugin extends Plugin {
  settings: Settings = { ...DEFAULTS };
  private reading = false;

  async onload() {
    this.settings = { ...DEFAULTS, ...((await this.loadData()) as Partial<Settings> | null) };
    this.registerEditorExtension(commentField);
    this.addSettingTab(new DraftSettingTab(this.app, this));
    this.addRibbonIcon("message-square-quote", "Read my draft", () => {
      const view = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (!view || view.getMode() !== "source") new Notice("Open a note in editing view first.");
      else void this.read(view);
    });
    this.addCommand({
      id: "read",
      name: "Comment on this note",
      editorCheckCallback: (checking, _editor, ctx) => {
        if (!(ctx instanceof MarkdownView)) return false;
        if (!checking) void this.read(ctx);
        return true;
      },
    });
    this.addCommand({
      id: "clear",
      name: "Clear comments",
      editorCheckCallback: (checking, editor) => {
        const view = cm(editor);
        if (!view || !commentCount(view)) return false;
        if (!checking) view.dispatch({ effects: setComments.of([]) });
        return true;
      },
    });
  }

  secret(id: string) { return this.app.secretStorage.getSecret(id) ?? ""; }
  setSecret(id: string, value: string) { this.app.secretStorage.setSecret(id, value); }

  /** null = czegoś brakuje; użytkownik dostał już okno logowania albo wskazówkę. */
  private connection(retry: () => void): Connection | null {
    const s = this.settings;
    if (s.source === "iggy") {
      const token = this.secret(TOKEN);
      if (token) return { type: "iggy", token };
      new SignInModal(this.app, this, retry).open();
      return null;
    }
    if (s.source === "openrouter") {
      const key = this.secret(KEY);
      if (key) return { type: "openrouter", key, model: s.openrouterModel };
      new Notice("Add your OpenRouter key in the plugin settings.");
      return null;
    }
    if (s.localModel) return { type: "local", url: s.localUrl, model: s.localModel };
    new Notice("Enter the name of your local model in the plugin settings.");
    return null;
  }

  private async read(view: MarkdownView) {
    const file = view.file;
    if (!file || this.reading) return;
    const text = stripFrontmatter(view.editor.getValue());
    if (text.trim().length < MIN_CHARS) { new Notice("Write a little more first: a paragraph or two is enough."); return; }
    const conn = this.connection(() => void this.read(view));
    if (!conn) return;
    this.reading = true;
    const progress = new Notice("Reading your draft…", 0);
    try {
      const comments = parseComments(await complete(conn, draftMessages(file.basename, text)));
      if (!comments) new Notice("The AI didn't return a list of comments. Try again or choose another model.", 8000);
      else if (!comments.length) new Notice("No comments on this draft.");
      else this.show(file, comments);
    } catch (e) {
      this.fail(e);
    } finally {
      progress.hide();
      this.reading = false;
    }
  }

  /** Pokazuje komentarze w każdym edytorze z tą notatką; w trakcie czytania tekst mógł się zmienić, więc szukamy cytatów na nowo. */
  private show(file: TFile, comments: DraftComment[]) {
    let shown = 0, opened = false;
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || view.file?.path !== file.path) continue;
      const editor = cm(view.editor);
      if (!editor) continue;
      opened = true;
      const doc = editor.state.doc.toString();
      const placed: PlacedComment[] = [];
      const lost: string[] = [];
      for (const c of comments) {
        const at = locate(doc, c.quote);
        if (at) placed.push({ ...at, why: c.why });
        else lost.push(`“${c.quote}”: ${c.why}`);
      }
      // cytatu nie ma już w tekście: komentarz staje na końcu notatki, zamiast przepaść
      for (const why of lost) placed.push({ from: doc.length, to: doc.length, why });
      editor.dispatch({ effects: setComments.of(placed) });
      shown = Math.max(shown, placed.length);
    }
    if (!opened) new Notice(`${comments.length} comments on “${file.basename}”:\n\n${comments.map((c) => `“${c.quote}”: ${c.why}`).join("\n\n")}`, 0);
    else new Notice(`${shown} ${shown === 1 ? "comment" : "comments"} under your paragraphs. They are not saved in the note.`);
  }

  private fail(e: unknown) {
    if (e instanceof ApiError && e.hint === "signIn") {
      this.setSecret(TOKEN, "");
      new Notice(e.message);
      return;
    }
    if (!(e instanceof ApiError || e instanceof CompletionError)) console.error("Read My Draft", e);
    const text = e instanceof ApiError || e instanceof CompletionError ? e.message : "Something went wrong. Try again.";
    const body = createFragment((f) => {
      f.createDiv({ text });
      if (e instanceof ApiError && e.hint === "plans") f.createEl("a", { text: "See plans", href: `${SITE}/pricing` });
    });
    new Notice(body, 12000);
  }
}
