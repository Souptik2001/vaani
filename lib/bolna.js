import template from "../agent/vaani-agent.json" with { type: "json" };

export const languages = Object.fromEntries(
  Object.entries(template.languages).map(([code, entry]) => [code, entry.label]),
);
export const defaultProfile = {
  assistant: "Tara",
  primary: "en",
  languages: Object.keys(languages),
};

export function validName(value, max) {
  return typeof value === "string" && value.trim() &&
    value.length <= max && !/[{}\p{Cc}]/u.test(value);
}

export function profileFrom({ assistant, primary, languages: selected }) {
  if (!validName(assistant, 40) || !Array.isArray(selected) ||
      !selected.includes(primary) || selected.length > Object.keys(languages).length ||
      !selected.every(code => typeof code === "string" && Object.hasOwn(languages, code)))
    return null;
  return {
    assistant: assistant.trim(),
    primary,
    languages: Object.keys(languages).filter(code => selected.includes(code)),
  };
}

// Substitute values in individual strings once. Preserve Bolna's {execution_id}.
function render(text, values) {
  return text.replace(/{{(\w+)}}/g, (_, name) => {
    if (!Object.hasOwn(values, name)) throw Error("Unknown template field");
    return values[name];
  });
}

function apiTools(relay, relay_key) {
  const api = structuredClone(template.task.tools_config.api_tools);
  const shop = api.tools_params.shop;
  shop.url = render(shop.url, { relay });
  shop.api_token = render(shop.api_token, { relay_key });
  return api;
}

// Agent Studio's manual editor combines the function and its HTTP settings.
export function tool(base, key) {
  const api = apiTools(base, key);
  return { ...api.tools[0], value: api.tools_params.shop };
}

export function buildAgent(store, profile, relay, key = "{{relay_key}}") {
  const { primary, assistant, languages: selected } = profile;
  const values = { store, assistant };
  const base = render(template.system_prompt.join("\n"), values);
  const task = structuredClone(template.task);
  const tools = task.tools_config;
  const entries = {};
  for (const code of selected) {
    const language = template.languages[code];
    const synthesizer = structuredClone(tools.synthesizer);
    synthesizer.provider_config.language = code;
    entries[code] = {
      agent_name: assistant,
      transcriber: { language: code },
      synthesizer,
      welcome_message: render(language.welcome_message, values),
      system_prompt: base + "\n" + language.instruction,
    };
  }
  const first = entries[primary];
  tools.transcriber.language = primary;
  tools.synthesizer = first.synthesizer;
  if (selected.length > 1) {
    tools.multilingual_config = {
      enabled: true,
      active_language: primary,
      language_switch_trigger: "requested_or_auto_detected",
      languages: entries,
    };
  }
  relay ||= "https://relay.example.invalid";
  tools.api_tools = apiTools(relay, key);
  return {
    agent_config: {
      agent_name: template.agent_name,
      agent_welcome_message: first.welcome_message,
      webhook_url: render(template.webhook_url, { relay }),
      tasks: [task],
    },
    agent_prompts: { task_1: { system_prompt: first.system_prompt } },
  };
}
