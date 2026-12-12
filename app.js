const $ = id => document.getElementById(id);

const KEY_PREFIX = "nerizps_api_key_";
const LEGACY_GEMINI_KEY = "nerizps_gemini_key";
const CHATS_STORAGE_KEY = "nerizps_saved_chats_v1";
const ACTIVE_CHAT_KEY = "nerizps_active_chat_id_v1";
const GOOGLE_USER_KEY = "nerizps_google_user_v1";
const SAVED_ACCOUNTS_KEY = "nerizps_google_accounts_v1";
const PROFILE_CUSTOM_KEY = "nerizps_profile_custom_v1";
const LIVE_THEME_KEY = "nerizps_live_theme_v1";
const FRIENDS_STORAGE_KEY = "nerizps_friends_v2";
const FRIEND_CHATS_STORAGE_KEY = "nerizps_friend_chats_v2";

const BOT_NAME = "NerizpsAI";
const VERIFY_SENDER_EMAIL = "steveostefanos@gmail.com";
const VERIFY_API_URL = "https://wild-forest-73d4.stephanossarantos.workers.dev";
const CREATOR_ATTRIBUTION = "Nerizps from https://youtube.com/@Nerizps";

const EXAMPLE_FRIENDS = [
  {
    id: "example_alex",
    name: "Alex Rivera",
    online: true,
    statusText: "Active now",
    timeLabel: "Today",
    lastPreview: "You: Ready to test the build?"
  },
  {
    id: "example_maya",
    name: "Maya Lin",
    online: false,
    statusText: "Active 18m ago",
    timeLabel: "Yesterday",
    lastPreview: "Sent a UI layout update"
  },
  {
    id: "example_noah",
    name: "Noah Bennett",
    online: true,
    statusText: "Active now",
    timeLabel: "Dec 9",
    lastPreview: "You: GG on that script"
  }
];

const EXAMPLE_FRIEND_CHATS = {
  example_alex: [
    { from: "them", text: "Hey! Did you push the new theme update?", time: "YESTERDAY AT 6:14 PM" },
    { from: "me", text: "Yeah, live themes and profile cards are in.", time: "TODAY AT 1:05 PM" },
    { from: "me", text: "Ready to test the build?", time: "TODAY AT 1:06 PM" }
  ],
  example_maya: [
    { from: "them", text: "Sent a UI layout update", time: "YESTERDAY AT 4:40 PM" }
  ],
  example_noah: [
    { from: "them", text: "That Luau movement script ran super clean.", time: "DEC 9 AT 8:12 PM" },
    { from: "me", text: "GG on that script", time: "DEC 9 AT 8:15 PM" }
  ]
};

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

/* --- Friends & Talk Bad-Stuff Security --- */
const BLOCKED_BAD_PATTERNS = [
  /\b(kys|kill\s*yourself|commit\s*suicide|self[- ]?harm|hang\s*yourself|end\s*it\s*all)\b/i,
  /\b(n+[i1!]+g+[e3a@]+r+|f+[a@]+g+[o0]+t+|r+[e3]+t+[a@]+r+d+|sp+[i1!]+c+|ch+[i1!]+n+k+|k+[i1!]+k+e+)\b/i,
  /\b(r+[a@]+p+[e3]+|m+[o0]+l+[e3]+s+t+|p+[e3]+d+[o0]+|csam|child\s*porn)\b/i,
  /\b(bomb\s*threat|shoot\s*up|mass\s*shooting|school\s*shooting|terrorist\s*attack)\b/i,
  /\b(f+[u*]+c+k+\s*(you|u|off)|b+[i1!]+t+c+h+|a+[s$]+h+[o0]+l+[e3]+|d+[u*]+m+b+[a@]+s+[s$]+|s+l+[u*]+t+|w+h+[o0]+r+[e3]+)\b/i
];

function normalizeBlockedText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1|!/g, "i")
    .replace(/3/g, "e")
    .replace(/4|@/g, "a")
    .replace(/5|\$/g, "s")
    .replace(/7/g, "t")
    .replace(/\s+/g, " ")
    .trim();
}

function validateFriendText(raw, label = "Message") {
  const cleaned = String(raw || "").trim();
  if (!cleaned) {
    return { ok: false, message: `${label} cannot be empty.` };
  }
  const normalized = normalizeBlockedText(cleaned);
  for (const pattern of BLOCKED_BAD_PATTERNS) {
    if (pattern.test(cleaned) || pattern.test(normalized)) {
      return {
        ok: false,
        message: `Blocked: ${label.toLowerCase()} contains restricted bad, abusive, threatening, or harmful words.`
      };
    }
  }
  return { ok: true, value: cleaned };
}

function validateExistingFriendName(raw) {
  const textCheck = validateFriendText(raw, "Friend name");
  if (!textCheck.ok) return textCheck;

  const cleaned = textCheck.value.replace(/\s+/g, " ");
  const parts = cleaned.split(" ").filter(Boolean);
  const lettersOnly = cleaned.replace(/[^A-Za-zΑ-Ωα-ωάέήίόύώ]/g, "");

  if (lettersOnly.length < 2 || cleaned.length < 2) {
    return {
      ok: false,
      message: "Enter a real existing friend name (at least 2 letters, not a single letter or random code)."
    };
  }

  if (/(.)\1{2,}/i.test(lettersOnly)) {
    return {
      ok: false,
      message: "That looks like random typing. Enter a real existing friend's name."
    };
  }

  const knownAccounts = getKnownAccounts().map(a => (a.name || "").trim().toLowerCase());
  const exampleNames = EXAMPLE_FRIENDS.map(f => f.name.toLowerCase());
  const isKnownAccountOrExample =
    knownAccounts.includes(cleaned.toLowerCase()) ||
    exampleNames.includes(cleaned.toLowerCase());

  const looksLikeRealName = parts.every(
    part => /^[A-Za-zΑ-Ωα-ωάέήίόύώ][A-Za-zΑ-Ωα-ωάέήίόύώ'.-]{1,}$/.test(part)
  );

  if (!isKnownAccountOrExample && !looksLikeRealName) {
    return {
      ok: false,
      message: "Enter a real existing name (like Alex Rivera or Maya Lin)."
    };
  }

  return { ok: true, value: cleaned };
}

let savedChats = [];
let activeChatId = null;
let history = [];
let busy = false;
let pendingVerificationEmail = "";
let activeFriendId = null;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/* --- Firebase Integration Bridge --- */
function getFirebaseAuth() {
  return window.nerizpsFirebase?.auth || null;
}

function getFirebaseUser() {
  return window.nerizpsFirebaseUser || getFirebaseAuth()?.currentUser || null;
}

async function signOutFirebaseIfSignedIn() {
  const auth = getFirebaseAuth();
  const fbUser = getFirebaseUser();
  if (!auth || !fbUser) return;
  try {
    const { signOut } = await import("https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js");
    await signOut(auth);
  } catch (err) {
    console.warn("Firebase signOut notice:", err);
  }
}

window.addEventListener("nerizps:firebase-auth-changed", event => {
  const fbUser = event.detail?.user || null;
  if (!fbUser) return;

  const current = getSignedInUser();
  const email = (fbUser.email || current?.email || "").trim();
  if (!email) return;

  const custom = getCustomProfile();
  const merged = {
    name: (custom.name || "").trim() || fbUser.displayName || current?.name || email.split("@")[0],
    email,
    uid: fbUser.uid,
    avatarDataUrl: custom.avatarDataUrl || fbUser.photoURL || current?.avatarDataUrl || "",
    verified: true
  };

  sessionStorage.setItem(GOOGLE_USER_KEY, JSON.stringify(merged));
  rememberAccount(merged);
  renderAuthUI();
  syncAccessGate();
});

/* --- Access Gate --- */
function syncAccessGate() {
  const user = getSignedInUser();
  const hasAccount = Boolean(user && user.email && user.verified !== false);
  const gateScreen = $("googleGateScreen");
  const mainShell = $("mainAppShell");

  document.body.classList.toggle("auth-locked", !hasAccount);
  if (gateScreen) gateScreen.hidden = hasAccount;
  if (mainShell) mainShell.hidden = !hasAccount;

  if (hasAccount && typeof window.nerizpsSwitchMainView === "function") {
    window.nerizpsSwitchMainView("chat");
  }
}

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
  const fbUser = getFirebaseUser();
  const custom = getCustomProfile();
  const name =
    (custom.name || "").trim() ||
    (signedIn?.name || "").trim() ||
    (fbUser?.displayName || "").trim() ||
    (signedIn?.email ? signedIn.email.split("@")[0] : "") ||
    (fbUser?.email ? fbUser.email.split("@")[0] : "") ||
    "Guest";

  const email = signedIn?.email || fbUser?.email || "";

  return {
    name,
    email,
    avatarDataUrl: custom.avatarDataUrl || signedIn?.avatarDataUrl || fbUser?.photoURL || "",
    isSignedIn: Boolean(email)
  };
}

function getSignedInUser() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(GOOGLE_USER_KEY) || "null");
    if (stored && stored.email) return stored;
    const fbUser = getFirebaseUser();
    if (fbUser && fbUser.email) {
      return {
        name: fbUser.displayName || fbUser.email.split("@")[0],
        email: fbUser.email,
        uid: fbUser.uid,
        avatarDataUrl: fbUser.photoURL || "",
        verified: true
      };
    }
    return null;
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
    signOutBtn.addEventListener("click", async () => {
      await signOutFirebaseIfSignedIn();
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
    uid: user.uid || existing?.uid || "",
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
      avatarDataUrl: custom.avatarDataUrl || user.avatarDataUrl || "",
      verified: true
    };
    sessionStorage.setItem(GOOGLE_USER_KEY, JSON.stringify(mergedUser));
    rememberAccount(mergedUser);
  } else {
    sessionStorage.removeItem(GOOGLE_USER_KEY);
  }
  renderAuthUI();
  syncAccessGate();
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

  const resendCodeBtn = document.createElement("button");
  resendCodeBtn.id = "resendVerifyCodeBtn";
  resendCodeBtn.type = "button";
  resendCodeBtn.className = "secondary-btn";
  resendCodeBtn.style.minHeight = "38px";
  resendCodeBtn.style.display = "none";
  resendCodeBtn.textContent = "Resend";

  emailRow.append(emailInput, sendCodeBtn, resendCodeBtn);

  const codeRow = document.createElement("div");
  codeRow.id = "verifyCodeRow";
  codeRow.style.display = "none";
  codeRow.style.gap = "6px";

  const codeInput = document.createElement("input");
  codeInput.id = "verifyCodeInput";
  codeInput.type = "text";
  codeInput.inputMode = "numeric";
  codeInput.maxlength = 6;
  codeInput.placeholder = "6-digit code";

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

  async function requestPopupCode(triggerBtn, isResend = false) {
    const email = (isResend ? (pendingVerificationEmail || emailInput.value) : emailInput.value).trim();
    if (!email || !email.includes("@")) {
      setVerifyFeedback("Enter a valid email address first.", true);
      emailInput.focus();
      return;
    }

    const originalLabel = triggerBtn.textContent;
    sendCodeBtn.disabled = true;
    resendCodeBtn.disabled = true;
    triggerBtn.textContent = isResend ? "Resending..." : "Sending...";
    setVerifyFeedback(isResend ? "Resending 6-digit code..." : "Sending 6-digit code...");

    try {
      const res = await fetch(`${VERIFY_API_URL.replace(/\/+$/, "")}/send-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          sender: VERIFY_SENDER_EMAIL,
          resend: isResend
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        throw new Error(data?.error || `Could not send code (${res.status}).`);
      }

      pendingVerificationEmail = email;
      codeRow.style.display = "flex";
      resendCodeBtn.style.display = "inline-flex";
      codeInput.focus();
      setVerifyFeedback(
        isResend
          ? `6-digit code resent to ${email} (expires in 5 min).`
          : `6-digit code sent to ${email} (expires in 5 min).`
      );
    } catch (err) {
      setVerifyFeedback(err.message || "Failed to send verification code.", true);
    } finally {
      sendCodeBtn.disabled = false;
      resendCodeBtn.disabled = false;
      triggerBtn.textContent = originalLabel;
    }
  }

  sendCodeBtn.addEventListener("click", () => requestPopupCode(sendCodeBtn, false));
  resendCodeBtn.addEventListener("click", () => requestPopupCode(resendCodeBtn, true));

  confirmCodeBtn.addEventListener("click", async () => {
    const code = codeInput.value.trim();
    const email = (pendingVerificationEmail || emailInput.value || "").trim();
    const displayName = (nameInput.value || "").trim() || email.split("@")[0];

    if (!email || !code) {
      setVerifyFeedback("Enter both your email and the 6-digit code.", true);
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
        throw new Error(data?.error || "Invalid or expired 6-digit code.");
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
      resendCodeBtn.style.display = "none";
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

    const row = document.createElement("div");
    row.className = `account-choice-btn${isCurrent ? " active" : ""}`;
    row.style.display = "flex";
    row.style.flexDirection = "row";
    row.style.alignItems = "center";
    row.style.justifyContent = "space-between";
    row.style.gap = "8px";

    const left = document.createElement("span");
    left.style.display = "flex";
    left.style.flexDirection = "row";
    left.style.alignItems = "center";
    left.style.gap = "8px";
    left.style.minWidth = "0";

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
    left.append(avatar, textWrap);

    const pickBtn = document.createElement("button");
    pickBtn.type = "button";
    pickBtn.className = "secondary-btn";
    pickBtn.style.minHeight = "28px";
    pickBtn.style.fontSize = "11px";
    pickBtn.textContent = "Verify email";
    pickBtn.addEventListener("click", () => {
      ensureAccountPopupForm();
      const emailInput = $("verifyEmailInput");
      const nameInput = $("verifyAccountName");
      if (emailInput) emailInput.value = acc.email || "";
      if (nameInput) nameInput.value = acc.name || "";
      emailInput?.focus();
    });

    row.append(left, pickBtn);
    listEl.append(row);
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
  $("googleSignOut").addEventListener("click", async () => {
    await signOutFirebaseIfSignedIn();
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

/* --- Friends & Talk Section --- */
function getFriends() {
  const raw = localStorage.getItem(FRIENDS_STORAGE_KEY);
  if (raw === null) {
    localStorage.setItem(FRIENDS_STORAGE_KEY, JSON.stringify(EXAMPLE_FRIENDS));
    return [...EXAMPLE_FRIENDS];
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [...EXAMPLE_FRIENDS];
  }
}

function saveFriends(list) {
  localStorage.setItem(FRIENDS_STORAGE_KEY, JSON.stringify(list));
}

function getFriendChatsMap() {
  const raw = localStorage.getItem(FRIEND_CHATS_STORAGE_KEY);
  if (raw === null) {
    localStorage.setItem(FRIEND_CHATS_STORAGE_KEY, JSON.stringify(EXAMPLE_FRIEND_CHATS));
    return { ...EXAMPLE_FRIEND_CHATS };
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return { ...EXAMPLE_FRIEND_CHATS };
  }
}

function saveFriendChatsMap(map) {
  localStorage.setItem(FRIEND_CHATS_STORAGE_KEY, JSON.stringify(map));
}

function setFriendNote(text, isError = false) {
  const note = $("friendStatusNote");
  if (!note) return;
  note.textContent = text;
  note.style.color = isError ? "#ff6961" : "#34d399";
}

function showFriendsListPanel() {
  activeFriendId = null;
  const listPanel = $("friendsListPanel");
  const talkBox = $("friendTalkBox");
  if (talkBox) talkBox.hidden = true;
  if (listPanel) listPanel.hidden = false;
}

function renderFriendsList() {
  const listEl = $("friendsList");
  if (!listEl) return;

  const friends = getFriends();
  listEl.innerHTML = "";

  if (friends.length === 0) {
    const empty = document.createElement("small");
    empty.className = "status-text";
    empty.style.color = "#94a3b8";
    empty.textContent = "No friends in your list. Add an existing friend name above.";
    listEl.append(empty);
    return;
  }

  for (const friend of friends) {
    const row = document.createElement("div");
    row.className = "friend-thread-row";
    row.addEventListener("click", () => openFriendTalk(friend.id));

    const main = document.createElement("div");
    main.className = "friend-thread-main";

    const avatarWrap = document.createElement("span");
    avatarWrap.className = "friend-avatar-wrap";
    avatarWrap.append(createProfileAvatar({ name: friend.name, email: friend.name }, 44));

    if (friend.online) {
      const dot = document.createElement("span");
      dot.className = "friend-online-dot";
      avatarWrap.append(dot);
    }

    const copy = document.createElement("div");
    copy.className = "friend-thread-copy";

    const nameEl = document.createElement("span");
    nameEl.className = "friend-thread-name";
    nameEl.textContent = friend.name;

    const previewEl = document.createElement("span");
    previewEl.className = "friend-thread-preview";
    previewEl.textContent = friend.lastPreview || "Tap to open chat";

    copy.append(nameEl, previewEl);
    main.append(avatarWrap, copy);

    const right = document.createElement("div");
    right.className = "friend-thread-right";

    const timeEl = document.createElement("span");
    timeEl.className = "friend-thread-time";
    timeEl.textContent = friend.timeLabel || "Now";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "friend-row-remove";
    delBtn.setAttribute("aria-label", `Remove ${friend.name}`);
    delBtn.textContent = "×";
    delBtn.addEventListener("click", event => {
      event.stopPropagation();
      const next = getFriends().filter(f => f.id !== friend.id);
      saveFriends(next);

      const chats = getFriendChatsMap();
      delete chats[friend.id];
      saveFriendChatsMap(chats);

      if (activeFriendId === friend.id) {
        showFriendsListPanel();
      }

      renderFriendsList();
      setFriendNote(`Removed ${friend.name}.`, false);
    });

    right.append(timeEl, delBtn);
    row.append(main, right);
    listEl.append(row);
  }
}

function renderFriendTalkThread(friendId) {
  const msgBox = $("friendTalkMessages");
  if (!msgBox) return;

  const chats = getFriendChatsMap();
  const thread = Array.isArray(chats[friendId]) ? chats[friendId] : [];
  msgBox.innerHTML = "";

  if (thread.length === 0) {
    const note = document.createElement("div");
    note.className = "friend-time-divider";
    note.textContent = "START OF CHAT";
    msgBox.append(note);
    return;
  }

  let lastDivider = "";
  for (const item of thread) {
    if (item.time && item.time !== lastDivider) {
      lastDivider = item.time;
      const divider = document.createElement("div");
      divider.className = "friend-time-divider";
      divider.textContent = item.time;
      msgBox.append(divider);
    }

    const bubble = document.createElement("div");
    bubble.className = `friend-bubble ${item.from === "me" ? "me" : "them"}`;
    bubble.textContent = item.text;
    msgBox.append(bubble);
  }

  msgBox.scrollTop = msgBox.scrollHeight;
}

function openFriendTalk(friendId) {
  const friend = getFriends().find(f => f.id === friendId);
  if (!friend) return;

  activeFriendId = friend.id;
  const listPanel = $("friendsListPanel");
  const talkBox = $("friendTalkBox");
  const title = $("friendTalkTitle");
  const sub = $("friendTalkSub");
  const avatarSlot = $("friendTalkAvatar");

  if (title) title.textContent = friend.name;
  if (sub) sub.textContent = friend.statusText || (friend.online ? "Active now" : "Recently active");
  if (avatarSlot) {
    avatarSlot.innerHTML = "";
    avatarSlot.append(createProfileAvatar({ name: friend.name, email: friend.name }, 34));
  }

  if (listPanel) listPanel.hidden = true;
  if (talkBox) talkBox.hidden = false;

  renderFriendTalkThread(friend.id);
  $("friendTalkInput")?.focus();
}

function initFriendsAndTalk() {
  const addBtn = $("addFriendBtn");
  const addInput = $("addFriendInput");
  const closeTalkBtn = $("closeFriendTalkBtn");
  const talkForm = $("friendTalkForm");
  const talkInput = $("friendTalkInput");

  if (addBtn && addInput) {
    addBtn.addEventListener("click", () => {
      const check = validateExistingFriendName(addInput.value);
      if (!check.ok) {
        setFriendNote(check.message, true);
        addInput.focus();
        return;
      }

      const list = getFriends();
      const duplicate = list.find(f => f.name.toLowerCase() === check.value.toLowerCase());
      if (duplicate) {
        setFriendNote(`${duplicate.name} is already in your Friends list.`, true);
        return;
      }

      const newFriend = {
        id: `friend_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: check.value,
        online: true,
        statusText: "Active now",
        timeLabel: "Now",
        lastPreview: "Added to Friends · Tap to talk"
      };
      list.unshift(newFriend);
      saveFriends(list);
      addInput.value = "";
      setFriendNote(`Added ${newFriend.name}.`, false);
      renderFriendsList();
    });
  }

  if (closeTalkBtn) {
    closeTalkBtn.addEventListener("click", () => {
      showFriendsListPanel();
      renderFriendsList();
    });
  }

  if (talkForm && talkInput) {
    talkForm.addEventListener("submit", event => {
      event.preventDefault();
      if (!activeFriendId) {
        setFriendNote("Select a friend first.", true);
        return;
      }

      const check = validateFriendText(talkInput.value, "Message");
      if (!check.ok) {
        setFriendNote(check.message, true);
        talkInput.focus();
        return;
      }

      const chats = getFriendChatsMap();
      if (!Array.isArray(chats[activeFriendId])) {
        chats[activeFriendId] = [];
      }
      chats[activeFriendId].push({
        from: "me",
        text: check.value,
        time: "TODAY",
        at: Date.now()
      });
      saveFriendChatsMap(chats);

      const updatedFriends = getFriends().map(f =>
        f.id === activeFriendId
          ? { ...f, lastPreview: `You: ${check.value}`, timeLabel: "Now" }
          : f
      );
      saveFriends(updatedFriends);

      talkInput.value = "";
      renderFriendTalkThread(activeFriendId);
    });
  }

  renderFriendsList();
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
initFriendsAndTalk();
loadSavedChats();
if (activeChatId) {
  loadChatById(activeChatId);
} else {
  renderSavedChatsList();
}
renderAuthUI();
syncAccessGate();
