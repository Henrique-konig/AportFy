// =========================================================
// AportFy — app/chats.js
// Conversas do assistente salvas na conta (users/{uid}/chats), para abrir em qualquer aparelho.
// Ficam sempre no espaço pessoal: a conversa é de quem escreveu, mesmo no modo Casal.
// =========================================================

import { deleteFromCollection, listenToCollection, setInCollection } from "../db.js";
import { gate, session } from "./session.js";

const COLLECTION = "chats";
const uid = () => session.activeUser?.uid;

/** Escuta a lista de conversas (mais recente primeiro). */
export function subscribeChats(callback) {
  if (!uid()) return () => {};
  return listenToCollection("personal", uid(), COLLECTION, gate((docs, error) => {
    if (error) return;
    callback(docs.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
  }));
}

export const saveChatDoc = (id, data) => uid() && setInCollection("personal", uid(), COLLECTION, id, data);
export const deleteChatDoc = (id) => uid() && deleteFromCollection("personal", uid(), COLLECTION, id);
