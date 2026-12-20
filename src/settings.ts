import { App, PluginSettingTab, Setting } from "obsidian";
import { ApiError, fetchUsage, SITE } from "./api.ts";
import type ReadMyDraftPlugin from "./main.ts";
import { SignInModal } from "./signin.ts";

export type Source = "iggy" | "openrouter" | "local";
export interface Settings { source: Source; openrouterModel: string; localUrl: string; localModel: string }
export const DEFAULTS: Settings = {
  source: "iggy", openrouterModel: "anthropic/claude-sonnet-5.5", localUrl: "http://localhost:11434/v1", localModel: "",
};
export type Connection =
  | { type: "iggy"; token: string }
  | { type: "openrouter"; key: string; model: string }
  | { type: "local"; url: string; model: string };

/** Nazwy w magazynie sekretów Obsidiana: token i klucz nie trafiają do data.json, więc nie synchronizują się z biblioteką. */
export const TOKEN = "read-my-draft-token", KEY = "read-my-draft-openrouter-key";

const WHERE: Record<Source, string> = {
  iggy: "Your draft goes to iggy-research.com and from there to the AI provider through OpenRouter. Iggy Research does not store it.",
  openrouter: "Your draft goes straight to OpenRouter with your own key. Nothing goes to Iggy Research.",
  local: "Your draft goes only to the address below.",
};

export class DraftSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: ReadMyDraftPlugin) { super(app, plugin); }

  display(): void {
    const { containerEl: el, plugin } = this;
    const s = plugin.settings, save = () => void plugin.saveData(s);
    el.empty();

    new Setting(el).setName("AI connection").setDesc(WHERE[s.source]).addDropdown((d) => d
      .addOptions({ iggy: "Iggy Research account", openrouter: "Own OpenRouter key", local: "Local model" })
      .setValue(s.source)
      .onChange((v) => { s.source = v as Source; save(); this.display(); }));

    if (s.source === "iggy") this.account(el);
    if (s.source === "openrouter") {
      new Setting(el).setName("OpenRouter key").setDesc("Kept in Obsidian's secret storage on this device, not in your vault.").addText((t) => {
        t.inputEl.type = "password";
        t.setPlaceholder("sk-or-…").setValue(plugin.secret(KEY)).onChange((v) => plugin.setSecret(KEY, v.trim()));
      });
      new Setting(el).setName("Model").addText((t) => t.setPlaceholder(DEFAULTS.openrouterModel).setValue(s.openrouterModel)
        .onChange((v) => { s.openrouterModel = v.trim() || DEFAULTS.openrouterModel; save(); }));
    }
    if (s.source === "local") {
      new Setting(el).setName("Address").setDesc("Ollama, LM Studio or any server with an OpenAI-compatible API.")
        .addText((t) => t.setPlaceholder(DEFAULTS.localUrl).setValue(s.localUrl).onChange((v) => { s.localUrl = v.trim() || DEFAULTS.localUrl; save(); }));
      new Setting(el).setName("Model").addText((t) => t.setPlaceholder("Name as shown by your server").setValue(s.localModel)
        .onChange((v) => { s.localModel = v.trim(); save(); }));
    }
  }

  private account(el: HTMLElement) {
    const token = this.plugin.secret(TOKEN);
    const row = new Setting(el).setName("Account");
    if (!token) {
      row.setDesc("Free: 20 reads a month, shared with the Iggy Research app. No card needed.")
        .addButton((b) => b.setButtonText("Sign in").setCta().onClick(() => new SignInModal(this.app, this.plugin, () => this.display()).open()));
      return;
    }
    row.setDesc("Signed in.")
      .addButton((b) => b.setButtonText("Manage plan").onClick(() => window.open(`${SITE}/app`)))
      .addButton((b) => b.setButtonText("Sign out").setTooltip("On this device only").onClick(() => { this.plugin.setSecret(TOKEN, ""); this.display(); }));
    fetchUsage(token).then((u) => {
      row.setDesc(u.kind === "requests" ? `Free plan: ${u.used} of ${u.limit} AI requests used this month.` : `${u.tier === "pro" ? "Pro" : "Plus"} plan: ${u.percent}% of the AI limit used.`);
    }).catch((e: unknown) => {
      if (e instanceof ApiError && e.hint === "signIn") { this.plugin.setSecret(TOKEN, ""); this.display(); }
      else row.setDesc(`Signed in. ${e instanceof ApiError ? e.message : ""}`);
    });
  }
}
