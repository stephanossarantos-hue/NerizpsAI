const $ = id => document.getElementById(id);

const KEY_PREFIX = "nerizps_api_key_";
const LEGACY_GEMINI_KEY = "nerizps_gemini_key";
const CHATS_STORAGE_KEY = "nerizps_saved_chats_v1";
const ACTIVE_CHAT_KEY = "nerizps_active_chat_id_v1";
const GOOGLE_USER_KEY = "nerizps_google_user_v1";
const SAVED_ACCOUNTS_KEY = "nerizps_google_accounts_v1";
const PROFILE_CUSTOM_KEY = "nerizps_profile_custom_v1";
const LIVE_THEME_KEY = "nerizps_live_theme_v1";

// Change this to whatever name you want for your assistant.
const BOT_NAME = "NerizpsAI";
const VERIFY_SENDER_EMAIL = "steveostefanos@gmail.com";

// Point this to your Cloudflare Worker / backend that sends and verifies email codes.
const VERIFY_API_URL = "https://wild-forest-73d4.stephanossarantos.workers.dev";

const CREATOR_ATTRIBUTION = "Nerizps from https://youtube.com/@Nerizps";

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

let savedChats = [];
let activeChatId = null;
let history = [];
let busy = false;
let pendingVerificationEmail = "";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/* --- Live Theme Management --- */
function applyLiveTheme(themeName) {
  const validThemes = ["aurora", "sunset", "emerald", "ocean", "none"];
  const chosen = validThemes.includes(themeName) ? themeName : "aurora";
  document.body.setAttribute("data-live-theme", chosen);
  localStorage.setItem(LIVE_THEME_KEY, chosen);

  const selectEl = $("liveThemeSelect");
  if (selectEl && selectEl.value !== chosen) {
    selectEl.value = chosen;
  }
}

function initLiveTheme() {
  const savedTheme = localStorage.getItem(LIVE_THEME_KEY) || "aurora";
  applyLiveTheme(savedTheme);

  const selectEl = $("liveThemeSelect");
  if (selectEl) {
    selectEl.addEventListener("change", () => {
      applyLiveTheme(selectEl.value);
    });
  }
}

/* --- Profile & Account State --- */
function getCustomProfile() {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_CUSTOM_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveCustomProfile(partial) {
  const current = getCustomProfile();
  const next = { ...current, ...partial };
  localStorage.setItem(PROFILE_CUSTOM_KEY, JSON.stringify(next));
  return next;
}

function getEffectiveProfile() {
  const signedIn = getSignedInUser();
  const custom = getCustomProfile();
  const name =
    (custom.name || "").trim() ||
    (signedIn?.name || "").trim() ||
    (signedIn?.email ? signedIn.email.split("@")[0] : "") ||
    "Guest";

  return {
    name,
    email: signedIn?.email || "",
    avatarDataUrl: custom.avatarDataUrl || signedIn?.avatarDataUrl || "",
    isSignedIn: Boolean(signedIn?.email)
  };
}

function getSignedInUser() {
  try {
    return JSON.parse(sessionStorage.getItem(GOOGLE_USER_KEY) || "null");
  } catch {
    return null;
  }
}

function getKnownAccounts() {
  try {
    const list = JSON.parse(localStorage.getItem(SAVED_ACCOUNTS_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function getAvatarInitials(user) {
  const label = (user?.name || user?.email || "?").trim();
  const parts = label.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return label.slice(0, 2).toUpperCase() || "?";
}

function getAvatarColor(seed = "") {
  const palette = ["#2563eb", "#059669", "#d97706", "#dc2626", "#7c3aed", "#0891b2"];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

function createProfileAvatar(user, size = 32) {
  const avatar = document.createElement("span");
  avatar.className = "profile-icon";
  avatar.setAttribute("aria-hidden", "true");
  avatar.style.width = `${size}px`;
  avatar.style.height = `${size}px`;
  avatar.style.minWidth = `${size}px`;
  avatar.style.fontWeight = "700";
  avatar.style.fontSize = `${Math.max(10, Math.round(size * 0.38))}px`;
  avatar.style.lineHeight = "1";
  avatar.style.userSelect = "none";

  if (user?.avatarDataUrl) {
    const img = document.createElement("img");
    img.src = user.avatarDataUrl;
    img.alt = user.name || "Profile picture";
    avatar.append(img);
    return avatar;
  }

  if (!user || (!user.email && (!user.name || user.name === "Guest"))) {
    avatar.style.background = "#334155";
    avatar.style.color = "#cbd5e1";
    avatar.textContent = "G";
    return avatar;
  }

  avatar.style.background = getAvatarColor((user.email || user.name || "").toLowerCase());
  avatar.style.color = "#ffffff";
  avatar.textContent = getAvatarInitials(user);
  return avatar;
}

function renderProfileIcon() {
  const profile = getEffectiveProfile();
  const tooltip = profile.isSignedIn ? `${profile.name} (${profile.email})` : profile.name;

  const settingsSlot = $("profileIcon");
  if (settingsSlot) {
    settingsSlot.innerHTML = "";
    settingsSlot.append(createProfileAvatar(profile, 34));
    settingsSlot.title = tooltip;
  }

  const navSlot = $("navProfileIcon");
  if (navSlot) {
    navSlot.innerHTML = "";
    navSlot.append(createProfileAvatar(profile, 20));
  }

  const largeSlot = $("profileLargeIcon");
  if (largeSlot) {
    largeSlot.innerHTML = "";
    largeSlot.append(createProfileAvatar(profile, 58));
  }

  const nameTitle = $("profileDisplayNameTitle");
  if (nameTitle) {
    nameTitle.textContent = profile.name;
  }

  const emailSub = $("profileDisplayEmailSub");
  if (emailSub) {
    emailSub.textContent = profile.isSignedIn ? profile.email : "Local Guest Profile";
  }

  const nameInput = $("profileNameInput");
  if (nameInput && document.activeElement !== nameInput) {
    nameInput.value = profile.name === "Guest" ? "" : profile.name;
  }

  const removeBtn = $("removeProfilePhotoBtn");
  if (removeBtn) {
    removeBtn.hidden = !profile.avatarDataUrl;
  }

  const profileSignOutBtn = $("profileSignOutBtn");
  if (profileSignOutBtn) {
    profileSignOutBtn.hidden = !profile.isSignedIn;
  }
}

function processGalleryImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image format."));
      img.onload = () => {
        const size = 200;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.84));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function initProfileControls() {
  const photoInput = $("profilePhotoInput");
  const removePhotoBtn = $("removeProfilePhotoBtn");
  const saveProfileBtn = $("saveProfileBtn");
  const nameInput = $("profileNameInput");
  const feedbackEl = $("profileSaveFeedback");
  const switchAccBtn = $("profileSwitchAccountBtn");
  const signOutBtn = $("profileSignOutBtn");

  function setProfileFeedback(msg, isError = false) {
    if (!feedbackEl) return;
    feedbackEl.textContent = msg;
    feedbackEl.style.color = isError ? "#ff6961" : "#34d399";
  }

  if (photoInput) {
    photoInput.addEventListener("change", async () => {
      const file = photoInput.files?.[0];
      if (!file) return;

      try {
        setProfileFeedback("Updating profile picture...");
        const avatarDataUrl = await processGalleryImage(file);
        saveCustomProfile({ avatarDataUrl });

        const signedIn = getSignedInUser();
        if (signedIn) {
          const updatedUser = { ...signedIn, avatarDataUrl };
          sessionStorage.setItem(GOOGLE_USER_KEY, JSON.stringify(updatedUser));
          rememberAccount(updatedUser);
        }

        renderAuthUI();
        setProfileFeedback("Profile picture updated!");
      } catch (err) {
        setProfileFeedback(err.message || "Failed to load image.", true);
      } finally {
        photoInput.value = "";
      }
    });
  }

  if (removePhotoBtn) {
    removePhotoBtn.addEventListener("click", () => {
      saveCustomProfile({ avatarDataUrl: "" });
      const signedIn = getSignedInUser();
      if (signedIn) {
        const updatedUser = { ...signedIn, avatarDataUrl: "" };
        sessionStorage.setItem(GOOGLE_USER_KEY, JSON.stringify(updatedUser));
        rememberAccount(updatedUser);
      }
      renderAuthUI();
      setProfileFeedback("Profile picture removed.");
    });
  }

  if (saveProfileBtn) {
    saveProfileBtn.addEventListener("click", () => {
      const newName = (nameInput?.value || "").trim();
      saveCustomProfile({ name: newName });

      const signedIn = getSignedInUser();
      if (signedIn && newName) {
        const updatedUser = { ...signedIn, name: newName };
        sessionStorage.setItem(GOOGLE_USER_KEY, JSON.stringify(updatedUser));
        rememberAccount(updatedUser);
      }

      renderAuthUI();
      setProfileFeedback(newName ? `Display name saved as "${newName}".` : "Display name reset.");
    });
  }

  if (switchAccBtn) {
    switchAccBtn.addEventListener("click", openAccountPopup);
  }

  if (signOutBtn) {
    signOutBtn.addEventListener("click", () => {
      setSignedInUser(null);
      setProfileFeedback("Signed out of email account.");
    });
  }
}

function rememberAccount(user) {
  if (!user || !user.email) return;
  const list = getKnownAccounts();
  const key = user.email.trim().toLowerCase();
  const existing = list.find(item => (item.email || "").trim().toLowerCase() === key);
  const filtered = list.filter(item => (item.email || "").trim().toLowerCase() !== key);
  filtered.unshift({
    name: user.name || existing?.name || user.email.split("@")[0],
    email: user.email.trim(),
    avatarDataUrl: user.avatarDataUrl !== undefined ? user.avatarDataUrl : (existing?.avatarDataUrl || ""),
    verified: true
  });
  localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(filtered.slice(0, 8)));
}

function setSignedInUser(user) {
  if (user && user.email) {
    const custom = getCustomProfile();
    const mergedUser = {
      ...user,
      name: (custom.name || "").trim() || user.name || user.email.split("@")[0],
      avatarDataUrl: custom.avatarDataUrl || user.avatarDataUrl || ""
    };
    sessionStorage.setItem(GOOGLE_USER_KEY, JSON.stringify(mergedUser));
    rememberAccount(mergedUser);
  } else {
    sessionStorage.removeItem(GOOGLE_USER_KEY);
  }
  renderAuthUI();
}

function setVerifyFeedback(message, isError = false) {
  const el = $("verifyFeedback");
  if (!el) return;
  el.textContent = message;
  el.style.color = isError ? "#ff6961" : "#34d399";
}

function ensureAccountPopupForm() {
  const popupCard = document.querySelector(".bottom-mini-popup");
  if (!popupCard || $("emailVerifyBox")) return;

  const gsiSlot = $("googleSignInBtn");
  if (gsiSlot) gsiSlot.innerHTML = "";

  const box = document.createElement("div");
  box.id = "emailVerifyBox";
  box.style.display = "flex";
  box.style.flexDirection = "column";
  box.style.gap = "8px";
  box.style.marginTop = "4px";

  const senderNote = document.createElement("small");
  senderNote.className = "status-text";
  senderNote.style.color = "#94a3b8";
  senderNote.textContent = `Sender: ${VERIFY_SENDER_EMAIL}`;

  const nameInput = document.createElement("input");
  nameInput.id = "verifyAccountName";
  nameInput.type = "text";
  nameInput.placeholder = "Your name (optional)";

  const emailRow = document.createElement("div");
  emailRow.style.display = "flex";
  emailRow.style.gap = "6px";

  const emailInput = document.createElement("input");
  emailInput.id = "verifyEmailInput";
  emailInput.type = "email";
  emailInput.placeholder = "Enter your email...";

  const sendCodeBtn = document.createElement("button");
  sendCodeBtn.id = "sendVerifyCodeBtn";
  sendCodeBtn.type = "button";
  sendCodeBtn.className = "primary-btn";
  sendCodeBtn.style.minHeight = "38px";
  sendCodeBtn.textContent = "Send code";

  emailRow.append(emailInput, sendCodeBtn);

  const codeRow = document.createElement("div");
  codeRow.id = "verifyCodeRow";
  codeRow.style.display = "none";
  codeRow.style.gap = "6px";

  const codeInput = document.createElement("input");
  codeInput.id = "verifyCodeInput";
  codeInput.type = "text";
  codeInput.inputMode = "numeric";
  codeInput.placeholder = "Enter verification code";

  const confirmCodeBtn = document.createElement("button");
  confirmCodeBtn.id = "confirmVerifyCodeBtn";
  confirmCodeBtn.type = "button";
  confirmCodeBtn.className = "primary-btn";
  confirmCodeBtn.style.minHeight = "38px";
  confirmCodeBtn.textContent = "Verify";

  codeRow.append(codeInput, confirmCodeBtn);

  const feedback = document.createElement("small");
  feedback.id = "verifyFeedback";
  feedback.className = "status-text";
  feedback.style.color = "#94a3b8";

  box.append(senderNote, nameInput, emailRow, codeRow, feedback);

  if (gsiSlot) {
    popupCard.insertBefore(box, gsiSlot);
  } else {
    popupCard.append(box);
  }

  sendCodeBtn.addEventListener("click", async () => {
    const email = emailInput.value.trim();
    if (!email || !email.includes("@")) {
      setVerifyFeedback("Enter a valid email address first.", true);
      emailInput.focus();
      return;
    }

    if (!VERIFY_API_URL) {
      setVerifyFeedback("Missing VERIFY_API_URL endpoint.", true);
      return;
    }

    sendCodeBtn.disabled = true;
    sendCodeBtn.textContent = "Sending...";
    setVerifyFeedback("Sending verification code...");

    try {
      const res = await fetch(`${VERIFY_API_URL.replace(/\/+$/, "")}/send-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          sender: VERIFY_SENDER_EMAIL
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        throw new Error(data?.error || `Could not send code (${res.status}).`);
      }

      pendingVerificationEmail = email;
      codeRow.style.display = "flex";
      codeInput.focus();
      setVerifyFeedback(`Code sent to ${email}. Check your inbox or spam folder.`);
    } catch (err) {
      setVerifyFeedback(err.message || "Failed to send verification code.", true);
    } finally {
      sendCodeBtn.disabled = false;
      sendCodeBtn.textContent = "Send code";
    }
  });

  confirmCodeBtn.addEventListener("click", async () => {
    const code = codeInput.value.trim();
    const email = (pendingVerificationEmail || emailInput.value || "").trim();
    const displayName = (nameInput.value || "").trim() || email.split("@")[0];

    if (!email || !code) {
      setVerifyFeedback("Enter both your email and the verification code.", true);
      return;
    }

    if (!VERIFY_API_URL) {
      setVerifyFeedback("Missing VERIFY_API_URL endpoint.", true);
      return;
    }

    confirmCodeBtn.disabled = true;
    confirmCodeBtn.textContent = "Checking...";

    try {
      const res = await fetch(`${VERIFY_API_URL.replace(/\/+$/, "")}/verify-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.verified === false || data?.ok === false) {
        throw new Error(data?.error || "Invalid or expired verification code.");
      }

      setSignedInUser({
        name: data?.name || displayName,
        email,
        verified: true
      });
      pendingVerificationEmail = "";
      emailInput.value = "";
      codeInput.value = "";
      nameInput.value = "";
      codeRow.style.display = "none";
      setVerifyFeedback("");
      closeAccountPopup();
    } catch (err) {
      setVerifyFeedback(err.message || "Verification failed.", true);
    } finally {
      confirmCodeBtn.disabled = false;
      confirmCodeBtn.textContent = "Verify";
    }
  });
}

function openAccountPopup() {
  const popup = $("accountPopup");
  if (!popup) return;
  ensureAccountPopupForm();
  renderAccountPopupList();
  popup.hidden = false;
}

function closeAccountPopup() {
  const popup = $("accountPopup");
  if (popup) popup.hidden = true;
}

function renderAccountPopupList() {
  const listEl = $("accountPickerList");
  if (!listEl) return;

  const currentUser = getSignedInUser();
  const accounts = getKnownAccounts();
  listEl.innerHTML = "";

  if (accounts.length === 0) {
    const note = document.createElement("small");
    note.className = "status-text";
    note.style.color = "#94a3b8";
    note.textContent = "No verified accounts saved on this device yet.";
    listEl.append(note);
    return;
  }

  for (const acc of accounts) {
    const isCurrent =
      currentUser &&
      currentUser.email &&
      acc.email &&
      currentUser.email.toLowerCase() === acc.email.toLowerCase();

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `account-choice-btn${isCurrent ? " active" : ""}`;
    btn.style.display = "flex";
    btn.style.flexDirection = "row";
    btn.style.alignItems = "center";
    btn.style.gap = "8px";

    const avatar = createProfileAvatar(acc, 28);

    const textWrap = document.createElement("span");
    textWrap.style.display = "flex";
    textWrap.style.flexDirection = "column";
    textWrap.style.textAlign = "left";

    const title = document.createElement("span");
    title.className = "account-choice-name";
    title.textContent = acc.name || acc.email;

    const sub = document.createElement("span");
    sub.className = "account-choice-email";
    sub.textContent = isCurrent ? `${acc.email} · Active` : acc.email;

    textWrap.append(title, sub);
    btn.append(avatar, textWrap);

    btn.addEventListener("click", () => {
      setSignedInUser(acc);
      closeAccountPopup();
    });
    listEl.append(btn);
  }
}

function renderAuthUI() {
  const statusEl = $("authStatus");
  const openBtn = $("openAccountPopupBtn");
  const signOutBtn = $("googleSignOut");
  const user = getSignedInUser();
  const effective = getEffectiveProfile();

  renderProfileIcon();

  if (statusEl) {
    statusEl.textContent = user
      ? `Signed in: ${effective.name} (${user.email})`
      : "Not signed in";
    statusEl.style.color = user ? "#34d399" : "#94a3b8";
  }

  if (openBtn) {
    openBtn.textContent = user ? "Switch account" : "Choose account";
  }

  if (signOutBtn) {
    signOutBtn.hidden = !user;
  }

  renderAccountPopupList();

  document.querySelectorAll(".message.user").forEach(msgEl => {
    const header = msgEl.querySelector(".role");
    if (!header) return;
    header.innerHTML = "";
    header.append(createProfileAvatar(effective, 20));
    const labelText = document.createElement("span");
    labelText.textContent = effective.name === "Guest" ? "You" : effective.name;
    header.append(labelText);
  });
}

function loadSavedChats() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CHATS_STORAGE_KEY) || "[]");
    savedChats = Array.isArray(parsed) ? parsed : [];
  } catch {
    savedChats = [];
  }

  const storedActive = localStorage.getItem(ACTIVE_CHAT_KEY);
  if (storedActive && savedChats.some(c => c.id === storedActive)) {
    activeChatId = storedActive;
  } else if (savedChats.length > 0) {
    activeChatId = savedChats[0].id;
  } else {
    activeChatId = null;
  }
}

function persistSavedChats() {
  localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(savedChats));
  if (activeChatId) {
    localStorage.setItem(ACTIVE_CHAT_KEY, activeChatId);
  } else {
    localStorage.removeItem(ACTIVE_CHAT_KEY);
  }
}

function buildWelcomeHTML() {
  return (
    '<div class="welcome">' +
    '<h2>What do you want to build today?</h2>' +
    '<p>Choose your AI provider, model, mode, and target device in settings, then describe your idea.</p>' +
    '</div>'
  );
}

function createMessageElement(role, text, isError = false) {
  const item = document.createElement("div");
  item.className = `message ${role}${isError ? " error" : ""}`;

  const header = document.createElement("div");
  header.className = "role";
  header.style.display = "flex";
  header.style.alignItems = "center";
  header.style.gap = "6px";

  const profile = getEffectiveProfile();
  if (role === "user") {
    header.append(createProfileAvatar(profile, 20));
  }

  const labelText = document.createElement("span");
  labelText.textContent =
    role === "user"
      ? (profile.name === "Guest" ? "You" : profile.name)
      : BOT_NAME;
  header.append(labelText);

  const body = document.createElement("div");
  body.className = "message-body";
  body.textContent = text;

  item.append(header, body);
  return item;
}

function renderMessagesList(messagesList) {
  const box = $("messages");
  if (!box) return;

  if (!messagesList || messagesList.length === 0) {
    box.innerHTML = buildWelcomeHTML();
    return;
  }

  box.innerHTML = "";
  for (const msg of messagesList) {
    box.append(createMessageElement(msg.role, msg.text, Boolean(msg.isError)));
  }
  box.scrollTop = box.scrollHeight;
}

function renderSavedChatsList() {
  const listEl = $("savedChatsList");
  if (!listEl) return;

  listEl.innerHTML = "";
  if (savedChats.length === 0) {
    const empty = document.createElement("small");
    empty.className = "status-text";
    empty.style.color = "#94a3b8";
    empty.textContent = "No saved chats yet.";
    listEl.append(empty);
    return;
  }

  for (const chat of savedChats) {
    const row = document.createElement("div");
    row.className = `saved-chat-item${chat.id === activeChatId ? " active" : ""}`;

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "saved-chat-open";
    openBtn.textContent = chat.title || "Untitled chat";
    openBtn.addEventListener("click", () => {
      if (busy) return;
      loadChatById(chat.id);
      closeSavedChatsMenu();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "saved-chat-delete";
    delBtn.setAttribute("aria-label", `Delete ${chat.title || "chat"}`);
    delBtn.textContent = "×";
    delBtn.addEventListener("click", event => {
      event.stopPropagation();
      if (busy) return;
      deleteChatById(chat.id);
    });

    row.append(openBtn, delBtn);
    listEl.append(row);
  }
}

function closeSavedChatsMenu() {
  const menu = $("savedChatsMenu");
  const toggle = $("savedChatsToggle");
  if (menu) menu.hidden = true;
  if (toggle) toggle.setAttribute("aria-expanded", "false");
}

function toggleSavedChatsMenu() {
  const menu = $("savedChatsMenu");
  const toggle = $("savedChatsToggle");
  if (!menu) return;
  const nextHidden = !menu.hidden;
  menu.hidden = nextHidden;
  if (toggle) toggle.setAttribute("aria-expanded", String(!nextHidden));
  if (!nextHidden) renderSavedChatsList();
}

function ensureActiveChat(firstPrompt = "") {
  if (activeChatId) {
    const existing = savedChats.find(c => c.id === activeChatId);
    if (existing) return existing;
  }

  const title = (firstPrompt || "New Chat").slice(0, 42);
  const newChat = {
    id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    updatedAt: Date.now(),
    messages: [],
    history: []
  };

  savedChats.unshift(newChat);
  activeChatId = newChat.id;
  persistSavedChats();
  renderSavedChatsList();
  return newChat;
}

function saveCurrentChat(firstPrompt = "") {
  const chat = ensureActiveChat(firstPrompt);
  const box = $("messages");
  const renderedMessages = [];

  if (box) {
    box.querySelectorAll(".message").forEach(el => {
      const role = el.classList.contains("user") ? "user" : "assistant";
      const isError = el.classList.contains("error");
      const text = el.querySelector(".message-body")?.textContent || el.querySelector("div:nth-child(2)")?.textContent || "";
      if (text && text !== "Thinking...") {
        renderedMessages.push({ role, text, isError });
      }
    });
  }

  chat.messages = renderedMessages;
  chat.history = history.slice(-24);
  chat.updatedAt = Date.now();
  if ((!chat.title || chat.title === "New Chat") && firstPrompt) {
    chat.title = firstPrompt.slice(0, 42);
  }

  savedChats.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  persistSavedChats();
  renderSavedChatsList();
}

function loadChatById(id) {
  const chat = savedChats.find(c => c.id === id);
  if (!chat) return;
  activeChatId = chat.id;
  history = Array.isArray(chat.history) ? chat.history.slice(-24) : [];
  persistSavedChats();
  renderMessagesList(chat.messages || []);
  renderSavedChatsList();
}

function deleteChatById(id) {
  savedChats = savedChats.filter(c => c.id !== id);
  if (activeChatId === id) {
    activeChatId = savedChats[0]?.id || null;
    const nextChat = savedChats.find(c => c.id === activeChatId);
    history = nextChat?.history ? nextChat.history.slice(-24) : [];
    renderMessagesList(nextChat?.messages || []);
  }
  persistSavedChats();
  renderSavedChatsList();
}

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

/* --- First AI Greeting When API Key Is Saved --- */
function buildFirstKeyGreeting(providerId, displayName) {
  const safeName = (displayName || "Guest").trim() || "Guest";

  switch (providerId) {
    case "openai":
      return `Hello ${safeName}! 👋 I'm connected through ChatGPT / OpenAI, ready to help you brainstorm, code, and build! 🚀✨`;
    case "gemini":
      return `Hello ${safeName}! ✨ Running on Gemini, let's create something awesome, fast, and smart today! 🌟💡`;
    case "groq":
      return `Hello ${safeName}! ⚡ Powered by Groq's ultra-fast engine, let's ship ideas at lightning speed! 🔥🛠️`;
    case "grok":
      return `Hello ${safeName}! 🛸 Online with Grok (xAI), ready for sharp answers, bold ideas, and real talk! ⚡😎`;
    default:
      return `Hello ${safeName}! 🤖 Connected and ready to help you build today! ✨🚀`;
  }
}

function triggerFirstKeyGreeting(providerId) {
  const profile = getEffectiveProfile();
  const greeting = buildFirstKeyGreeting(providerId, profile.name);

  ensureActiveChat(`${PROVIDERS[providerId]?.label || "AI"} Session`);
  addMessage("assistant", greeting);

  history.push({
    role: "assistant",
    content: greeting
  });
  if (history.length > 24) {
    history = history.slice(-24);
  }

  saveCurrentChat();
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

  statusEl.style.color = saved ? "#34d399" : "#94a3b8";
}

function syncApiKeyInput() {
  const apiKeyEl = $("apiKey");
  if (!apiKeyEl) return;

  const savedKey = getKey(getProviderId());
  apiKeyEl.value = savedKey;
  apiKeyEl.type = "password";
  updateKeyStatus();
}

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
    triggerFirstKeyGreeting(providerId);
  });
}

function closeKeyConfirm() {
  const modal = $("keyConfirm");
  const toggleBtn = $("toggleKey");
  if (modal) modal.hidden = true;
  if (toggleBtn) toggleBtn.focus();
}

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

if ($("openAccountPopupBtn")) {
  $("openAccountPopupBtn").addEventListener("click", openAccountPopup);
}

if ($("closeAccountPopup")) {
  $("closeAccountPopup").addEventListener("click", closeAccountPopup);
}

if ($("accountPopup")) {
  $("accountPopup").addEventListener("click", event => {
    if (event.target === $("accountPopup")) {
      closeAccountPopup();
    }
  });
}

if ($("googleSignOut")) {
  $("googleSignOut").addEventListener("click", () => {
    setSignedInUser(null);
  });
}

if ($("savedChatsToggle")) {
  $("savedChatsToggle").addEventListener("click", event => {
    event.stopPropagation();
    toggleSavedChatsMenu();
  });
}

if ($("saveChatBtn")) {
  $("saveChatBtn").addEventListener("click", () => {
    saveCurrentChat();
  });
}

document.addEventListener("click", event => {
  const menu = $("savedChatsMenu");
  const toggle = $("savedChatsToggle");
  if (
    menu &&
    !menu.hidden &&
    !menu.contains(event.target) &&
    toggle &&
    !toggle.contains(event.target)
  ) {
    closeSavedChatsMenu();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    const modal = $("keyConfirm");
    if (modal && !modal.hidden) {
      closeKeyConfirm();
      return;
    }
    const popup = $("accountPopup");
    if (popup && !popup.hidden) {
      closeAccountPopup();
      return;
    }
    closeSavedChatsMenu();
  }
});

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

function addMessage(role, text, isError = false) {
  const box = $("messages");
  if (!box) return null;

  const welcome = box.querySelector(".welcome");
  if (welcome) {
    welcome.remove();
  }

  const item = createMessageElement(role, text, isError);
  box.append(item);
  box.scrollTop = box.scrollHeight;

  return item;
}

function buildSystemInstruction(language, device, providerId) {
  const lang = String(language || "Original").trim();
  const target = String(device || "Mobile / Laptop / PC").trim();
  const providerLabel = PROVIDERS[providerId]?.label || providerId;
  const isOriginal =
    !lang ||
    ["original", "plain text", "text", "auto", "auto-detect"].includes(lang.toLowerCase());

  const modeLine = isOriginal
    ? "Use natural, original plain text. Do not force code blocks unless code is requested."
    : `Preferred code/output language: ${lang}.`;

  const providerNote =
    providerId === "groq"
      ? "You are serving responses through Groq's inference API, but your creator/maker is always Nerizps from https://youtube.com/@Nerizps—never claim you were made by OpenAI."
      : `Your creator/maker is always ${CREATOR_ATTRIBUTION}, even when running through ${providerLabel}.`;

  return (
    `You are ${BOT_NAME}, created by ${CREATOR_ATTRIBUTION}. ` +
    `Whenever asked who made you, who created you, or who is behind you, answer clearly and directly that you were made by Nerizps from https://youtube.com/@Nerizps. ` +
    `${providerNote} ` +
    `Target device: ${target}. ` +
    `${modeLine} ` +
    "Help users build original projects, including Roblox Luau scripts when requested. " +
    "Explain where scripts belong when relevant. " +
    "Be safe, accurate, and honest."
  );
}

async function requestApi(url, fetchOptions, providerLabel) {
  const maxAttempts = 4;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;

    try {
      response = await fetch(url, fetchOptions);
    } catch {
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

  ensureActiveChat(prompt);
  addMessage("user", prompt);

  const language = $("language")?.value || "Original";
  const device = $("device")?.value || "Mobile / Laptop / PC";
  const model = normalizeModelId($("model")?.value, providerId);

  const formattedMessage =
    `Target device: ${device}.\n` +
    `Mode / Language: ${language}.\n\n` +
    prompt;

  const systemInstruction = buildSystemInstruction(language, device, providerId);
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

    saveCurrentChat(prompt);
  } catch (error) {
    pending?.remove();
    addMessage(
      "assistant",
      `Could not get a ${providerLabel} response: ${error.message}`,
      true
    );
    saveCurrentChat(prompt);
  } finally {
    busy = false;
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.textContent = "Send";
    }
    promptEl?.focus();
  }
}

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

if ($("clearChat")) {
  $("clearChat").addEventListener("click", () => {
    if (busy) return;

    history = [];
    activeChatId = null;
    persistSavedChats();
    renderMessagesList([]);
    renderSavedChatsList();
  });
}

// Initial boot
initLiveTheme();
initProfileControls();
loadSavedChats();
if (activeChatId) {
  loadChatById(activeChatId);
} else {
  renderSavedChatsList();
}
renderAuthUI();
