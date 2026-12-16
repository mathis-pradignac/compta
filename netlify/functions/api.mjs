// Fonction Netlify : toutes les routes /api/* (connexion, données, fichiers importés).
import { getStore } from '@netlify/blobs';
import { createApi } from '../lib/core.mjs';

// Données hébergées en Europe (Francfort) par défaut ; la même région doit être utilisée à chaque appel.
const region = process.env.BLOBS_REGION || 'eu-central-1';
const store = (name) => getStore({ name, consistency: 'strong', region });

let handle;
export default async (req, context) => {
  handle ||= createApi({ data: store('compta'), files: store('imports'), auth: store('auth'), env: process.env });
  return handle(req, { ip: context.ip });
};

export const config = { path: '/api/*' };
