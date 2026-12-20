import { App, PluginSettingTab, requireApiVersion, Setting, type SettingDefinitionRender } from "obsidian";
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

type Row = SettingDefinitionRender & { render: (row: Setting) => void };

export class DraftSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: ReadMyDraftPlugin) { super(app, plugin); }

  /** Od Obsidiana 1.13: wiersze rysuje i indeksuje w wyszukiwarce sam Obsidian. */
  getSettingDefinitions(): Row[] {
    const { plugin } = this;
    const s = plugin.settings, save = () => void plugin.saveData(s);
    const rows: Row[] = [{
      name: "AI connection", desc: WHERE[s.source], aliases: ["OpenRouter", "API key", "Ollama", "LM Studio", "local model", "account"],
      render: (row) => void row.addDropdown((d) => d
        .addOptions({ iggy: "Iggy Research account", openrouter: "Own OpenRouter key", local: "Local model" })
        .setValue(s.source)
        .onChange((v) => { s.source = v as Source; save(); this.refresh(); })),
    }];
    if (s.source === "iggy") {
      const token = plugin.secret(TOKEN);
      rows.push({
        name: "Account", aliases: ["sign in", "sign out", "plan"],
        desc: token ? "Signed in." : "Free: 20 reads a month, shared with the Iggy Research app. No card needed.",
        render: (row) => this.account(row, token),
      });
    }
    if (s.source === "openrouter") rows.push({
      name: "OpenRouter key", desc: "Kept in Obsidian's secret storage on this device, not in your vault.",
      render: (row) => void row.addText((t) => {
        t.inputEl.type = "password";
        t.setPlaceholder("sk-or-…").setValue(plugin.secret(KEY)).onChange((v) => plugin.setSecret(KEY, v.trim()));
      }),
    }, {
      name: "Model", id: "openrouter-model",
      render: (row) => void row.addText((t) => t.setPlaceholder(DEFAULTS.openrouterModel).setValue(s.openrouterModel)
        .onChange((v) => { s.openrouterModel = v.trim() || DEFAULTS.openrouterModel; save(); })),
    });
    if (s.source === "local") rows.push({
      name: "Address", desc: "Ollama, LM Studio or any server with an OpenAI-compatible API.",
      render: (row) => void row.addText((t) => t.setPlaceholder(DEFAULTS.localUrl).setValue(s.localUrl)
        .onChange((v) => { s.localUrl = v.trim() || DEFAULTS.localUrl; save(); })),
    }, {
      name: "Model", id: "local-model",
      render: (row) => void row.addText((t) => t.setPlaceholder("Name as shown by your server").setValue(s.localModel)
        .onChange((v) => { s.localModel = v.trim(); save(); })),
    });
    return rows;
  }

  /** Obsidian starszy niż 1.13 nie zna getSettingDefinitions: te same wiersze rysujemy sami. */
  display(): void {
    this.containerEl.empty();
    for (const { name, desc, render } of this.getSettingDefinitions()) render(new Setting(this.containerEl).setName(name).setDesc(desc ?? ""));
  }

  private refresh() {
    if (requireApiVersion("1.13.0")) this.update();
    else this.display();
  }

  private account(row: Setting, token: string) {
    if (!token) {
      row.addButton((b) => b.setButtonText("Sign in").setCta().onClick(() => new SignInModal(this.app, this.plugin, () => this.refresh()).open()));
      return;
    }
    row.addButton((b) => b.setButtonText("Manage plan").onClick(() => window.open(`${SITE}/app`)))
      .addButton((b) => b.setButtonText("Sign out").setTooltip("On this device only").onClick(() => { this.plugin.setSecret(TOKEN, ""); this.refresh(); }));
    fetchUsage(token).then((u) => {
      row.setDesc(u.kind === "requests" ? `Free plan: ${u.used} of ${u.limit} AI requests used this month.` : `${u.tier === "pro" ? "Pro" : "Plus"} plan: ${u.percent}% of the AI limit used.`);
    }).catch((e: unknown) => {
      if (e instanceof ApiError && e.hint === "signIn") { this.plugin.setSecret(TOKEN, ""); this.refresh(); }
      else row.setDesc(`Signed in. ${e instanceof ApiError ? e.message : ""}`);
    });
  }
}
