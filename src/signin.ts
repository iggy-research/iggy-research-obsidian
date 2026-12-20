import { App, Modal, Setting } from "obsidian";
import { ApiError, requestCode, SITE, verifyCode } from "./api.ts";
import type ReadMyDraftPlugin from "./main.ts";
import { TOKEN } from "./settings.ts";

/** Logowanie kodem z e-maila (bez hasła). Konto powstaje przy pierwszym logowaniu. */
export class SignInModal extends Modal {
  private email = "";
  private busy = false;
  constructor(app: App, private readonly plugin: ReadMyDraftPlugin, private readonly done: () => void) { super(app); }

  onOpen() { this.askEmail(); }
  onClose() { this.contentEl.empty(); }

  private askEmail() {
    const { contentEl: el } = this;
    el.empty();
    this.setTitle("Sign in to read your draft");
    el.createEl("p", { text: "AI leaves 3 to 5 comments under your paragraphs and writes nothing for you. A free Iggy Research account gives you 20 reads a month." });
    el.createEl("p", { cls: "setting-item-description", text: "When you run the command, the open note is sent to iggy-research.com and to an AI provider. Iggy Research does not store it." });
    this.field("Email", "email", "you@example.com", this.email, "Send code", async (v) => {
      await requestCode(v);
      this.email = v;
      this.askCode();
    });
    const legal = el.createEl("p", { cls: "setting-item-description", text: "Signing in creates an account if you don't have one. " });
    legal.createEl("a", { text: "Terms", href: `${SITE}/terms` });
    legal.appendText(" · ");
    legal.createEl("a", { text: "Privacy", href: `${SITE}/privacy` });
    el.createEl("p", { cls: "setting-item-description", text: "Prefer your own OpenRouter key or a local model? Choose it in this plugin's settings. No account needed." });
  }

  private askCode() {
    const { contentEl: el } = this;
    el.empty();
    this.setTitle("Check your email");
    el.createEl("p", { text: `We sent a 6-digit code to ${this.email}.` });
    this.field("Code", "text", "123456", "", "Sign in", async (v) => {
      this.plugin.setSecret(TOKEN, await verifyCode(this.email, v.replace(/\s/g, "")));
      this.close();
      this.done();
    });
    new Setting(el).addButton((b) => b.setButtonText("Use another email").onClick(() => this.askEmail()));
  }

  /** Jedno pole z przyciskiem; Enter działa jak przycisk, błąd pokazuje się pod polem. */
  private field(name: string, type: string, placeholder: string, value: string, action: string, submit: (value: string) => Promise<void>) {
    let current = value;
    const run = async () => {
      if (this.busy || !current.trim()) return;
      this.busy = true;
      error.setText("");
      try { await submit(current.trim()); }
      catch (e) { error.setText(e instanceof ApiError ? e.message : "Something went wrong. Try again."); }
      finally { this.busy = false; }
    };
    new Setting(this.contentEl).setName(name)
      .addText((t) => {
        t.inputEl.type = type;
        if (type === "text") { t.inputEl.inputMode = "numeric"; t.inputEl.autocomplete = "one-time-code"; }
        t.setPlaceholder(placeholder).setValue(value).onChange((v) => { current = v; });
        t.inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); void run(); } });
        window.setTimeout(() => t.inputEl.focus());
      })
      .addButton((b) => b.setButtonText(action).setCta().onClick(() => void run()));
    const error = this.contentEl.createEl("p", { cls: "mod-warning", attr: { role: "alert" } });
  }
}
