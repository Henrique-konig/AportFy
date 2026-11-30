// Configuração do Next.js. O app roda como página estática (app/page.js) + funções em pages/api.
/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  reactStrictMode: true,
  // O Firebase Admin (cron de notificações) roda como pacote do Node, sem empacotar.
  serverExternalPackages: ["firebase-admin"],
};
