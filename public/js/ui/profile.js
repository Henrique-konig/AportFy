// =========================================================
// AportFy — ui/profile.js
// Foto de perfil: escolhida na aba Conquistas, guardada na conta (settings/profile)
// e mostrada na barra lateral e no cartão do perfil.
// =========================================================

import { escapeHtml, showToast } from "./core.js";
import { imageToDataUrl } from "./look.js";

const $ = (id) => document.getElementById(id);
let photo = null;
let onSave = () => {};

const initial = () => escapeHtml(($("profile-name")?.textContent || "U").trim().charAt(0).toUpperCase());
const face = () => (photo ? `<img src="${escapeHtml(photo)}" alt="Foto de perfil" />` : initial());

/** Redesenha a foto (ou a inicial) em todo lugar que mostra o perfil. */
export function renderProfilePhoto() {
  document.querySelectorAll("[data-profile-photo]").forEach((el) => {
    el.innerHTML = face();
    el.classList.toggle("has-photo", !!photo);
  });
  document.querySelectorAll("[data-profile-remove]").forEach((b) => b.classList.toggle("hidden", !photo));
  if ($("settings-name")) ($("settings-name").textContent = $("profile-name")?.textContent || ""), ($("settings-email").textContent = $("profile-email")?.textContent || "");
}

/** Perfil que veio da conta (este ou outro aparelho). */
export function applyRemoteProfile(remote) {
  photo = typeof remote?.photo === "string" && remote.photo.startsWith("data:image/") ? remote.photo : null;
  renderProfilePhoto();
}

/** @param {(profile:{photo:string|null})=>Promise} save grava na conta */
export function bindProfile(save) {
  onSave = save;
  const input = $("profile-photo-input");
  if (!input) return;
  document.querySelectorAll("[data-profile-pick]").forEach((b) => b.addEventListener("click", () => input.click()));
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return showToast("Escolha um arquivo de imagem (JPG, PNG, WebP…).", "error");
    try {
      const url = await imageToDataUrl(file, 320, 200_000); // pequena: vai junto com a conta
      const before = photo;
      photo = url;
      renderProfilePhoto();
      await onSave({ photo: url }).catch((err) => ((photo = before), renderProfilePhoto(), Promise.reject(err)));
      showToast("Foto de perfil atualizada.", "success");
    } catch (err) {
      console.error(err);
      showToast("Não consegui salvar essa foto.", "error");
    }
  });
  document.querySelectorAll("[data-profile-remove]").forEach((b) => b.addEventListener("click", removePhoto));
}

async function removePhoto() {
  photo = null;
  renderProfilePhoto();
  await onSave({ photo: null }).catch((err) => console.warn("Foto não removida da conta:", err));
}
