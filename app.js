const $ = id => document.getElementById(id);

const KEY_NAME = "nerizps_gemini_key";

let history = [];
let busy = false;

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

function getKey() {
  return sessionStorage.getItem(KEY_NAME) || "";
}

function updateKeyStatus() {
  const saved = Boolean(getKey());

  $("keyStatus").textContent = saved
    ? "● API key saved for this session"
    : "No API key saved";

  $("keyStatus").style.color = saved
    ? "#34d399"
    : "#94a3b8";
}

// Restore saved key for this browser session.
const savedKey = getKey();

if (savedKey) {
  $("apiKey").value = savedKey;
  $("apiKey").type = "password";
}

// Save API key.
$("saveKey").addEventListener("click", () => {
  const key = $("apiKey").value.trim();

  if (!key) {
    $("keyStatus").textContent = "Paste your API key first";
    $("keyStatus").style.color = "#fca5a5";
    return;
  }

  sessionStorage.setItem(KEY_NAME, key);

  $("apiKey").value = key;
  $("apiKey").type = "password";

  updateKeyStatus();
});

// Show API key confirmation.
$("toggleKey").addEventListener("click", () => {
  if (!getKey()) {
    $("apiKey").focus();
    return;
  }

  $("keyConfirm").hidden = false;
  $("confirmShowKey").focus();
});

function closeKeyConfirm() {
  $("keyConfirm").hidden = true;
  $("toggleKey").focus();
}

$("confirmShowKey").addEventListener("click", () => {
  $("apiKey").type = "text";
  closeKeyConfirm();
});

$("confirmHideKey").addEventListener("click", () => {
  $("apiKey").type = "password";
  closeKeyConfirm();
});

$("keyConfirm").addEventListener("click", event => {
  if (event.target === $("keyConfirm")) {
    closeKeyConfirm();
  }
});

document.addEventListener("keydown", event => {
  if (
    event.key === "Escape" &&
    !$("keyConfirm").hidden
  ) {
    closeKeyConfirm();
  }
});

updateKeyStatus();

// Convert display labels into valid Gemini API model IDs.
function normalizeModelId(rawModel) {
  const trimmed = (rawModel || "").trim();
  if (!trimmed) return "gemini-2.5-flash";

  const lower = trimmed.toLowerCase();
  if (lower === "gemini 2.5 flash") return "gemini-2.5-flash";
  if (lower === "gemini 2.5 pro") return "gemini-2.5-pro";

  return lower.replace(/\s+/g, "-");
}

// Add chat messages safely.
function addMessage(role, text, isError = false) {
  const box = $("messages");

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

// Gemini API request with automatic retries.
async function requestGemini(url, payload) {
  const maxAttempts = 4;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;

    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
    } catch (error) {
      if (attempt === maxAttempts) {
        throw new Error(
          "Network connection failed. Check your internet connection."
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
      `Gemini API request failed (${response.status}).`;

    // Temporary server errors.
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
        "Gemini servers are temporarily overloaded. " +
        "Four attempts failed. Please try again later. (" + detail + ")"
      );
    }

    // Rate limit or quota.
    if (response.status === 429) {
      throw new Error(
        "Gemini API rate limit or quota reached. " +
        "Check your Google AI Studio usage and quota. (" + detail + ")"
      );
    }

    // Invalid request or model.
    if (response.status === 400 || response.status === 404) {
      throw new Error(
        "Invalid request or unavailable Gemini model. " +
        "Check your model settings. (" + detail + ")"
      );
    }

    // API key or permissions.
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        "API key or permission problem. " +
        "Check your Google AI Studio API key. (" + detail + ")"
      );
    }

    throw new Error(`Gemini returned HTTP ${response.status}: ${detail}`);
  }

  throw new Error("Gemini request failed.");
}

// Send chat message.
async function sendMessage(event) {
  if (event) event.preventDefault();

  if (busy) return;

  const prompt = $("prompt").value.trim();
  if (!prompt) return;

  const key = getKey();

  if (!key) {
    addMessage(
      "assistant",
      "Add your Gemini API key above, then press Save key.",
      true
    );
    $("apiKey").focus();
    return;
  }

  busy = true;
  $("send").disabled = true;
  $("send").textContent = "Sending...";
  $("prompt").value = "";

  addMessage("user", prompt);

  const language = $("language").value;
  const device = $("device").value;

  const message =
    `Target device: ${device}.\n` +
    `Preferred code language: ${language}.\n\n` +
    prompt;

  const pending = addMessage("assistant", "Thinking...");

  try {
    const model = normalizeModelId($("model").value);

    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/` +
      `${encodeURIComponent(model)}:generateContent` +
      `?key=${encodeURIComponent(key)}`;

    const contents = [
      ...history,
      {
        role: "user",
        parts: [{ text: message }]
      }
    ];

    const data = await requestGemini(url, {
      systemInstruction: {
        parts: [
          {
            text:
              "You are NerizpsAI, a helpful coding assistant. " +
              "Help users create original projects, especially Roblox Luau games. " +
              "Explain where Roblox scripts belong when relevant. " +
              "Provide clear code and explanations. " +
              "Be safe, accurate, and honest."
          }
        ]
      },
      contents
    });

    const answer = (
      data.candidates?.[0]?.content?.parts || []
    )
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

    pending.remove();
    addMessage("assistant", answer);

    history.push(
      {
        role: "user",
        parts: [{ text: message }]
      },
      {
        role: "model",
        parts: [{ text: answer }]
      }
    );

    if (history.length > 24) {
      history = history.slice(-24);
    }
  } catch (error) {
    pending.remove();
    addMessage(
      "assistant",
      "Could not get a Gemini response: " + error.message,
      true
    );
  } finally {
    busy = false;
    $("send").disabled = false;
    $("send").textContent = "Send";
    $("prompt").focus();
  }
}

// Chat form submit & Enter-to-send shortcut.
$("chatForm").addEventListener("submit", sendMessage);

$("prompt").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

// New chat.
$("clearChat").addEventListener("click", () => {
  if (busy) return;

  history = [];

  $("messages").innerHTML =
    '<div class="welcome">' +
      '<div class="welcome-icon">✦</div>' +
      '<h2>What do you want to build today?</h2>' +
      '<p>Select your language and target device above, then describe your idea.</p>' +
    '</div>';
});
