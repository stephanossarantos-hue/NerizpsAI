const $ = id => document.getElementById(id);

const KEY_PREFIX = "nerizps_api_key_";
const LEGACY_GEMINI_KEY = "nerizps_gemini_key";

const PROVIDERS = {
  gemini: {
    label: "Gemini",
    defaultModel: "gemini-2.5-flash",
    models: [
      "gemini-2.5-flash",
      "gemini-2.5-pro",
      "gemini-2.0-flash"
    ]
  },
  groq: {
    label: "Groq",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    defaultModel: "llama-3.3-70b-versatile",
    models: [
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
      "openai/gpt-oss-120b"
    ]
  },
  grok: {
    label: "Grok (xAI)",
    endpoint: "https://api.x.ai/v1/chat/completions",
    defaultModel: "grok-3-mini",
    models: [
      "grok-3-mini",
      "grok-3"
    ]
  },
  openai: {
    label: "OpenAI",
    endpoint: "https://api.openai.com/v1/chat/completions",
    defaultModel: "gpt-4o-mini",
    models: [
      "gpt-4o-mini",
      "gpt-4.1-mini",
      "gpt-4o"
    ]
  }
};

let history = [];
let busy = false;

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

function detectProviderFromModel(rawModel) {
  const m = String(rawModel || "").trim().toLowerCase();
  if (!m) return null;
  if (m.startsWith("gemini") || m.includes("flash") || m.includes("pro")) return "gemini";
  if (m.includes("grok")) return "grok";
  if (
    m.includes("llama") ||
    m.includes("mixtral") ||
    m.includes("gemma") ||
    m.includes("qwen") ||
    m.startsWith("openai/gpt-oss")
  ) {
    return "groq";
  }
  if (m.startsWith("gpt-") || m.startsWith("o1") || m.startsWith("o3") || m.startsWith("o4")) {
    return "openai";
  }
  return null;
}

function getProviderId() {
  const providerEl = $("provider");
  if (providerEl) {
    const val = String(providerEl.value || "").trim().toLowerCase();
    if (PROVIDERS[val]) return val;
  }

  const inferred = detectProviderFromModel($("model")?.value);
  return inferred || "gemini";
}

function getStorageKey(providerId = getProviderId()) {
  return `${KEY_PREFIX}${providerId}`;
}

function getKey(providerId = getProviderId()) {
  const saved = sessionStorage.getItem(getStorageKey(providerId));
  if (saved) return saved;
  if (providerId === "gemini") {
    return sessionStorage.getItem(LEGACY_GEMINI_KEY) || "";
  }
  return "";
}

function setKey(providerId, key) {
  sessionStorage.setItem(getStorageKey(providerId), key);
  if (providerId === "gemini") {
    sessionStorage.setItem(LEGACY_GEMINI_KEY, key);
  }
}

function updateKeyStatus() {
  const statusEl = $("keyStatus");
  if (!statusEl) return;

  const providerId = getProviderId();
  const providerLabel = PROVIDERS[providerId]?.label || "AI";
  const saved = Boolean(getKey(providerId));

  statusEl.textContent = saved
    ? `● ${providerLabel} API key saved for this session`
    : `No ${providerLabel} API key saved`;

  statusEl.style.color = saved
    ? "#34d399"
    : "#94a3b8";
}

function syncApiKeyInput() {
  const apiKeyEl = $("apiKey");
  if (!apiKeyEl) return;

  const savedKey = getKey(getProviderId());
  apiKeyEl.value = savedKey;
  apiKeyEl.type = "password";
  updateKeyStatus();
}

// Restore saved key for current provider in this browser session.
syncApiKeyInput();

if ($("provider")) {
  $("provider").addEventListener("change", () => {
    const providerId = getProviderId();
    const modelEl = $("model");
    if (modelEl && modelEl.tagName === "SELECT") {
      const models = PROVIDERS[providerId]?.models || [];
      if (models.length > 0 && !models.includes(modelEl.value)) {
        modelEl.value = models[0];
      }
    }
    syncApiKeyInput();
  });
}

// Save API key.
if ($("saveKey")) {
  $("saveKey").addEventListener("click", () => {
    const apiKeyEl = $("apiKey");
    const statusEl = $("keyStatus");
    const providerId = getProviderId();
    const providerLabel = PROVIDERS[providerId]?.label || "AI";
    const key = (apiKeyEl?.value || "").trim();

    if (!key) {
      if (statusEl) {
        statusEl.textContent = `Enter your ${providerLabel} API key first`;
        statusEl.style.color = "#fca5a5";
      }
      return;
    }

    setKey(providerId, key);

    if (apiKeyEl) {
      apiKeyEl.value = key;
      apiKeyEl.type = "password";
    }

    updateKeyStatus();
  });
}

function closeKeyConfirm() {
  const modal = $("keyConfirm");
  const toggleBtn = $("toggleKey");
  if (modal) modal.hidden = true;
  if (toggleBtn) toggleBtn.focus();
}

// Show API key confirmation.
if ($("toggleKey")) {
  $("toggleKey").addEventListener("click", () => {
    const apiKeyEl = $("apiKey");
    const modal = $("keyConfirm");

    if (!getKey()) {
      apiKeyEl?.focus();
      return;
    }

    if (modal) {
      modal.hidden = false;
      $("confirmShowKey")?.focus();
    } else if (apiKeyEl) {
      apiKeyEl.type = apiKeyEl.type === "password" ? "text" : "password";
    }
  });
}

if ($("confirmShowKey")) {
  $("confirmShowKey").addEventListener("click", () => {
    if ($("apiKey")) $("apiKey").type = "text";
    closeKeyConfirm();
  });
}

if ($("confirmHideKey")) {
  $("confirmHideKey").addEventListener("click", () => {
    if ($("apiKey")) $("apiKey").type = "password";
    closeKeyConfirm();
  });
}

if ($("keyConfirm")) {
  $("keyConfirm").addEventListener("click", event => {
    if (event.target === $("keyConfirm")) {
      closeKeyConfirm();
    }
  });
}

document.addEventListener("keydown", event => {
  const modal = $("keyConfirm");
  if (event.key === "Escape" && modal && !modal.hidden) {
    closeKeyConfirm();
  }
});

// Convert display labels or shorthand into valid model IDs.
function normalizeModelId(rawModel, providerId = getProviderId()) {
  const trimmed = (rawModel || "").trim();
  const config = PROVIDERS[providerId] || PROVIDERS.gemini;

  if (!trimmed) {
    return config.defaultModel;
  }

  const lower = trimmed.toLowerCase();

  if (providerId === "gemini") {
    if (lower === "gemini 2.5 flash" || lower === "gemini 3.8 flash") return "gemini-2.5-flash";
    if (lower === "gemini 2.5 pro") return "gemini-2.5-pro";
    if (lower === "gemini 2.0 flash") return "gemini-2.0-flash";
    return lower.replace(/\s+/g, "-");
  }

  if (providerId === "groq") {
    if (lower === "llama 3.3 70b" || lower === "llama-3.3-70b") return "llama-3.3-70b-versatile";
    if (lower === "llama 3.1 8b" || lower === "llama-3.1-8b") return "llama-3.1-8b-instant";
    return trimmed;
  }

  if (providerId === "grok") {
    if (lower === "grok 3 mini") return "grok-3-mini";
    if (lower === "grok 3") return "grok-3";
    return trimmed;
  }

  return trimmed;
}

// Add chat messages safely.
function addMessage(role, text, isError = false) {
  const box = $("messages");
  if (!box) return null;

  const welcome = box.querySelector(".welcome");
  if (welcome) {
    welcome.remove();
  }

  const item = document.createElement("div");
  item.className = `message ${role}${isError ? " error" : ""}`;

  const label = document.createElement("div");
  label.className = "role";
  label.textContent = role === "user" ? "You" : "NerizpsAI";

  const body = document.createElement("div");
  body.textContent = text;

  item.append(label, body);
  box.append(item);

  box.scrollTop = box.scrollHeight;

  return item;
}

function buildSystemInstruction(language, device) {
  const lang = String(language || "Original").trim();
  const target = String(device || "Mobile / Laptop / PC").trim();
  const isOriginal =
    !lang ||
    ["original", "plain text", "text", "auto", "auto-detect"].includes(lang.toLowerCase());

  const modeLine = isOriginal
    ? "Use natural, original plain text. Do not force code blocks unless code is requested."
    : `Preferred code/output language: ${lang}.`;

  return (
    "You are NerizpsAI, a helpful assistant. " +
    `Target device: ${target}. ` +
    `${modeLine} ` +
    "Help users build original projects, including Roblox Luau scripts when requested. " +
    "Explain where scripts belong when relevant. " +
    "Be safe, accurate, and honest."
  );
}

// API request with automatic retries for transient server errors.
async function requestApi(url, fetchOptions, providerLabel) {
  const maxAttempts = 4;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;

    try {
      response = await fetch(url, fetchOptions);
    } catch (error) {
      if (attempt === maxAttempts) {
        throw new Error(
          `Network or CORS error reaching ${providerLabel}. Check your connection or endpoint access.`
        );
      }

      await sleep(1500 * attempt);
      continue;
    }

    const data = await response.json().catch(() => ({}));

    if (response.ok) {
      return data;
    }

    const detail =
      data?.error?.message ||
      `${providerLabel} API request failed (${response.status}).`;

    if ([500, 502, 503, 504].includes(response.status)) {
      if (attempt < maxAttempts) {
        const retryAfter = Number(response.headers.get("Retry-After"));
        const delay =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 30000)
            : 2000 * Math.pow(2, attempt - 1);

        await sleep(delay + Math.random() * 1000);
        continue;
      }

      throw new Error(
        `${providerLabel} servers are temporarily overloaded. ` +
        `Four attempts failed. Please try again later. (${detail})`
      );
    }

    if (response.status === 429) {
      throw new Error(
        `${providerLabel} API rate limit or quota reached. ` +
        `Check your usage and quota. (${detail})`
      );
    }

    if (response.status === 400 || response.status === 404) {
      throw new Error(
        `Invalid request or unavailable ${providerLabel} model. ` +
        `Check your model settings. (${detail})`
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `API key or permission problem for ${providerLabel}. ` +
        `Check your API key. (${detail})`
      );
    }

    throw new Error(`${providerLabel} returned HTTP ${response.status}: ${detail}`);
  }

  throw new Error(`${providerLabel} request failed.`);
}

async function sendGemini({ key, model, systemInstruction, formattedMessage }) {
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/` +
    `${encodeURIComponent(model)}:generateContent` +
    `?key=${encodeURIComponent(key)}`;

  const contents = [
    ...history.map(entry => ({
      role: entry.role === "assistant" ? "model" : "user",
      parts: [{ text: entry.content }]
    })),
    {
      role: "user",
      parts: [{ text: formattedMessage }]
    }
  ];

  const data = await requestApi(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        contents
      })
    },
    "Gemini"
  );

  const answer = (data.candidates?.[0]?.content?.parts || [])
    .map(part => part.text || "")
    .join("\n")
    .trim();

  if (!answer) {
    const reason = data.promptFeedback?.blockReason;
    throw new Error(
      reason
        ? `Gemini blocked this prompt: ${reason}. Try rephrasing it.`
        : "Gemini returned an empty response. Check model access and API usage."
    );
  }

  return answer;
}

async function sendOpenAICompatible({ providerId, key, model, systemInstruction, formattedMessage }) {
  const config = PROVIDERS[providerId];
  const label = config?.label || providerId;
  const endpoint = config?.endpoint;

  if (!endpoint) {
    throw new Error(`Missing endpoint for ${label}.`);
  }

  const messages = [
    { role: "system", content: systemInstruction },
    ...history.map(entry => ({
      role: entry.role === "assistant" ? "assistant" : "user",
      content: entry.content
    })),
    { role: "user", content: formattedMessage }
  ];

  const data = await requestApi(
    endpoint,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${key}`
      },
      body: JSON.stringify({
        model,
        messages
      })
    },
    label
  );

  const answer = String(data?.choices?.[0]?.message?.content || "").trim();
  if (!answer) {
    throw new Error(`${label} returned an empty response.`);
  }

  return answer;
}

// Send chat message.
async function sendMessage(event) {
  if (event) event.preventDefault();
  if (busy) return;

  const promptEl = $("prompt");
  const sendBtn = $("send");
  const prompt = (promptEl?.value || "").trim();
  if (!prompt) return;

  const providerId = getProviderId();
  const providerLabel = PROVIDERS[providerId]?.label || "AI";
  const key = getKey(providerId);

  if (!key) {
    addMessage(
      "assistant",
      `Enter your ${providerLabel} API key above, then press Save key.`,
      true
    );
    $("apiKey")?.focus();
    return;
  }

  busy = true;
  if (sendBtn) {
    sendBtn.disabled = true;
    sendBtn.textContent = "Sending...";
  }
  if (promptEl) {
    promptEl.value = "";
  }

  addMessage("user", prompt);

  const language = $("language")?.value || "Original";
  const device = $("device")?.value || "Mobile / Laptop / PC";
  const model = normalizeModelId($("model")?.value, providerId);

  const formattedMessage =
    `Target device: ${device}.\n` +
    `Mode / Language: ${language}.\n\n` +
    prompt;

  const systemInstruction = buildSystemInstruction(language, device);
  const pending = addMessage("assistant", "Thinking...");

  try {
    const answer =
      providerId === "gemini"
        ? await sendGemini({ key, model, systemInstruction, formattedMessage })
        : await sendOpenAICompatible({
            providerId,
            key,
            model,
            systemInstruction,
            formattedMessage
          });

    pending?.remove();
    addMessage("assistant", answer);

    history.push(
      { role: "user", content: formattedMessage },
      { role: "assistant", content: answer }
    );

    if (history.length > 24) {
      history = history.slice(-24);
    }
  } catch (error) {
    pending?.remove();
    addMessage(
      "assistant",
      `Could not get a ${providerLabel} response: ${error.message}`,
      true
    );
  } finally {
    busy = false;
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.textContent = "Send";
    }
    promptEl?.focus();
  }
}

// Chat form submit & Enter-to-send shortcut.
if ($("chatForm")) {
  $("chatForm").addEventListener("submit", sendMessage);
}

if ($("prompt")) {
  $("prompt").addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });
}

// New chat.
if ($("clearChat")) {
  $("clearChat").addEventListener("click", () => {
    if (busy) return;

    history = [];

    const messagesEl = $("messages");
    if (messagesEl) {
      messagesEl.innerHTML =
        '<div class="welcome">' +
          '<div class="welcome-icon">✦</div>' +
          '<h2>What do you want to build today?</h2>' +
          '<p>Select your provider, model, mode, and target device above, then describe your idea.</p>' +
        '</div>';
    }
  });
}
