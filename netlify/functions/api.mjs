// Fonction Netlify : toutes les routes /api/* (connexion, données, fichiers importés)
// et la page /embed, version de l'application autorisée à s'afficher dans un hub (iframe).
import { getStore } from '@netlify/blobs';
import { createApi } from '../lib/core.mjs';

// Données hébergées en Europe (Francfort) par défaut ; la même région doit être utilisée à chaque appel.
const region = process.env.BLOBS_REGION || 'eu-central-1';
const store = (name) => getStore({ name, consistency: 'strong', region });

let handle;
export default async (req, context) => {
  handle ||= createApi({
    data: store('compta'), files: store('imports'), auth: store('auth'), env: process.env,
    // la page servie sur /embed est le index.html publié, avec des en-têtes d'intégration
    loadPage: async (req) => {
      const r = await fetch(new URL('/index.html', req.url), { headers: { accept: 'text/html' } });
      if (!r.ok) throw new Error('index.html introuvable (' + r.status + ')');
      return r.text();
    },
  });
  return handle(req, { ip: context.ip });
};

export const config = { path: ['/api/*', '/embed'] };
