const $ = id => document.getElementById(id);
const KEY_NAME = "nerizps_gemini_key";
let history = [];
let busy = false;

function getKey(){ return sessionStorage.getItem(KEY_NAME) || ""; }

function updateKeyStatus(){
  $("keyStatus").textContent = getKey() ? "API key saved for this session" : "No API key saved";
  $("keyStatus").style.color = getKey() ? "#18794e" : "#687384";
}

// Keep the saved key in the input box, masked as dots.
const savedKey = getKey();
if (savedKey) {
  $("apiKey").value = savedKey;
  $("apiKey").type = "password";
}

$("saveKey").addEventListener("click", () => {
  const key = $("apiKey").value.trim();
  if (!key) { $("keyStatus").textContent = "Paste your API key first"; return; }
  sessionStorage.setItem(KEY_NAME, key);
  $("apiKey").value = key;
  $("apiKey").type = "password";
  updateKeyStatus();
});

$("toggleKey").addEventListener("click", () => {
  if (!getKey()) { $("apiKey").focus(); return; }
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
  if (event.target === $("keyConfirm")) closeKeyConfirm();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !$("keyConfirm").hidden) closeKeyConfirm();
});
updateKeyStatus();

function addMessage(role, text, isError=false){
  const box = $("messages");
  const welcome = box.querySelector(".welcome");
  if (welcome) welcome.remove();
  const item = document.createElement("div");
  item.className = "message" + (isError ? " error" : "");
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

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function requestGemini(url, payload) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(payload)
      });
    } catch (error) {
      if (attempt === maxAttempts) {
        throw new Error("Network request failed. Check your internet connection and try again.");
      }
      await sleep(700 * attempt);
      continue;
    }

    const data = await response.json().catch(() => ({}));
    if (response.ok) return data;

    const detail = data?.error?.message || `Gemini API request failed (${response.status}).`;
    const status = data?.error?.status || "";

    // Temporary capacity/rate-limit errors can clear after a short pause.
    const temporary = response.status === 429 || response.status === 500 ||
      response.status === 502 || response.status === 503 || response.status === 504;

    if (temporary && attempt < maxAttempts) {
      const retryAfter = Number(response.headers.get("Retry-After"));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 10000)
        : 1000 * (2 ** (attempt - 1));
      await sleep(delay);
      continue;
    }

    if (response.status === 429 || response.status === 503 ||
        /high demand|overloaded|capacity/i.test(detail)) {
      throw new Error("Google's Gemini service is temporarily busy. Wait a little and try again. If it keeps happening, check your Google AI API quota and usage. (" + detail + ")");
    }
    if (response.status === 400 || response.status === 404) {
      throw new Error(detail + " Check that the selected model is available for your API key.");
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error(detail + " Check that your API key is valid and has Gemini API access.");
    }
    throw new Error(detail + (status ? ` [${status}]` : ""));
  }
}

async function sendMessage(event){
  event.preventDefault();
  if (busy) return;
  const prompt = $("prompt").value.trim();
  if (!prompt) return;
  const key = getKey();
  if (!key){
    addMessage("assistant", "Add your Gemini API key above, then press Save key.", true);
    $("apiKey").focus();
    return;
  }

  busy = true;
  $("send").disabled = true;
  $("prompt").value = "";
  addMessage("user", prompt);

  const language = $("language").value;
  const device = $("device").value;
  const message = `Target device: ${device}.\nPreferred code language: ${language}.\n\n${prompt}`;
  const pending = addMessage("assistant", "Thinking…");

  try {
    const model = $("model").value;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const contents = [...history, {role:"user", parts:[{text:message}]}];
    const data = await requestGemini(url, {
      systemInstruction: {
        parts: [{
          text: "You are NerizpsAI, a helpful coding assistant. Help users create original projects, especially Roblox Luau games. Explain where Roblox scripts belong when relevant. Provide clear code and explanations. Be safe, accurate, and honest."
        }]
      },
      contents
    });

    const answer = (data.candidates?.[0]?.content?.parts || [])
      .map(part => part.text || "")
      .join("\n")
      .trim();

    if (!answer) {
      const reason = data.promptFeedback?.blockReason;
      throw new Error(reason
        ? `Gemini did not generate a response (prompt blocked: ${reason}). Try rephrasing your request.`
        : "Gemini returned no text. Check the API key, model access, and Google AI quota.");
    }

    pending.remove();
    addMessage("assistant", answer);
    history.push(
      {role:"user", parts:[{text:message}]},
      {role:"model", parts:[{text:answer}]}
    );
    if (history.length > 24) history = history.slice(-24);
  } catch(error) {
    pending.remove();
    addMessage("assistant", `Could not get a Gemini response: ${error.message}`, true);
  } finally {
    busy = false;
    $("send").disabled = false;
    $("prompt").focus();
  }
}

$("chatForm").addEventListener("submit", sendMessage);
$("clearChat").addEventListener("click", () => {
  history = [];
  $("messages").innerHTML = '<div class="welcome">What do you want to build today?</div>';
});
