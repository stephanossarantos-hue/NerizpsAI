const $ = id => document.getElementById(id);
const KEY_NAME = "nerizps_gemini_key";
let history = [];
let busy = false;

function getKey(){ return sessionStorage.getItem(KEY_NAME) || ""; }
function updateKeyStatus(){
  $("keyStatus").textContent = getKey() ? "API key saved for this session" : "No API key saved";
  $("keyStatus").style.color = getKey() ? "#18794e" : "#687384";
}
$("saveKey").addEventListener("click", () => {
  const key = $("apiKey").value.trim();
  if (!key) { $("keyStatus").textContent = "Paste your API key first"; return; }
  sessionStorage.setItem(KEY_NAME, key);
  $("apiKey").value = "";
  updateKeyStatus();
});
$("toggleKey").addEventListener("click", () => {
  const field = $("apiKey");
  field.type = field.type === "password" ? "text" : "password";
  $("toggleKey").textContent = field.type === "password" ? "Show" : "Hide";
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
  try{
    const model = $("model").value;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const contents = [...history, {role:"user", parts:[{text:message}]}];
    const response = await fetch(url, {
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({
        systemInstruction:{parts:[{text:"You are NerizpsAI, a helpful coding assistant. Help users create original projects, especially Roblox Luau games. Explain where Roblox scripts belong when relevant. Provide clear code and explanations. Be safe, accurate, and honest."}]},
        contents,
        generationConfig:{temperature:0.7}
      })
    });
    const data = await response.json().catch(()=>({}));
    if (!response.ok){
      const detail = data?.error?.message || `Gemini API request failed (${response.status}).`;
      throw new Error(detail);
    }
    const answer = (data.candidates?.[0]?.content?.parts || []).map(p=>p.text || "").join("\n").trim();
    if (!answer) throw new Error("Gemini returned no text. Check the API key, model, or Google AI quota.");
    pending.remove();
    addMessage("assistant", answer);
    history.push({role:"user",parts:[{text:message}]},{role:"model",parts:[{text:answer}]});
    if (history.length > 24) history = history.slice(-24);
  }catch(error){
    pending.remove();
    addMessage("assistant", `Could not get a Gemini response: ${error.message}`, true);
  }finally{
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
